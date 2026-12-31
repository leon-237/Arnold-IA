// Offres. Le quota ("pool") est GLOBAL : chaque analyse (réelle ou FC) le consomme.
// Prix en XAF (Cameroun) — à confirmer.
export const PLANS = {
  hebdo: { label: 'Hebdomadaire', days: 7, priceXAF: 1000, pool: 3000 },
  mensuel: { label: 'Mensuel', days: 30, priceXAF: 3000, pool: 12000 },
  annuel: { label: 'Annuel', days: 365, priceXAF: 25000, pool: 45000 },
};

export const isValidPhone = (p) => typeof p === 'string' && /^\d{9,15}$/.test(p);
