import { getDeployStore, getStore } from '@netlify/blobs';
import { articles } from '../../src/guide-content.js';
import guides from '../../src/new-guides.json' with { type: 'json' };

const name = 'demo-events';
const events = new Set(['open', 'success']);
const paths = new Set(['/', '/rehber/']);
for (const { slug } of articles) paths.add(`/rehber/${slug}/`);
for (const pair of Object.values(guides)) {
  paths.add(`/rehber/${pair.tr.slug}/`);
  paths.add(`/en/rehber/${pair.en.slug}/`);
}

export async function recordDemoMetric(request, origin, append, clock = Date.now) {
  const response = (status) => new Response(null, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
  if (request.method !== 'POST') return response(405);
  if (request.headers.get('Origin') !== origin || request.headers.get('Sec-Fetch-Site') === 'cross-site') return response(403);
  if (request.headers.get('DNT') === '1' || request.headers.get('Sec-GPC') === '1') return response(204);
  if (request.headers.get('Content-Type')?.split(';', 1)[0] !== 'application/json') return response(415);

  const reader = request.body?.getReader();
  if (!reader) return response(400);
  const decoder = new TextDecoder();
  let bytes = 0;
  let json = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 256) {
      await reader.cancel();
      return response(413);
    }
    json += decoder.decode(value, { stream: true });
  }
  let data;
  try { data = JSON.parse(json + decoder.decode()); } catch { return response(400); }
  if (!data || typeof data.path !== 'string' || !events.has(data.type) || Object.keys(data).length !== 2) return response(400);
  const path = data.path.endsWith('/') ? data.path : data.path + '/';
  if (!paths.has(path) || !data.path.startsWith('/')) return response(400);
  const day = new Date(clock()).toISOString().slice(0, 10);
  const slug = path === '/' ? 'home' : path.slice(1, -1);
  await append(`${day}/${data.type}/${slug}/${crypto.randomUUID()}`);
  return response(204);
}

export default async function demoMetrics(request, context) {
  const production = context.deploy.context === 'production';
  const url = new URL(request.url);
  const expected = production ? 'https://koprumezun.com' : url.origin;
  if (production && url.origin !== expected) return new Response(null, { status: 404 });
  return recordDemoMetric(request, expected, (key) => {
    // Per-event immutable objects avoid lost updates without a shared blob counter.
    const store = production ? getStore(name) : getDeployStore(name);
    return store.set(key, '', { onlyIfNew: true });
  });
}

export const config = {
  rateLimit: { action: 'rate_limit', aggregateBy: 'ip', windowLimit: 20, windowSize: 60 },
};
