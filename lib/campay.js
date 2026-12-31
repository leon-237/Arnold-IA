// Client Campay (MTN MoMo / Orange Money). Chemins repris du SDK communautaire
// campay-go-sdk v0.0.16 : À VÉRIFIER dans la doc officielle Campay avant mise en production.
const BASE = process.env.CAMPAY_BASE_URL || 'https://demo.campay.net';
const SCHEME = process.env.CAMPAY_AUTH_SCHEME || 'Token';

async function json(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Campay ${res.status}: ${body.message ?? body.detail ?? ''}`);
  return body;
}

export async function getToken() {
  const res = await fetch(`${BASE}/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: process.env.CAMPAY_USERNAME,
      password: process.env.CAMPAY_PASSWORD,
    }),
  });
  return (await json(res)).token;
}

// Demande un paiement sur le téléphone du client. Retourne la référence Campay.
export async function collect({ amount, phone, description, externalReference }) {
  const token = await getToken();
  const res = await fetch(`${BASE}/collect/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `${SCHEME} ${token}` },
    body: JSON.stringify({
      amount,
      currency: process.env.CAMPAY_CURRENCY || 'XAF',
      from: phone,
      description,
      external_reference: externalReference,
    }),
  });
  return (await json(res)).reference;
}

// Retourne { status: 'SUCCESSFUL' | 'PENDING' | 'FAILED', amount }.
export async function transactionStatus(reference) {
  const token = await getToken();
  const res = await fetch(`${BASE}/api/utilities/transaction/${encodeURIComponent(reference)}/`, {
    headers: { Authorization: `${SCHEME} ${token}` },
  });
  const t = await json(res);
  return { status: t.status, amount: Number(t.amount) };
}
