import { randomUUID } from 'node:crypto';
import { PLANS, isValidPhone } from '../lib/plans.js';
import { collect } from '../lib/campay.js';
import { store, hasStore } from '../lib/state.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
  if (!hasStore) return res.status(503).json({ error: 'Serveur non configuré.' });

  const { plan, phone } = req.body ?? {};
  if (!PLANS[plan]) return res.status(400).json({ error: 'Offre inconnue.' });
  if (!isValidPhone(phone)) return res.status(400).json({ error: 'Numéro invalide (chiffres, avec indicatif pays).' });

  try {
    const externalReference = randomUUID();
    const reference = await collect({
      amount: PLANS[plan].priceXAF,
      phone,
      description: `Arnold - abonnement ${PLANS[plan].label}`,
      externalReference,
    });
    await store.set(`pay:${reference}`, { plan, status: 'PENDING', createdAt: Date.now() }, 60 * 60 * 48);
    return res.status(200).json({ reference, amount: PLANS[plan].priceXAF });
  } catch {
    return res.status(502).json({ error: 'Paiement impossible pour le moment. Réessaie.' });
  }
}
