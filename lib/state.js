import { upstashStore, memoryStore } from './store.js';

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
// Sans Upstash, les compteurs ne sont pas partagés : les endpoints refusent de servir.
export const hasStore = Boolean(url && token);
export const store = hasStore ? upstashStore(url, token) : memoryStore();
