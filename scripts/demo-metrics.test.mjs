import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordDemoMetric, recordVerifiedDemoForm } from '../netlify/functions/demo-metrics.mjs';

const origin = 'https://koprumezun.com';
const date = Date.parse('2026-11-29T10:00:00Z');
const path = '/en/rehber/university-alumni-platform-first-90-days/';
const makeRequest = (body, headers = {}) => new Request(origin + '/.netlify/functions/demo-metrics', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
  body: JSON.stringify(body),
});

test('the public endpoint counts opens but rejects attempted submission counts', async () => {
  const keys = [];
  const record = (type) => recordDemoMetric(makeRequest({ type, path }), origin, (key) => keys.push(key), () => date);
  const responses = await Promise.all([record('open'), record('success'), record('open')]);
  assert.deepEqual(responses.map((item) => item.status), [204, 400, 204]);
  assert.equal(new Set(keys).size, 2);
  for (const key of keys) assert.match(key, /^2026-11-29\/open\/en\/rehber\/university-alumni-platform-first-90-days\/[\da-f-]{36}$/);
});

test('verified, opted-in form submissions preserve the source and reuse a key on redelivery', async () => {
  const keys = [];
  const reference = '62ca0af9-f648-4df1-8e18-fb32a0e1b189';
  const source = `Request reference: ${reference}\r\n\r\nPage: ${path}`;
  const data = { 'demo-measure-day': '2026-11-29', need: source, email: 'example@example.org' };
  const record = (fields, time = date) => recordVerifiedDemoForm({ data: fields }, (key) => keys.push(key), () => time);
  await record(data);
  await record(data, date + 86400000);
  await record({ ...data, 'demo-measure-day': undefined });
  await record({ ...data, need: source + '?private=x' });
  await record({ ...data, 'demo-measure-day': '2026-11-30' });
  await record({ ...data, 'demo-measure-day': '2026-12-99' });
  await record({ ...data, 'demo-measure-day': '2026-01-28' });
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
  assert.match(keys[0], /^2026-11-29\/success\/en\/rehber\/university-alumni-platform-first-90-days\/[\da-f]{64}$/);
  assert(!keys[0].includes(reference));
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
