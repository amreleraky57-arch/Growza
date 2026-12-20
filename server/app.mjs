import {createMatjariBridge} from './matjari.mjs';
import {gatewayConfig} from './moyasar.mjs';
import {PaymentError} from './paylink.mjs';
import {createPayments} from './payments.mjs';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, realpathSync, statSync } from 'node:fs';
import { resolve, dirname, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = '/api/v1';
const statuses = ['new', 'contacted', 'qualified', 'won', 'lost'];
const services = ['إدارة التواصل الاجتماعي', 'الإعلانات والأداء', 'الهوية البصرية', 'تصميم وتطوير المواقع', 'الاستشارات', 'مشروع متكامل'];
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
// Public service catalog deliberately excludes private package prices and payment terms.
export function publicCatalog(catalog){
  const {plans,...rest}=catalog;
  return {...rest,plans:plans.map(({id,category,slot,name,description,features})=>({id,category,slot,name,description,features}))};
}
const staticFiles = new Set(['/index.html', '/style.css', '/app.js', '/admin.html', '/admin.js', '/admin.css','/payment-result.html','/payment-result.js']);
const now = () => new Date().toISOString();
const hash = value => createHash('sha256').update(value).digest();

export class ApiError extends Error {
  constructor(status, code, message, fields) { super(message); Object.assign(this, { status, code, fields }); }
}
const invalid = fields => { throw new ApiError(422, 'validation_error', 'يرجى التحقق من البيانات المدخلة.', fields); };
const missing = () => { throw new ApiError(404, 'not_found', 'السجل المطلوب غير موجود.'); };

function objectPayload(body, allowed, required = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid({ body: 'أرسل كائن JSON صالحًا.' });
  const errors = Object.create(null);
  for (const key of Object.keys(body)) if (!allowed.includes(key)) errors[key] = 'حقل غير مدعوم.';
  for (const key of required) if (!(key in body)) errors[key] = 'هذا الحقل مطلوب.';
  if (Object.keys(errors).length) invalid(errors);
}

function text(value, key, { min = 0, max = 255, required = false } = {}) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string') invalid({ [key]: 'أدخل نصًا صالحًا.' });
  const cleaned = value.trim().normalize('NFC');
  if ((required && cleaned.length < min) || cleaned.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(cleaned)) invalid({ [key]: `أدخل نصًا بطول ${min} إلى ${max} حرف.` });
  return cleaned;
}
function email(value, required = false) {
  const result = text(value, 'email', { max: 254, min: 3, required });
  if (result !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(result)) invalid({ email: 'أدخل بريدًا إلكترونيًا صالحًا.' });
  return result?.toLowerCase();
}
function phone(value) {
  const result = text(value, 'phone', { max: 25 });
  if (result) {
    const digits = result.replace(/[^\d\u0660-\u0669\u06f0-\u06f9]/gu, '');
    if (!/^[+\d\s()\-\u0660-\u0669\u06f0-\u06f9]+$/u.test(result) || digits.length < 7 || digits.length > 15) invalid({ phone: 'أدخل رقم تواصل صالحًا.' });
  }
  return result;
}
export function leadInput(body) {
  objectPayload(body, ['name', 'email', 'phone', 'business', 'service', 'message', 'consent', 'request_id', 'website'], ['name', 'email', 'service', 'message', 'consent', 'request_id']);
  if (body.consent !== true) invalid({ consent: 'الموافقة على حفظ الطلب مطلوبة.' });
  if (typeof body.request_id !== 'string' || !uuidPattern.test(body.request_id)) invalid({ request_id: 'معرّف الطلب غير صالح.' });
  if (body.website !== undefined && body.website !== '') invalid({ website: 'تعذّر قبول الطلب.' });
  if (!services.includes(body.service)) invalid({ service: 'اختر خدمة من القائمة.' });
  return { name: text(body.name, 'name', { min: 2, max: 100, required: true }), email: email(body.email, true), phone: phone(body.phone) || '', business: text(body.business, 'business', { max: 150 }) || '', service: body.service, message: text(body.message, 'message', { min: 5, max: 2000, required: true }), consent: true, request_id: body.request_id.toLowerCase() };
}
function clientInput(body, patch = false) {
  const keys = ['name', 'email', 'phone', 'business', 'notes', 'external_id'];
  objectPayload(body, keys, patch ? [] : ['name', 'email']);
  if (patch && !Object.keys(body).length) invalid({ body: 'أرسل حقلًا واحدًا على الأقل.' });
  const result = {};
  if ('name' in body) result.name = text(body.name, 'name', { min: 2, max: 100, required: true });
  if ('email' in body) result.email = email(body.email, true);
  if ('phone' in body) result.phone = phone(body.phone);
  if ('business' in body) result.business = text(body.business, 'business', { max: 150 });
  if ('notes' in body) result.notes = text(body.notes, 'notes', { max: 4000 });
  if ('external_id' in body) result.external_id = text(body.external_id, 'external_id', { max: 200 });
  return result;
}
function pagination(query) {
  const limit = query.has('limit') ? Number(query.get('limit')) : 20;
  const offset = query.has('offset') ? Number(query.get('offset')) : 0;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(offset) || offset < 0) invalid({ pagination: 'الحد بين 1 و100 والإزاحة عدد صحيح موجب أو صفر.' });
  return { limit, offset };
}

