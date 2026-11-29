import { getDeployStore, getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
import { articles } from '../../src/guide-content.js';
import guides from '../../src/new-guides.json' with { type: 'json' };

const name = 'demo-events';
const paths = new Set(['/', '/rehber/']);
for (const { slug } of articles) paths.add(`/rehber/${slug}/`);
for (const pair of Object.values(guides)) {
  paths.add(`/rehber/${pair.tr.slug}/`);
  paths.add(`/en/rehber/${pair.en.slug}/`);
}

function pageSlug(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return null;
  const path = value.endsWith('/') ? value : value + '/';
  if (!paths.has(path)) return null;
  return path === '/' ? 'home' : path.slice(1, -1);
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
  if (!data || data.type !== 'open' || Object.keys(data).length !== 2) return response(400);
  const slug = pageSlug(data.path);
  if (!slug) return response(400);
  const day = new Date(clock()).toISOString().slice(0, 10);
  await append(`${day}/open/${slug}/${crypto.randomUUID()}`);
  return response(204);
}

export async function recordVerifiedDemoForm(event, append, clock = Date.now) {
  const data = event.data;
  const day = data?.['demo-measure-day'];
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || typeof data.need !== 'string') return;
  const timestamp = Date.parse(day);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== day) return;
  const now = clock();
  if (timestamp > now || now - timestamp >= 90 * 86400000) return;

  const [reference, source] = data.need.split(/(?:\r?\n){2}/).slice(-2);
  const id = /^(?:Request reference|Talep numarası): ([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.exec(reference)?.[1];
  const slug = pageSlug(/^Page: (\S+)$/.exec(source)?.[1]);
  if (!id || !slug) return;
  const opaque = createHash('sha256').update(id.toLowerCase()).digest('hex');
  await append(`${day}/success/${slug}/${opaque}`);
}

async function demoMetrics(request, context) {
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

export default {
  fetch: demoMetrics,
  // Netlify checks its platform event signature before calling this handler.
  formSubmitted: (event) => recordVerifiedDemoForm(event,
    (key) => getStore(name).set(key, '', { onlyIfNew: true })),
};

export const config = {
  rateLimit: { action: 'rate_limit', aggregateBy: 'ip', windowLimit: 20, windowSize: 60 },
};
