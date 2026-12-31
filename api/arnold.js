import { createQuota, memoryStore, upstashStore, dayKey, hashIp } from '../lib/quota.js';

// ── Réglages (variables d'environnement Vercel) ───────────────
const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-4-5-20251001';
const MAX_TOKENS = 2000;
const MAX_SYSTEM_CHARS = 12000;
const MAX_PROMPT_CHARS = 4000;
const LIMITS = {
  fcPerIpPerDay: Number(process.env.LIMIT_FC_PER_IP_PER_DAY ?? 3),
  autoPerLeaguePerDay: Number(process.env.LIMIT_AUTO_PER_LEAGUE ?? 4),
  globalPerDay: Number(process.env.LIMIT_GLOBAL_PER_DAY ?? 150),
};
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || ''; // ex : https://ton-domaine.fr
const FC_MODES = ['FC24_4v4', 'FC26_5v5', 'FC25_3v3'];
const MAJOR_LEAGUES = [
  'premier-league', 'la-liga', 'serie-a', 'bundesliga', 'ligue-1', 'champions-league',
];

// Sans Upstash, les compteurs ne sont pas partagés entre instances :
// on refuse plutôt que de laisser les appels illimités.
const hasRedis = Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
const store = hasRedis
  ? upstashStore(process.env.UPSTASH_REDIS_REST_URL, process.env.UPSTASH_REDIS_REST_TOKEN)
  : memoryStore();
const quota = createQuota(store);

function setCors(req, res) {
  const origin = req.headers.origin;
  if (ALLOWED_ORIGIN && origin === ALLOWED_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Token');
}

function validate(body) {
  if (!body || typeof body !== 'object') return 'Requête invalide.';
  if (typeof body.system !== 'string' || body.system.length > MAX_SYSTEM_CHARS) return 'Système invalide.';
  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 10) {
    return 'Messages invalides.';
  }
  for (const m of body.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') {
      return 'Messages invalides.';
    }
    if (m.content.length > MAX_PROMPT_CHARS) return 'Message trop long.';
  }
  if (body.kind === 'fc-prediction') {
    if (!FC_MODES.includes(body.mode)) return 'La prédiction est réservée aux matchs FC.';
    return null;
  }
  if (body.kind === 'auto-league') {
    if (!MAJOR_LEAGUES.includes(body.championship)) return 'Championnat non pris en charge.';
    return null;
  }
  return 'Analyse réservée aux matchs FC.';
}

export default async function handler(req, res) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });

  // Les navigateurs envoient Origin : on refuse les autres sites.
  if (req.headers.origin && ALLOWED_ORIGIN && req.headers.origin !== ALLOWED_ORIGIN) {
    return res.status(403).json({ error: 'Origine non autorisée.' });
  }
  if (!process.env.ANTHROPIC_KEY) {
    return res.status(500).json({ error: 'Clé API non configurée sur le serveur.' });
  }
  if (!hasRedis) {
    return res.status(503).json({ error: 'Quotas non configurés sur le serveur.' });
  }

  const err = validate(req.body);
  if (err) return res.status(400).json({ error: err });

  const day = dayKey();
  const checks = [{ key: `global:${day}`, limit: LIMITS.globalPerDay }];

  if (req.body.kind === 'auto-league') {
    if (!process.env.ADMIN_TOKEN || req.headers['x-admin-token'] !== process.env.ADMIN_TOKEN) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    checks.push({ key: `auto:${req.body.championship}:${day}`, limit: LIMITS.autoPerLeaguePerDay });
  } else {
    const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown';
    checks.push({ key: `fc:${hashIp(ip)}:${day}`, limit: LIMITS.fcPerIpPerDay });
  }

  const r = await quota.consume(checks);
  if (!r.ok) {
    return res.status(429).json({ error: 'Limite d\u2019analyses atteinte pour aujourd\u2019hui.' });
  }

  try {
    // Corps construit par le serveur : pas d'outils (web search), modèle et tokens imposés.
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: req.body.system,
        messages: req.body.messages,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      await quota.release(r.done);
      return res.status(response.status).json(data);
    }
    return res.status(200).json(data);
  } catch (e) {
    await quota.release(r.done);
    return res.status(502).json({ error: 'Service IA indisponible, réessaie plus tard.' });
  }
}
