import { PLANS } from '../lib/plans.js';
import { store, hasStore } from '../lib/state.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-4-5-20251001';
const MAX_TOKENS = 2000;
const MAX_SYSTEM_CHARS = 12000;
const MAX_PROMPT_CHARS = 4000;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '';
const FC_MODES = ['FC24_4v4', 'FC26_5v5', 'FC25_3v3'];
const MAJOR_LEAGUES = ['premier-league', 'la-liga', 'serie-a', 'bundesliga', 'ligue-1', 'champions-league'];
// Analyses automatiques : hors abonnement, plafonnées par championnat et par jour.
const AUTO_PER_LEAGUE_PER_DAY = Number(process.env.LIMIT_AUTO_PER_LEAGUE ?? 4);
const GLOBAL_PER_DAY = Number(process.env.LIMIT_GLOBAL_PER_DAY ?? 100000); // sécurité budgétaire, au-dessus des quotas

function setCors(req, res) {
  if (ALLOWED_ORIGIN && req.headers.origin === ALLOWED_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Token');
}

function validate(body) {
  if (!body || typeof body !== 'object') return 'Requête invalide.';
  if (typeof body.system !== 'string' || body.system.length > MAX_SYSTEM_CHARS) return 'Système invalide.';
  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 10) return 'Messages invalides.';
  for (const m of body.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') return 'Messages invalides.';
    if (m.content.length > MAX_PROMPT_CHARS) return 'Message trop long.';
  }
  if (body.kind === 'fc-prediction') return FC_MODES.includes(body.mode) ? null : 'Mode FC inconnu.';
  if (body.kind === 'auto-league') return MAJOR_LEAGUES.includes(body.championship) ? null : 'Championnat non pris en charge.';
  return 'Type de requête inconnu.';
}

export default async function handler(req, res) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
  if (req.headers.origin && ALLOWED_ORIGIN && req.headers.origin !== ALLOWED_ORIGIN) {
    return res.status(403).json({ error: 'Origine non autorisée.' });
  }
  if (!process.env.ANTHROPIC_KEY) return res.status(500).json({ error: 'Clé API non configurée sur le serveur.' });
  if (!hasStore) return res.status(503).json({ error: 'Serveur non configuré.' });

  const err = validate(req.body);
  if (err) return res.status(400).json({ error: err });

  const day = new Date().toISOString().slice(0, 10);
  const releases = [];
  const consume = async (key, limit, ttl) => {
    const n = await store.incr(key, ttl);
    releases.push(key);
    if (n > limit) return false;
    return true;
  };
  const refuse = async (res_, code, message) => {
    for (const k of releases) await store.decr(k);
    return res_.status(code).json({ error: message });
  };

  if (req.body.kind === 'auto-league') {
    if (!process.env.ADMIN_TOKEN || req.headers['x-admin-token'] !== process.env.ADMIN_TOKEN) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    if (!(await consume(`global:${day}`, GLOBAL_PER_DAY, 172800))) return refuse(res, 429, 'Plafond quotidien atteint.');
    if (!(await consume(`auto:${req.body.championship}:${day}`, AUTO_PER_LEAGUE_PER_DAY, 172800))) {
      return refuse(res, 429, 'Limite d’analyses atteinte pour ce championnat aujourd’hui.');
    }
  } else {
    // Abonnement requis. Le quota est une réserve unique qui compte toutes les analyses.
    const auth = String(req.headers.authorization ?? '');
    const code = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const sub = code ? await store.get(`sub:${code}`) : null;
    if (!sub) return res.status(402).json({ error: 'Abonnement requis.' });
    const plan = PLANS[sub.plan];
    const ttl = plan.days * 86400;
    if (!(await consume(`pool:${code}`, plan.pool, ttl))) {
      return refuse(res, 429, 'Quota de votre abonnement épuisé. Passez à une offre supérieure ou attendez le renouvellement.');
    }
    if (!(await consume(`global:${day}`, GLOBAL_PER_DAY, 172800))) return refuse(res, 429, 'Plafond quotidien atteint.');
  }

  try {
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
      for (const k of releases) await store.decr(k);
      return res.status(response.status).json(data);
    }
    return res.status(200).json(data);
  } catch {
    for (const k of releases) await store.decr(k);
    return res.status(502).json({ error: 'Service IA indisponible, réessaie plus tard.' });
  }
}