function initDatabase(dataDir) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(resolve(dataDir, 'growza.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 1) { db.close(); throw new Error('Database schema is newer than this application.'); }
  if (version === 0) db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE clients (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL DEFAULT '', business TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
      external_id TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE leads (
      id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, request_id TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL,
      name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', business TEXT NOT NULL DEFAULT '',
      service TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','qualified','won','lost')),
      internal_notes TEXT NOT NULL DEFAULT '', client_id TEXT REFERENCES clients(id), consent_at TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX leads_created_idx ON leads(created_at DESC);
    CREATE INDEX leads_status_idx ON leads(status,created_at DESC);
    CREATE INDEX clients_created_idx ON clients(created_at DESC);
    CREATE TABLE erp_events (
      id TEXT PRIMARY KEY, schema_version INTEGER NOT NULL DEFAULT 1, type TEXT NOT NULL,
      entity_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','acknowledged')),
      acknowledged_at TEXT, external_id TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX erp_status_idx ON erp_events(status,created_at);
    PRAGMA user_version=1;
    COMMIT;
  `);
  return db;
}
function loadToken(dataDir, supplied) {
  const tokenPath = resolve(dataDir, 'admin-token.txt');
  let token = supplied;
  if (!token) {
    if (!existsSync(tokenPath)) {
      try { writeFileSync(tokenPath, randomBytes(32).toString('base64url') + '\n', { mode: 0o600, flag: 'wx' }); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    }
    token = readFileSync(tokenPath, 'utf8').trim();
  }
  if (typeof token !== 'string' || token.length < 32 || token.length > 512 || /\s/.test(token)) throw new Error('Admin token must contain 32 to 512 non-whitespace characters.');
  return token;
}
export function bodyJson(req, maxBytes) {
  if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw new ApiError(415, 'unsupported_media_type', 'أرسل البيانات بصيغة application/json.');
  if (Number(req.headers['content-length']) > maxBytes) throw new ApiError(413, 'body_too_large', 'حجم البيانات أكبر من المسموح.');
  if(req.body!==undefined){
    const encoded=typeof req.body==='string'?req.body:JSON.stringify(req.body);
    if(Buffer.byteLength(encoded)>maxBytes)throw new ApiError(413,'body_too_large','Request too large.');
    try{return Promise.resolve(JSON.parse(encoded));}catch{throw new ApiError(400,'invalid_json','Invalid JSON.');}
  }
  return new Promise((resolveBody, reject) => {
    let size = 0, chunks = [], done = false;
    req.on('data', chunk => {
      if (done) return;
      size += chunk.length;
      if (size > maxBytes) { done = true; chunks = []; reject(new ApiError(413, 'body_too_large', 'حجم البيانات أكبر من المسموح.')); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      try { resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new ApiError(400, 'invalid_json', 'صيغة JSON غير صالحة.')); }
    });
    req.on('error', () => { if (!done) reject(new ApiError(400, 'invalid_request', 'تعذّر قراءة الطلب.')); });
    req.on('aborted', () => { if (!done) reject(new ApiError(400, 'invalid_request', 'لم يكتمل إرسال الطلب.')); });
  });
}

export function createApp(options = {}) {
  const dataDir = resolve(options.dataDir || process.env.GROWZA_DATA_DIR || resolve(projectRoot, '.local'));
  const defaultPublic = existsSync(resolve(projectRoot, 'dist', 'index.html')) ? resolve(projectRoot, 'dist') : projectRoot;
  const publicDir = realpathSync(resolve(options.publicDir || options.staticDir || process.env.GROWZA_PUBLIC_DIR || defaultPublic));
  const db = options.db || initDatabase(dataDir);
  let token;
  try { token = options.serverless ? (options.adminToken || process.env.GROWZA_ADMIN_TOKEN) : loadToken(dataDir, options.adminToken || process.env.GROWZA_ADMIN_TOKEN);
    if (typeof token !== "string" || token.length < 32 || token.length > 512 || /\s/.test(token)) throw new Error("Configure GROWZA_ADMIN_TOKEN securely."); } catch (error) { db.close(); throw error; }
  const tokenHash = hash(token);
  const publicMax = options.rateLimitMax ?? 10;
  const rateWindow = options.rateLimitWindowMs ?? 10 * 60 * 1000;
  const bodyMax = options.maxBodyBytes ?? 16 * 1024;
  const rateBuckets = new Map();
  const host = options.host || process.env.HOST || '127.0.0.1';
  let closed = false;

  async function transaction(fn) { if(db.transaction)return db.transaction(fn); db.exec('BEGIN IMMEDIATE'); try { const result = await fn(); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } }
  async function event(type, entity) {
    (await db.prepare('INSERT INTO erp_events(id,type,entity_id,created_at,payload) VALUES(?,?,?,?,?)').run(randomUUID(), type, entity.id, now(), JSON.stringify(entity)));
  }
  const matjari=options.matjariBridge||createMatjariBridge(options.env||process.env);
  const payments=createPayments({db,transaction,event,config:options.paymentConfig||gatewayConfig(options.env||process.env),...(options.paymentProvider?{provider:options.paymentProvider}:{})});
  const leadFields = 'id,reference,name,email,phone,business,service,message,status,internal_notes,client_id,consent_at,created_at,updated_at';
  const getLead = async id => (await db.prepare(`SELECT ${leadFields} FROM leads WHERE id=?`).get(id));
  const getClient = async id => (await db.prepare('SELECT * FROM clients WHERE id=?').get(id));
  const publicLead = lead => ({ id: lead.id, reference: lead.reference, status: lead.status, created_at: lead.created_at });
  const getEvent = async id => { const row = (await db.prepare('SELECT * FROM erp_events WHERE id=?').get(id)); return row && { ...row, payload: JSON.parse(row.payload) }; };

  async function rateCheck(key, maximum, increment = true) {
    if(options.rateCheck)return options.rateCheck(key,maximum,increment,rateWindow);
    const timestamp = Date.now();
    if (rateBuckets.size >= 10000) for (const [bucketKey, value] of rateBuckets) if (timestamp >= value.expires) rateBuckets.delete(bucketKey);
    let bucket = rateBuckets.get(key);
    if (!bucket && rateBuckets.size >= 10000) throw new ApiError(429, 'rate_limited', 'طلبات كثيرة. حاول مرة أخرى لاحقًا.');
    if (!bucket || timestamp >= bucket.expires) { bucket = { count: 0, expires: timestamp + rateWindow }; rateBuckets.set(key, bucket); }
    if (bucket.count >= maximum) throw new ApiError(429, 'rate_limited', 'طلبات كثيرة. حاول مرة أخرى لاحقًا.');
    if (increment) bucket.count++;
  }
  async function admin(req) {
    const ip = options.clientIp ? options.clientIp(req) : req.socket.remoteAddress || 'unknown';
    await rateCheck(`auth:${ip}`, 10, false);
    const auth = req.headers.authorization || '';
    const supplied = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!supplied || supplied.length > 512 || !timingSafeEqual(hash(supplied), tokenHash)) {
      await rateCheck(`auth:${ip}`, 10);
      throw new ApiError(401, 'unauthorized', 'مفتاح الإدارة غير صالح أو غير موجود.');
    }
  }
  function secureHost(req) {
    if(options.serverless){
      const candidate=req.headers.host?.toLowerCase();
      if(!options.allowedHosts?.includes(candidate))throw new ApiError(403,"invalid_host","عنوان الطلب غير مسموح.");
      return;
    }
    let hostname, port;
    try { const address = new URL(`http://${req.headers.host}`); hostname = address.hostname; port = address.port || '80'; }
    catch { throw new ApiError(400, 'invalid_host', 'عنوان الطلب غير صالح.'); }
    const allowed = new Set(['127.0.0.1', 'localhost', '[::1]']);
    if (!['0.0.0.0', '::'].includes(host)) allowed.add(host);
    const actualPort = String(server.address()?.port || options.port || process.env.PORT || 4173);
    if (!allowed.has(hostname) || port !== actualPort) throw new ApiError(403, 'invalid_host', 'عنوان الطلب غير مسموح.');
  }
  function originCheck(req) {
    if (!req.headers.origin) return;
    let origin;
    try { origin = new URL(req.headers.origin); } catch { throw new ApiError(403, 'invalid_origin', 'مصدر الطلب غير مسموح.'); }
    if (!['http:', 'https:'].includes(origin.protocol) || origin.host.toLowerCase() !== req.headers.host.toLowerCase() || origin.username || origin.password) throw new ApiError(403, 'invalid_origin', 'مصدر الطلب غير مسموح.');
  }
  function send(res, status, payload) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(payload)); }
  async function createClient(input) {
    const timestamp = now();
    const entity = { id: randomUUID(), name: input.name, email: input.email, phone: input.phone || '', business: input.business || '', notes: input.notes || '', external_id: input.external_id || '', created_at: timestamp, updated_at: timestamp };
    (await db.prepare('INSERT INTO clients(id,name,email,phone,business,notes,external_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run(...Object.values(entity)));
    await event('client.created', entity);
    return entity;
  }
  async function api(req, res, url) {
    const path = url.pathname;
    const method = req.method;
    if (path === `${API}/health` && method === 'GET') {if(options.db)await db.query('SELECT 1');return send(res,200,{data:{status:'ok',api_version:'v1'}});}
    if(path===`${API}/site/catalog`&&method==='GET'){try{return send(res,200,{data:matjari.enabled?publicCatalog(await matjari.catalog()):{plans:[],mode:'static'}});}catch{return send(res,503,{error:{code:'catalog_unavailable',message:'تعذر تحديث الباقات؛ تواصل مع الفريق.'}});}}
    if(path===`${API}/site/view`&&method==='POST'){originCheck(req);await rateCheck('site-view:'+(options.clientIp?options.clientIp(req):req.socket.remoteAddress),60);const body=await bodyJson(req,bodyMax);objectPayload(body,['event_id','path','consent']);if(body.consent!==true||typeof body.event_id!=='string'||!uuidPattern.test(body.event_id)||typeof body.path!=='string'||!/^\/[a-zA-Z0-9/_-]{0,199}$/.test(body.path))invalid({consent:'تأكد من الموافقة والمسار.'});if(!matjari.enabled)return send(res,503,{error:{code:'analytics_unconfigured',message:'إحصائيات الموقع غير مربوطة.'}});try{return send(res,200,{data:await matjari.visit(body)});}catch{return send(res,503,{error:{code:'analytics_unavailable',message:'لم يتأكد تسجيل المشاهدة.'}});}}
    if(path===`${API}/paylink/webhook`&&method==='POST'){
      if(req.headers.origin)throw new ApiError(403,'server_to_server_only','هذا المسار لخادم Paylink.');
      await rateCheck('webhook:'+(options.clientIp?options.clientIp(req):req.socket.remoteAddress),120);
      return send(res,200,{data:await payments.webhook(req.headers,await bodyJson(req,bodyMax))});
    }
    const publicPayment=path.match(/^\/api\/v1\/payments\/([a-f0-9-]+)\/status$/i);
    if(publicPayment&&method==='GET'){
      await rateCheck('payment-status:'+(options.clientIp?options.clientIp(req):req.socket.remoteAddress),60);
      return send(res,200,{data:await payments.publicStatus(publicPayment[1])});
    }
    if (path === `${API}/leads` && method === 'POST') {
      originCheck(req); await rateCheck(`leads:${(options.clientIp ? options.clientIp(req) : req.socket.remoteAddress || 'unknown')}`, publicMax);
      const input = leadInput(await bodyJson(req, bodyMax));
      const fingerprint = hash(JSON.stringify(input)).toString('hex');
      const entity = await transaction(async () => {
      const previous = (await db.prepare('SELECT * FROM leads WHERE request_id=?').get(input.request_id));
      if (previous) {
        if (previous.request_hash !== fingerprint) throw new ApiError(409, 'idempotency_conflict', 'استُخدم معرّف الطلب لبيانات مختلفة.');
        return { row:previous, replay:true };
      }
      const timestamp = now(), id = randomUUID();
      const reference = `GZ-${timestamp.slice(0, 10).replaceAll('-', '')}-${randomBytes(4).toString('hex').toUpperCase()}`;
        (await db.prepare(`INSERT INTO leads(id,reference,request_id,request_hash,name,email,phone,business,service,message,consent_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, reference, input.request_id, fingerprint, input.name, input.email, input.phone, input.business, input.service, input.message, timestamp, timestamp, timestamp));
        const row = await getLead(id); await event('lead.created', row); return {row,replay:false};
      });
      if(matjari.enabled){try{const delivered=await matjari.lead(entity.row);await db.prepare("UPDATE erp_events SET status='acknowledged',external_id=?,acknowledged_at=? WHERE entity_id=? AND type='lead.created'").run(delivered.id,now(),entity.row.id);}catch{console.error('Matjari lead delivery pending; retry with the same submission ID.');}}
      return send(res, entity.replay ? 200 : 201, { data: publicLead(entity.row) });
    }
    await admin(req);
    if (['POST', 'PATCH', 'DELETE', 'PUT'].includes(method)) originCheck(req);
    if(path===`${API}/integrations/matjari/retry`&&method==='POST'){
      if(!matjari.enabled)throw new ApiError(503,'integration_unconfigured','ربط متجري غير مفعّل.');
      const rows=await db.prepare("SELECT * FROM erp_events WHERE type='lead.created' AND status='pending' ORDER BY created_at,id LIMIT 3").all();let delivered=0;
      for(const row of rows){try{const lead=await getLead(row.entity_id);const result=await matjari.lead(lead);await db.prepare("UPDATE erp_events SET status='acknowledged',external_id=?,acknowledged_at=? WHERE id=?").run(result.id,now(),row.id);delivered++;}catch{break;}}
      return send(res,200,{data:{attempted:rows.length,delivered}});
    }
    if(path===`${API}/payments/config`&&method==='GET')return send(res,200,{data:await payments.config()});
    if(path===`${API}/payments`&&method==='GET')return send(res,200,{data:await payments.list(url.searchParams.get('lead_id'))});
    if(path===`${API}/payments`&&method==='POST')return send(res,201,{data:await payments.create(await bodyJson(req,bodyMax))});
    const paymentCheck=path.match(/^\/api\/v1\/payments\/([a-f0-9-]+)\/reconcile$/i);
    if(paymentCheck&&method==='POST'){const body=await bodyJson(req,bodyMax);objectPayload(body,['transaction_no']);if(body.transaction_no!==undefined&&(typeof body.transaction_no!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(body.transaction_no)))invalid({transaction_no:'رقم معاملة غير صالح.'});return send(res,200,{data:await payments.check(paymentCheck[1],body.transaction_no)});}
    if (path === `${API}/leads` && method === 'GET') {
      const { limit, offset } = pagination(url.searchParams);
      const status = url.searchParams.get('status');
      if (status && !statuses.includes(status)) invalid({ status: 'حالة الطلب غير صالحة.' });
      const search = (url.searchParams.get('q') || url.searchParams.get('search') || '').trim();
      if (search.length > 200) invalid({ q: 'نص البحث طويل.' });
      const where = [], params = [];
      if (status) { where.push('status=?'); params.push(status); }
      if (search) { where.push('(name LIKE ? ESCAPE \'\\\' OR email LIKE ? ESCAPE \'\\\' OR business LIKE ? ESCAPE \'\\\' OR reference LIKE ? ESCAPE \'\\\')'); const term = `%${search.replace(/[\\%_]/g, '\\$&')}%`; params.push(term, term, term, term); }
      const clause = where.length ? ' WHERE ' + where.join(' AND ') : '';
      const total = (await db.prepare('SELECT count(*) AS count FROM leads' + clause).get(...params)).count;
      const rows = (await db.prepare(`SELECT ${leadFields} FROM leads${clause} ORDER BY created_at DESC,id LIMIT ? OFFSET ?`).all(...params, limit, offset));
      return send(res, 200, { data: rows, meta: { total, limit, offset } });
    }
    let match = path.match(/^\/api\/v1\/leads\/([0-9a-f-]+)$/i);
    if (match && ['GET', 'PATCH'].includes(method)) {
      let lead = await getLead(match[1]); if (!lead) missing();
      if (method === 'PATCH') {
        const body = await bodyJson(req, bodyMax); objectPayload(body, ['status', 'internal_notes']);
        if (!Object.keys(body).length) invalid({ body: 'أرسل حقلًا واحدًا على الأقل.' });
        if ('status' in body && !statuses.includes(body.status)) invalid({ status: 'حالة الطلب غير صالحة.' });
        const notes = text(body.internal_notes, 'internal_notes', { max: 4000 });
        lead = await transaction(async () => {
          lead=await getLead(lead.id);
          (await db.prepare('UPDATE leads SET status=?,internal_notes=?,updated_at=? WHERE id=?').run(body.status ?? lead.status, notes ?? lead.internal_notes, now(), lead.id));
          const row = await getLead(lead.id); await event('lead.updated', row); return row;
        });
      }
      return send(res, 200, { data: lead });
    }
    match = path.match(/^\/api\/v1\/leads\/([0-9a-f-]+)\/convert$/i);
    if (match && method === 'POST') {
      const body = await bodyJson(req, bodyMax); objectPayload(body, []);
      let lead = await getLead(match[1]); if (!lead) missing();
      if (lead.client_id) return send(res, 200, { data: { lead, client: await getClient(lead.client_id) } });
      let created = false;
      const result = await transaction(async () => {
        lead=await getLead(lead.id);
        if(lead.client_id)return {lead,client:await getClient(lead.client_id)};
        let client = (await db.prepare('SELECT * FROM clients WHERE email=? COLLATE NOCASE').get(lead.email));
        if (!client) { client = await createClient({ name: lead.name, email: lead.email, phone: lead.phone, business: lead.business }); created = true; }
        (await db.prepare('UPDATE leads SET client_id=?,status=?,updated_at=? WHERE id=?').run(client.id, 'won', now(), lead.id));
        lead = await getLead(lead.id); await event('lead.updated', lead);
        return { client, lead };
      });
      return send(res, created ? 201 : 200, { data: result });
    }
    if (path === `${API}/clients` && method === 'GET') {
      const { limit, offset } = pagination(url.searchParams);
      const search = (url.searchParams.get('q') || url.searchParams.get('search') || '').trim();
      if (search.length > 200) invalid({ q: 'نص البحث طويل.' });
      const term = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      const clause = search ? ' WHERE name LIKE ? ESCAPE \'\\\' OR email LIKE ? ESCAPE \'\\\' OR business LIKE ? ESCAPE \'\\\'' : '';
      const params = search ? [term, term, term] : [];
      const total = (await db.prepare('SELECT count(*) AS count FROM clients' + clause).get(...params)).count;
      return send(res, 200, { data: (await db.prepare(`SELECT * FROM clients${clause} ORDER BY created_at DESC,id LIMIT ? OFFSET ?`).all(...params, limit, offset)), meta: { total, limit, offset } });
    }
    if (path === `${API}/clients` && method === 'POST') {
      const input = clientInput(await bodyJson(req, bodyMax));
      if ((await db.prepare('SELECT id FROM clients WHERE email=? COLLATE NOCASE').get(input.email))) throw new ApiError(409, 'duplicate_email', 'يوجد عميل بهذا البريد الإلكتروني.');
      return send(res, 201, { data: await transaction(async () => await createClient(input)) });
    }
    match = path.match(/^\/api\/v1\/clients\/([0-9a-f-]+)$/i);
    if (match && ['GET', 'PATCH'].includes(method)) {
      let client = await getClient(match[1]); if (!client) missing();
      if (method === 'PATCH') {
        const input = clientInput(await bodyJson(req, bodyMax), true);
        if (input.email && (await db.prepare('SELECT id FROM clients WHERE email=? COLLATE NOCASE AND id<>?').get(input.email, client.id))) throw new ApiError(409, 'duplicate_email', 'يوجد عميل آخر بهذا البريد الإلكتروني.');
        client = await transaction(async () => {
          const merged = { ...await getClient(client.id), ...input, updated_at: now() };
          (await db.prepare('UPDATE clients SET name=?,email=?,phone=?,business=?,notes=?,external_id=?,updated_at=? WHERE id=?').run(merged.name, merged.email, merged.phone, merged.business, merged.notes, merged.external_id, merged.updated_at, merged.id));
          const row = await getClient(client.id); await event('client.updated', row); return row;
        });
      }
      return send(res, 200, { data: client });
    }
    if (path === `${API}/integrations/erp/status` && method === 'GET') return send(res, 200, { data: { mode: 'not_connected', pending_events: (await db.prepare("SELECT count(*) AS count FROM erp_events WHERE status='pending'").get()).count } });
    if (path === `${API}/integrations/erp/events` && method === 'GET') {
      const { limit, offset } = pagination(url.searchParams), status = url.searchParams.get('status') || 'pending';
      if (!['pending', 'acknowledged'].includes(status)) invalid({ status: 'حالة الحدث غير صالحة.' });
      const rows = (await db.prepare('SELECT * FROM erp_events WHERE status=? ORDER BY created_at,id LIMIT ? OFFSET ?').all(status, limit, offset)).map(row => ({ ...row, payload: JSON.parse(row.payload) }));
      return send(res, 200, { data: rows, meta: { total: (await db.prepare('SELECT count(*) AS count FROM erp_events WHERE status=?').get(status)).count, limit, offset } });
    }
    match = path.match(/^\/api\/v1\/integrations\/erp\/events\/([0-9a-f-]+)\/ack$/i);
    if (match && method === 'POST') {
      const body = await bodyJson(req, bodyMax); objectPayload(body, ['external_id']);
      const externalId = text(body.external_id, 'external_id', { max: 200 }) || '';
      const existing = await getEvent(match[1]); if (!existing) missing();
      if (existing.status === 'acknowledged') {
        if (externalId && externalId !== existing.external_id) throw new ApiError(409, 'acknowledgement_conflict', 'تم تأكيد الحدث بمعرّف خارجي مختلف.');
        return send(res, 200, { data: existing });
      }
      const entity = await transaction(async () => {
        (await db.prepare("UPDATE erp_events SET status='acknowledged',acknowledged_at=?,external_id=? WHERE id=?").run(now(), externalId, existing.id));
        return await getEvent(existing.id);
      });
      return send(res, 200, { data: entity });
    }
    throw new ApiError(404, 'not_found', 'المسار المطلوب غير موجود.');
  }

  const handler = async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      secureHost(req);
      const url = new URL(req.url, 'http://' + req.headers.host);
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (!['GET', 'HEAD'].includes(req.method)) throw new ApiError(405, 'method_not_allowed', 'طريقة الطلب غير مدعومة.');
      let path;
      try { path = decodeURIComponent(url.pathname); } catch { throw new ApiError(400, 'invalid_path', 'المسار غير صالح.'); }
      if (path === '/') path = '/index.html';
      if (path === '/admin' || path === '/admin/') path = '/admin.html';
      if (path.includes('\\') || path.includes('\0') || (!staticFiles.has(path) && !path.startsWith('/assets/'))) missing();
      const asset = resolve(publicDir, '.' + path);
      if (!asset.startsWith(publicDir + sep)) missing();
      if (path.startsWith('/assets/') && !asset.startsWith(resolve(publicDir, 'assets') + sep)) missing();
      const real = realpathSync(asset);
      if (!real.startsWith(publicDir + sep) || real.toLowerCase() !== asset.toLowerCase() || !statSync(real).isFile()) missing();
      const type = mimeTypes[extname(real).toLowerCase()]; if (!type) missing();
      const bytes = readFileSync(real);
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': bytes.length, 'Cache-Control': path.startsWith('/assets/') ? 'private, max-age=3600' : 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      if (error instanceof ApiError || error instanceof PaymentError) {
        if (error.status === 429) res.setHeader('Retry-After', String(Math.ceil(rateWindow / 1000)));
        if (error.status === 401) res.setHeader('WWW-Authenticate', 'Bearer');
        return send(res, error.status, { error: { code: error.code, message: error.message, ...(error.fields ? { fields: error.fields } : {}) } });
      }
      if(error.code==='23505')return send(res,409,{error:{code:'duplicate_record',message:'يوجد سجل بهذه البيانات بالفعل.'}});
      if(error.status===429)return send(res,429,{error:{code:'rate_limited',message:'طلبات كثيرة. حاول مرة أخرى لاحقًا.'}});
      if (['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) return send(res, 404, { error: { code: 'not_found', message: 'الملف المطلوب غير موجود.' } });
      // Do not include request bodies, SQLite errors, paths or authentication data in responses/logs.
      console.error('Request failed with an internal error.');
      send(res, 500, { error: { code: 'internal_error', message: 'تعذّر إكمال الطلب. حاول لاحقًا.' } });
    }
  };
  let pending=Promise.resolve();
  const handle = options.serverless ? handler : (req,res)=>{const turn=pending.then(()=>handler(req,res));pending=turn.catch(()=>{});return turn;};
  const server=http.createServer(handle);
  server.requestTimeout = 20000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  server.maxHeadersCount = 50;
  return { server, handler:handle, db, dataDir, async close() { if (closed) return; closed = true; if (server.listening) await new Promise((resolveClose, reject) => { server.close(error => error ? reject(error) : resolveClose()); server.closeIdleConnections(); }); await db.close(); } };
}
