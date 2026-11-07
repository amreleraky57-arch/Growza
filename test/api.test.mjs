import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createApp } from '../server/app.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = '/api/v1';
const TOKEN = 'growza-test-token-isolated-local-only-2026';
const SERVICE = 'تصميم وتطوير المواقع';

function lead(overrides = {}) {
  return { name: 'Test Person', email: 'person@example.test', service: SERVICE,
    message: 'A test project requiring a company website.', consent: true,
    request_id: randomUUID(), ...overrides };
}

async function fixture(t, options = {}) {
  const runtimeRoot = join(projectRoot, 'test', '.runtime');
  await mkdir(runtimeRoot, { recursive: true });
  const root = await mkdtemp(join(runtimeRoot, 'api-'));
  const dataDir = join(root, '.local');
  const publicDir = join(root, 'dist');
  await mkdir(publicDir, { recursive: true });
  await mkdir(join(publicDir, 'assets'), { recursive: true });
  await mkdir(join(root, 'docs'), { recursive: true });
  await writeFile(join(publicDir, 'index.html'), '<!doctype html><title>GROWZA test</title>');
  await writeFile(join(publicDir, 'app.js'), '/* local test asset */');
  await writeFile(join(publicDir, 'assets', 'test.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  // Reproduce the flat-public-root layout: private folders may be siblings of assets.
  await mkdir(join(publicDir, '.local'), { recursive: true });
  await mkdir(join(publicDir, 'docs'), { recursive: true });
  await writeFile(join(publicDir, '.local', 'admin-token.txt'), 'PRIVATE_TEST_MARKER');
  await writeFile(join(publicDir, 'docs', 'private.txt'), 'PRIVATE_TEST_MARKER');
  await writeFile(join(root, '.env'), 'PRIVATE_TEST_MARKER=never-expose');
  await writeFile(join(root, 'docs', 'private.txt'), 'PRIVATE_TEST_MARKER');
  await mkdir(dataDir, { recursive: true });
  await writeFile(join(dataDir, 'private.txt'), 'PRIVATE_TEST_MARKER');
  let app;
  let base;
  const boot = async () => {
    app = createApp({ dataDir, publicDir, adminToken: TOKEN, rateLimitMax: 100, ...options });
    await new Promise((ok, reject) => { app.server.once('error', reject); app.server.listen(0, '127.0.0.1', ok); });
    base = `http://127.0.0.1:${app.server.address().port}`;
  };
  await boot();
  t.after(async () => { await app.close(); await rm(root, { recursive: true, force: true }); });
  const request = async (path, { method = 'GET', body, auth = false, headers = {} } = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: { ...(auth ? { Authorization: `Bearer ${TOKEN}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) })
    });
    const text = await response.text();
    let json;
    try { json = JSON.parse(text); } catch { /* static responses are intentionally not JSON */ }
    return { status: response.status, headers: response.headers, text, json };
  };
  return {
    request, get base() { return base; }, get db() { return app.db; }, root, dataDir,
    restart: async () => { await app.close(); await boot(); }
  };
}

function error(response, expected) {
  assert.equal(response.status, expected, response.text);
  assert.equal(typeof response.json?.error?.code, 'string');
  assert.equal(typeof response.json?.error?.message, 'string');
  assert.ok(!response.text.includes('SQLITE_'), 'database internals must not leak');
  assert.ok(!response.text.includes('PRIVATE_TEST_MARKER'), 'private files must not leak');
}

async function rawRequest(base, path) {
  const origin = new URL(base);
  return new Promise((resolveResult, reject) => {
    const request = http.get({ hostname: origin.hostname, port: origin.port, path }, response => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => resolveResult({ status: response.statusCode, text }));
    });
    request.on('error', reject);
  });
}

test('health and public static assets are available without authentication', async t => {
  const f = await fixture(t);
  const health = await f.request(`${API}/health`);
  assert.equal(health.status, 200);
  assert.equal(health.json.data.status, 'ok');
  assert.equal(health.json.data.api_version, 'v1');
  const page = await f.request('/');
  assert.equal(page.status, 200);
  assert.match(page.text, /GROWZA test/);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.equal((await f.request('/assets/test.svg')).status, 200);
});

test('admin data endpoints require bearer authentication and suppress private content', async t => {
  const f = await fixture(t);
  for (const path of ['/leads', '/clients', '/integrations/erp/status', '/integrations/erp/events']) {
    error(await f.request(API + path), 401);
  }
  error(await f.request(`${API}/leads`, { headers: { Authorization: 'Bearer wrong-token' } }), 401);
  const authorized = await f.request(`${API}/leads`, { auth: true });
  assert.equal(authorized.status, 200);
  assert.deepEqual(authorized.json.data, []);
  assert.equal(authorized.json.meta.total, 0);
});

test('lead validation rejects missing consent, invalid values, honeypot and unknown fields', async t => {
  const f = await fixture(t);
  const invalid = [
    { consent: false }, { consent: undefined }, { name: ' ' }, { email: 'broken' },
    { service: 'Not a supported service' }, { message: 'no' }, { request_id: 'not-a-uuid' },
    { phone: 'not a phone' }, { website: 'https://spam.example.test' },
    { status: 'won' }, { internal_notes: 'not publicly writable' }, { message: 'x'.repeat(2001) }
  ];
  for (const fields of invalid) {
    error(await f.request(`${API}/leads`, { method: 'POST', body: lead(fields) }), 422);
  }
  const stored = await f.request(`${API}/leads`, { auth: true });
  assert.equal(stored.json.meta.total, 0);
});

test('JSON/media/body-size and origin checks fail safely before writing', async t => {
  const f = await fixture(t, { maxBodyBytes: 1024 });
  error(await f.request(`${API}/leads`, { method: 'POST', body: '{malformed' }), 400);
  error(await f.request(`${API}/leads`, { method: 'POST', body: 'text', headers: { 'Content-Type': 'text/plain' } }), 415);
  error(await f.request(`${API}/leads`, { method: 'POST', body: lead({ message: 'x'.repeat(1500) }) }), 413);
  error(await f.request(`${API}/leads`, { method: 'POST', body: lead(), headers: { Origin: 'https://untrusted.example.test' } }), 403);
  const ownOrigin = await f.request(`${API}/leads`, { method: 'POST', body: lead(), headers: { Origin: f.base } });
  assert.equal(ownOrigin.status, 201, ownOrigin.text);
  assert.equal((await f.request(`${API}/leads`, { auth: true })).json.meta.total, 1);
});

test('valid leads persist, public receipts contain no PII, and idempotency prevents duplicates', async t => {
  const f = await fixture(t);
  const payload = lead({ phone: '+966 50 123 4567', business: 'Test Business' });
  const created = await f.request(`${API}/leads`, { method: 'POST', body: payload });
  assert.equal(created.status, 201, created.text);
  assert.deepEqual(Object.keys(created.json.data).sort(), ['id', 'reference', 'status', 'created_at'].sort());
  assert.equal(created.json.data.status, 'new');
  assert.ok(created.json.data.reference);
  for (const value of [payload.email, payload.name, payload.message, payload.phone]) assert.ok(!created.text.includes(value));
  const replay = await f.request(`${API}/leads`, { method: 'POST', body: payload });
  assert.equal(replay.status, 200, replay.text);
  assert.deepEqual(replay.json.data, created.json.data);
  error(await f.request(`${API}/leads`, { method: 'POST', body: { ...payload, message: 'Changed project content.' } }), 409);
  const list = await f.request(`${API}/leads?limit=1&offset=0`, { auth: true });
  assert.equal(list.json.meta.total, 1);
  assert.equal(list.json.meta.limit, 1);
  assert.equal(list.json.data[0].email, payload.email);
  const detail = await f.request(`${API}/leads/${created.json.data.id}`, { auth: true });
  assert.equal(detail.status, 200);
  assert.equal(detail.json.data.business, payload.business);
  await f.restart();
  const durableReplay = await f.request(`${API}/leads`, { method: 'POST', body: payload });
  assert.equal(durableReplay.status, 200);
  assert.deepEqual(durableReplay.json.data, created.json.data);
});

test('a rejected payload does not consume its idempotency key', async t => {
  const f = await fixture(t);
  const payload = lead();
  error(await f.request(`${API}/leads`, { method: 'POST', body: { ...payload, consent: false } }), 422);
  const corrected = await f.request(`${API}/leads`, { method: 'POST', body: payload });
  assert.equal(corrected.status, 201, corrected.text);
  assert.equal((await f.request(`${API}/leads`, { auth: true })).json.meta.total, 1);
});

test('idempotency compares normalized content and treats omitted optional fields as empty', async t => {
  const f = await fixture(t);
  const payload = lead();
  const first = await f.request(`${API}/leads`, { method: 'POST', body: payload });
  const normalizedReplay = await f.request(`${API}/leads`, { method: 'POST', body: {
    ...payload, name: `  ${payload.name}  `, email: 'PERSON@EXAMPLE.TEST',
    message: ` ${payload.message} `, phone: '', business: '', website: '', request_id: payload.request_id.toUpperCase()
  } });
  assert.equal(normalizedReplay.status, 200, normalizedReplay.text);
  assert.deepEqual(normalizedReplay.json.data, first.json.data);
  error(await f.request(`${API}/leads`, { method: 'POST', body: { ...payload, business: 'Different Business' } }), 409);
});

test('concurrent replay requests create exactly one lead and one lead-created outbox event', async t => {
  const f = await fixture(t);
  const payload = lead();
  const results = await Promise.all(Array.from({ length: 5 }, () => f.request(`${API}/leads`, { method: 'POST', body: payload })));
  assert.equal(results.filter(r => r.status === 201).length, 1);
  assert.ok(results.every(r => r.status === 200 || r.status === 201), JSON.stringify(results));
  assert.equal(new Set(results.map(r => r.json.data.id)).size, 1);
  assert.equal((await f.request(`${API}/leads`, { auth: true })).json.meta.total, 1);
  const events = await f.request(`${API}/integrations/erp/events`, { auth: true });
  assert.equal(events.json.meta.total, 1);
});

test('lead search, pagination, status changes and internal notes are strict and durable', async t => {
  const f = await fixture(t);
  const created = await f.request(`${API}/leads`, { method: 'POST', body: lead() });
  const id = created.json.data.id;
  const notes = "Call next week. Literal SQL: '); DROP TABLE leads; --";
  const updated = await f.request(`${API}/leads/${id}`, { method: 'PATCH', auth: true, body: { status: 'qualified', internal_notes: notes } });
  assert.equal(updated.status, 200, updated.text);
  assert.equal(updated.json.data.status, 'qualified');
  assert.equal(updated.json.data.internal_notes, notes);
  error(await f.request(`${API}/leads/${id}`, { method: 'PATCH', auth: true, body: { status: 'approved' } }), 422);
  error(await f.request(`${API}/leads/${id}`, { method: 'PATCH', auth: true, body: { email: 'overwrite@example.test' } }), 422);
  assert.equal((await f.request(`${API}/leads?status=qualified`, { auth: true })).json.meta.total, 1);
  assert.equal((await f.request(`${API}/leads?status=new`, { auth: true })).json.meta.total, 0);
  assert.equal((await f.request(`${API}/leads?q=person%40example.test`, { auth: true })).json.meta.total, 1);
  const injection = await f.request(`${API}/leads?q=${encodeURIComponent("' OR 1=1 --")}`, { auth: true });
  assert.equal(injection.status, 200);
  assert.equal(injection.json.meta.total, 0);
  for (const wildcard of ['%', '_']) {
    const literal = await f.request(`${API}/leads?q=${encodeURIComponent(wildcard)}`, { auth: true });
    assert.equal(literal.status, 200);
    assert.equal(literal.json.meta.total, 0, 'SQL wildcards must be treated literally');
  }
  for (const query of ['limit=0', 'limit=101', 'offset=-1', 'status=bogus']) error(await f.request(`${API}/leads?${query}`, { auth: true }), 422);
  await f.restart();
  const restored = await f.request(`${API}/leads/${id}`, { auth: true });
  assert.equal(restored.json.data.internal_notes, notes);
  assert.equal(restored.json.data.status, 'qualified');
});

test('lead conversion is atomic, replay-safe and reuses a unique-email client', async t => {
  const f = await fixture(t);
  const first = await f.request(`${API}/leads`, { method: 'POST', body: lead() });
  const path = `${API}/leads/${first.json.data.id}/convert`;
  const conversions = await Promise.all([1, 2, 3].map(() => f.request(path, { method: 'POST', auth: true, body: {} })));
  assert.equal(conversions.filter(r => r.status === 201).length, 1);
  assert.ok(conversions.every(r => r.status === 200 || r.status === 201));
  const clientId = conversions[0].json.data.client.id;
  for (const result of conversions) {
    assert.equal(result.json.data.client.id, clientId);
    assert.equal(result.json.data.lead.client_id, clientId);
    assert.equal(result.json.data.lead.status, 'won');
  }
  const another = await f.request(`${API}/leads`, { method: 'POST', body: lead({ email: 'PERSON@example.test' }) });
  const reused = await f.request(`${API}/leads/${another.json.data.id}/convert`, { method: 'POST', auth: true, body: {} });
  assert.equal(reused.status, 200, reused.text);
  assert.equal(reused.json.data.client.id, clientId);
  assert.equal((await f.request(`${API}/clients`, { auth: true })).json.meta.total, 1);
  error(await f.request(path, { method: 'POST', auth: true, body: { client_id: 'invented' } }), 422);
  assert.equal((await f.request(`${API}/clients`, { auth: true })).json.meta.total, 1);
});

test('client create/update enforces email uniqueness, strict fields and literal notes', async t => {
  const f = await fixture(t);
  const payload = { name: 'Test Client', email: 'client@example.test', business: 'Test Business', notes: 'Created in a test only.' };
  const created = await f.request(`${API}/clients`, { method: 'POST', auth: true, body: payload });
  assert.equal(created.status, 201, created.text);
  const id = created.json.data.id;
  error(await f.request(`${API}/clients`, { method: 'POST', auth: true, body: { ...payload, email: 'CLIENT@example.test' } }), 409);
  error(await f.request(`${API}/clients`, { method: 'POST', auth: true, body: { name: 'Missing Email' } }), 422);
  const updated = await f.request(`${API}/clients/${id}`, { method: 'PATCH', auth: true, body: { business: 'Updated Test', external_id: 'ERP-TEST-001', notes: "Literal ' quotes; -- not executable" } });
  assert.equal(updated.status, 200, updated.text);
  assert.equal(updated.json.data.business, 'Updated Test');
  assert.equal(updated.json.data.external_id, 'ERP-TEST-001');
  assert.equal(updated.json.data.notes, "Literal ' quotes; -- not executable");
  error(await f.request(`${API}/clients/${id}`, { method: 'PATCH', auth: true, body: { id: 'rewrite' } }), 422);
  const detail = await f.request(`${API}/clients/${id}`, { auth: true });
  assert.equal(detail.json.data.email, payload.email);
  await f.restart();
  assert.equal((await f.request(`${API}/clients/${id}`, { auth: true })).json.data.external_id, 'ERP-TEST-001');
});

test('conversion rolls back client, lead association and outbox together on write failure', async t => {
  const f = await fixture(t);
  const created = await f.request(`${API}/leads`, { method: 'POST', body: lead() });
  const id = created.json.data.id;
  f.db.exec("CREATE TRIGGER fail_test_conversion BEFORE INSERT ON erp_events WHEN NEW.type='lead.updated' BEGIN SELECT RAISE(ABORT, 'test-only failure'); END;");
  error(await f.request(`${API}/leads/${id}/convert`, { method: 'POST', auth: true, body: {} }), 500);
  assert.equal((await f.request(`${API}/clients`, { auth: true })).json.meta.total, 0);
  const leadAfterFailure = await f.request(`${API}/leads/${id}`, { auth: true });
  assert.equal(leadAfterFailure.json.data.status, 'new');
  assert.equal(leadAfterFailure.json.data.client_id, null);
  assert.equal((await f.request(`${API}/integrations/erp/events`, { auth: true })).json.meta.total, 1);
  f.db.exec('DROP TRIGGER fail_test_conversion;');
  assert.equal((await f.request(`${API}/leads/${id}/convert`, { method: 'POST', auth: true, body: {} })).status, 201);
});

test('ERP stays disconnected and outbox acknowledgements are persistent and replay-safe', async t => {
  const f = await fixture(t);
  await f.request(`${API}/leads`, { method: 'POST', body: lead() });
  const status = await f.request(`${API}/integrations/erp/status`, { auth: true });
  assert.equal(status.status, 200, status.text);
  assert.equal(status.json.data.mode, 'not_connected');
  assert.ok(status.json.data.pending_events >= 1);
  const events = await f.request(`${API}/integrations/erp/events?status=pending`, { auth: true });
  assert.equal(events.status, 200, events.text);
  const event = events.json.data[0];
  for (const key of ['id', 'schema_version', 'type', 'entity_id', 'created_at', 'payload', 'status']) assert.ok(key in event, key);
  assert.equal(event.status, 'pending');
  const ackPath = `${API}/integrations/erp/events/${event.id}/ack`;
  const ack = await f.request(ackPath, { method: 'POST', auth: true, body: { external_id: 'ERP-EVENT-TEST-1' } });
  assert.equal(ack.status, 200, ack.text);
  const replay = await f.request(ackPath, { method: 'POST', auth: true, body: { external_id: 'ERP-EVENT-TEST-1' } });
  assert.equal(replay.status, 200, replay.text);
  error(await f.request(ackPath, { method: 'POST', auth: true, body: { external_id: 'DIFFERENT-ACK' } }), 409);
  error(await f.request(ackPath, { method: 'POST', auth: true, body: { status: 'pending' } }), 422);
  assert.equal((await f.request(`${API}/integrations/erp/events?status=pending`, { auth: true })).json.meta.total, events.json.meta.total - 1);
  await f.restart();
  const all = await f.request(`${API}/integrations/erp/events?status=acknowledged`, { auth: true });
  const restored = all.json.data.find(item => item.id === event.id);
  assert.ok(restored.acknowledged_at);
  assert.equal(restored.external_id, 'ERP-EVENT-TEST-1');
  assert.equal((await f.request(`${API}/integrations/erp/status`, { auth: true })).json.data.mode, 'not_connected');
});

test('acknowledging an old client event never overwrites an explicit client ERP mapping', async t => {
  const f = await fixture(t);
  const created = await f.request(`${API}/clients`, { method: 'POST', auth: true,
    body: { name: 'Mapped Test Client', email: 'mapped@example.test', external_id: 'CLIENT-MAPPING-V1' } });
  assert.equal(created.status, 201, created.text);
  const id = created.json.data.id;
  const pending = await f.request(`${API}/integrations/erp/events`, { auth: true });
  const originalEvent = pending.json.data.find(item => item.entity_id === id && item.type === 'client.created');
  assert.ok(originalEvent);
  const updated = await f.request(`${API}/clients/${id}`, { method: 'PATCH', auth: true,
    body: { external_id: 'CLIENT-MAPPING-V2' } });
  assert.equal(updated.status, 200);
  const ack = await f.request(`${API}/integrations/erp/events/${originalEvent.id}/ack`, {
    method: 'POST', auth: true, body: { external_id: 'EVENT-DELIVERY-ID-ONLY' } });
  assert.equal(ack.status, 200, ack.text);
  assert.equal(ack.json.data.external_id, 'EVENT-DELIVERY-ID-ONLY');
  assert.equal((await f.request(`${API}/clients/${id}`, { auth: true })).json.data.external_id, 'CLIENT-MAPPING-V2');
});

test('public write rate limit applies independently of authorized admin reads', async t => {
  const f = await fixture(t, { rateLimitMax: 2, rateLimitWindowMs: 60_000 });
  assert.equal((await f.request(`${API}/leads`, { method: 'POST', body: lead() })).status, 201);
  assert.equal((await f.request(`${API}/leads`, { method: 'POST', body: lead({ email: 'second@example.test' }) })).status, 201);
  const limited = await f.request(`${API}/leads`, { method: 'POST', body: lead({ email: 'third@example.test' }) });
  error(limited, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  assert.equal((await f.request(`${API}/leads`, { auth: true })).json.meta.total, 2);
});

test('static allowlist denies private source/data and encoded traversal paths', async t => {
  const f = await fixture(t);
  for (const path of ['/.env', '/.local/private.txt', '/.local/admin-token.txt', '/docs/private.txt', '/server/app.mjs', '/package.json', '/.git/config', '/%2e%2e/.env', '/assets/%2e%2e/%2e%2e/.env', '/assets/%252e%252e/.env', '/assets/%2e%2e%5c%2e%2e%5c.env', '/assets/..%2f.local/admin-token.txt', '/assets/%2e%2e%2f.local/admin-token.txt', '/assets/..%2fdocs/private.txt']) {
    const response = await rawRequest(f.base, path);
    assert.ok(response.status >= 400, `${path}: ${response.status}`);
    assert.ok(!response.text.includes('PRIVATE_TEST_MARKER'));
    assert.ok(!response.text.includes('growza-test-token'));
  }
});


test('payment HTTP routes require admin creation, verify public status and reject forged webhook',async t=>{
 let order;const provider={async add(payload){order=payload;return {success:true,transactionNo:'HTTP123',url:'https://payment.paylink.sa/pay/info/HTTP123'};},async get(){return {success:true,transactionNo:'HTTP123',amount:50,orderStatus:'Pending',gatewayOrderRequest:{orderNumber:order.orderNumber,currency:'SAR'}};}};
 const f=await fixture(t,{paymentConfig:{enabled:true,configured:true,mode:'sandbox',origin:'https://www.growza.digital',webhook:'isolated-http-test-secret-at-least-32-chars',account:'test'},paymentProvider:provider});
 const created=await f.request('/api/v1/leads',{method:'POST',body:lead()});
 const body={lead_id:created.json.data.id,request_id:randomUUID(),title:'Approved price',amount_minor:5000,mobile:'+966500000000',price_confirmed:true};
 assert.equal((await f.request('/api/v1/payments',{method:'POST',body})).status,401);
 assert.equal((await f.request('/api/v1/payments/config')).status,401);
 const payment=await f.request('/api/v1/payments',{method:'POST',body,auth:true});assert.equal(payment.status,201,JSON.stringify(payment.json));
 const result=await f.request('/api/v1/payments/'+payment.json.data.id+'/status?orderStatus=Paid');assert.equal(result.status,200);assert.equal(result.json.data.status,'pending');assert.equal(result.json.data.lead_id,undefined);
 const forged=await f.request('/api/v1/paylink/webhook',{method:'POST',body:{apiVersion:'v2',merchantAccountNo:'test',transactionNo:'HTTP123',orderStatus:'Paid'}});assert.equal(forged.status,401);
 const forbidden=await f.request('/api/v1/payments/'+payment.json.data.id+'/reconcile',{method:'POST',body:{},auth:true,headers:{Origin:'https://attacker.example'}});assert.equal(forbidden.status,403);
});
