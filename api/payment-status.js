import { randomBytes } from 'node:crypto';
import { PLANS } from '../lib/plans.js';
import { transactionStatus } from '../lib/campay.js';
import { store, hasStore } from '../lib/state.js';

// Interroge Campay (source de vérité) et crée la clé d'abonnement une seule fois.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Méthode non autorisée.' });
  if (!hasStore) return res.status(503).json({ error: 'Serveur non configuré.' });

  const reference = String(req.query?.reference ?? '');
  if (!/^[\w-]{6,80}$/.test(reference)) return res.status(400).json({ error: 'Référence invalide.' });

  const pay = await store.get(`pay:${reference}`);
  if (!pay) return res.status(404).json({ error: 'Paiement inconnu.' });
  if (pay.code) return res.status(200).json({ status: 'SUCCESSFUL', code: pay.code });
  if (pay.status === 'FAILED') return res.status(200).json({ status: 'FAILED' });

  let t;
  try {
    t = await transactionStatus(reference);
  } catch {
    return res.status(502).json({ error: 'Vérification impossible, réessaie.' });
  }

  if (t.status === 'SUCCESSFUL') {
    const plan = PLANS[pay.plan];
    // Montant doit correspondre à l'offre : on ne donne pas un abonnement pour moins.
    if (!(t.amount >= plan.priceXAF)) {
      await store.set(`pay:${reference}`, { ...pay, status: 'FAILED' }, 60 * 60 * 48);
      return res.status(200).json({ status: 'FAILED' });
    }
    const code = randomBytes(16).toString('hex');
    const ttl = plan.days * 86400;
    await store.set(`sub:${code}`, { plan: pay.plan, startedAt: Date.now() }, ttl);
    await store.set(`pay:${reference}`, { ...pay, status: 'SUCCESSFUL', code }, 60 * 60 * 48);
    return res.status(200).json({ status: 'SUCCESSFUL', code });
  }
  if (t.status === 'FAILED') {
    await store.set(`pay:${reference}`, { ...pay, status: 'FAILED' }, 60 * 60 * 48);
    return res.status(200).json({ status: 'FAILED' });
  }
  return res.status(200).json({ status: 'PENDING' });
}
