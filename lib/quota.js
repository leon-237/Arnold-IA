import { createHash } from 'node:crypto';

const TTL_SECONDS = 60 * 60 * 48;

// Stockage en mémoire : suffisant pour tester, PAS fiable en production
// (chaque instance serverless a sa propre mémoire).
export function memoryStore() {
  const counts = new Map();
  return {
    async incr(key) {
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      return n;
    },
    async decr(key) {
      counts.set(key, (counts.get(key) ?? 0) - 1);
    },
  };
}

// Upstash Redis (plan gratuit suffisant au départ) via son API REST.
export function upstashStore(url, token) {
  async function pipeline(commands) {
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
    });
    if (!res.ok) throw new Error(`Upstash ${res.status}`);
    return res.json();
  }
  return {
    async incr(key) {
      const [{ result }] = await pipeline([
        ['INCR', key],
        ['EXPIRE', key, TTL_SECONDS],
      ]);
      return result;
    },
    async decr(key) {
      await pipeline([['DECR', key]]);
    },
  };
}

// checks: [{ key, limit }]. Retourne { ok, done } ; done = clés incrémentées.
export function createQuota(store) {
  async function consume(checks) {
    const done = [];
    for (const { key, limit } of checks) {
      const n = await store.incr(key);
      done.push(key);
      if (n > limit) {
        await release(done);
        return { ok: false, done: [] };
      }
    }
    return { ok: true, done };
  }
  async function release(keys) {
    for (const key of keys) await store.decr(key);
  }
  return { consume, release };
}

export function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function hashIp(ip) {
  return createHash('sha256').update(String(ip)).digest('hex').slice(0, 16);
}
