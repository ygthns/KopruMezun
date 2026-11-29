import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordDemoMetric } from '../netlify/functions/demo-metrics.mjs';

const origin = 'https://koprumezun.com';
const date = Date.parse('2026-11-29T10:00:00Z');
const path = '/en/rehber/university-alumni-platform-first-90-days/';
const makeRequest = (body, headers = {}) => new Request(origin + '/.netlify/functions/demo-metrics', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
  body: JSON.stringify(body),
});

test('demo counts preserve the public English guide and keep events separate', async () => {
  const keys = [];
  const record = (type) => recordDemoMetric(makeRequest({ type, path }), origin, (key) => keys.push(key), () => date);
  const responses = await Promise.all([record('open'), record('success'), record('open')]);
  assert.deepEqual(responses.map((item) => item.status), [204, 204, 204]);
  assert.equal(new Set(keys).size, 3);
  for (const key of keys) assert.match(key, /^2026-11-29\/(open|success)\/en\/rehber\/university-alumni-platform-first-90-days\/[\da-f-]{36}$/);
  assert.equal(keys.filter((key) => key.includes('/success/')).length, 1);
});

test('demo counts decline private paths, extra fields, cross-origin requests and opt-outs', async () => {
  const append = () => assert.fail('Rejected events must leave storage untouched');
  for (const [body, headers, status] of [
    [{ type: 'open', path }, { Origin: 'https://example.org' }, 403],
    [{ type: 'open', path }, { 'Sec-Fetch-Site': 'cross-site' }, 403],
    [{ type: 'open', path }, { 'Sec-GPC': '1' }, 204],
    [{ type: 'open', path }, { DNT: '1' }, 204],
    [{ type: 'open', path: path + '?contact=test' }, {}, 400],
    [{ type: 'open', path: '/rehber/unknown/' }, {}, 400],
    [{ type: 'open', path, email: 'test@example.org' }, {}, 400],
    [{ type: 'open', path: '/' + 'a'.repeat(300) }, {}, 413],
  ]) {
    assert.equal((await recordDemoMetric(makeRequest(body, headers), origin, append)).status, status);
  }
});
