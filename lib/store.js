// Stockage clé/valeur. Upstash en production ; mémoire en développement seulement.
export function upstashStore(url, token) {
  async function cmd(...args) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`Upstash ${res.status}`);
    return (await res.json()).result;
  }
  return {
    async get(key) {
      const v = await cmd('GET', key);
      return v == null ? null : JSON.parse(v);
    },
    async set(key, value, ttlSeconds) {
      await cmd('SET', key, JSON.stringify(value), 'EX', ttlSeconds);
    },
    // Compteur : le TTL n'est posé qu'à la création, donc il ne se prolonge pas.
    async incr(key, ttlSeconds) {
      const n = await cmd('INCR', key);
      if (n === 1) await cmd('EXPIRE', key, ttlSeconds);
      return n;
    },
    async decr(key) {
      await cmd('DECR', key);
    },
  };
}

export function memoryStore() {
  const data = new Map();
  return {
    async get(key) { return data.has(key) ? data.get(key) : null; },
    async set(key, value) { data.set(key, value); },
    async incr(key) { const n = (data.get(key) ?? 0) + 1; data.set(key, n); return n; },
    async decr(key) { data.set(key, (data.get(key) ?? 0) - 1); },
  };
}
