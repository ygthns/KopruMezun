import { getStore } from '@netlify/blobs';

export default async function expireDemoMetrics() {
  const store = getStore('demo-events');
  const cutoff = new Date(Date.now() - 89 * 86400000).toISOString().slice(0, 10);
  for await (const { blobs } of store.list({ paginate: true })) {
    const expired = blobs.filter(({ key }) => /^\d{4}-\d{2}-\d{2}\//.test(key) && key.slice(0, 10) < cutoff);
    for (const { key } of expired) await store.delete(key);
  }
  return new Response(null, { status: 204 });
}

export const config = { schedule: '17 1 * * *' };
