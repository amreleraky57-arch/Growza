import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {makeHandler} from '../api/index.js';

const input=()=>({name:'ERP Gateway Test',email:'gateway@example.test',message:'Isolated website request',service:'تصميم وتطوير المواقع',consent:true,request_id:randomUUID()});
async function fixture(t,bridge){
 const env={GROWZA_LEAD_STORAGE:'matjari'};
 const handler=makeHandler(env,{erpBridge:bridge});
 const server=http.createServer(async(req,res)=>{
  if(req.headers['x-test-parsed']){let data='';for await(const chunk of req)data+=chunk;req.body=JSON.parse(data);}
  await handler(req,res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const host='127.0.0.1:'+server.address().port;env.GROWZA_ALLOWED_HOSTS=host;
 t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));});
 const request=async(path,{body,method=body?'POST':'GET',headers={}}={})=>{
  const res=await fetch('http://'+host+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined});
  return {status:res.status,data:await res.json()};
 };
 return {request,env,host};
}

test('ERP storage accepts the Vercel rewrite without a website database and replays the same receipt',async t=>{
 const rows=[],id=randomUUID();
 const f=await fixture(t,{enabled:true,async lead(row){rows.push(row);return {id,replayed:rows.length>1};}});
 const body=input();let r=await f.request('/api/index?route=leads',{body,headers:{'x-test-parsed':'yes'}});
 assert.equal(r.status,201,JSON.stringify(r.data));assert.equal(r.data.data.id,id);assert.equal(r.data.data.storage,'matjari');
 assert.equal(r.data.data.email,undefined);assert.equal(r.data.data.reference,'MTJ-'+id);
 r=await f.request('/api/v1/leads',{body});assert.equal(r.status,200);assert.equal(r.data.data.id,id);
 assert.equal(rows[0].id,body.request_id);assert.equal(rows[0].id,rows[1].id);assert.ok(rows[0].consent_at);
});

test('ERP storage validates consent, tenant fields, honeypot, origin and methods before forwarding',async t=>{
 let calls=0;const f=await fixture(t,{enabled:true,async lead(){calls++;return {id:randomUUID(),replayed:false};}});
 for(const extra of [{consent:false},{workspace_id:randomUUID()},{website:'spam.invalid'},{email:'invalid'}]){
  assert.equal((await f.request('/api/v1/leads',{body:{...input(),...extra}})).status,422);
 }
 assert.equal((await f.request('/api/v1/leads',{body:input(),headers:{Origin:'https://foreign.invalid'}})).status,403);
 assert.equal((await f.request('/api/v1/health',{body:input()})).status,405);
 assert.equal((await f.request('/api/v1/site/catalog',{body:input()})).status,405);
 assert.equal((await f.request('/api/v1/leads')).status,405);
 assert.equal(calls,0);
 assert.equal((await f.request('/api/v1/leads',{body:{...input(),message:'x'.repeat(20000)}})).status,413);
 f.env.GROWZA_ALLOWED_HOSTS='unused.invalid';
 // The gateway retains the immutable host allowlist captured at initialization.
 const g=await fixture(t,{enabled:true});g.env.GROWZA_ALLOWED_HOSTS='foreign.invalid';
 assert.equal((await g.request('/api/v1/leads',{body:input()})).status,403);
});

test('ERP outages and invalid receipts never report a saved lead or reveal server errors',async t=>{
 for(const lead of [async()=>{throw Error('PRIVATE_TEST_SECRET');},async()=>({id:randomUUID()}),async()=>({id:'a'.repeat(36),replayed:false})]){
  const f=await fixture(t,{enabled:true,lead});const r=await f.request('/api/v1/leads',{body:input()});
  assert.equal(r.status,503);assert.equal(r.data.data,undefined);assert.equal(r.data.error.code,'erp_unavailable');assert.ok(!JSON.stringify(r).includes('PRIVATE_TEST_SECRET'));
 }
 const disabled=await fixture(t,{enabled:false});assert.equal((await disabled.request('/api/v1/leads',{body:input()})).data.error.code,'erp_unconfigured');
});

test('ERP health checks the upstream connection and public catalog and visits remain scoped',async t=>{
 let reads=0,visits=0;const f=await fixture(t,{enabled:true,async catalog(){reads++;return {plans:[],version:2};},async visit(body){visits++;assert.equal(body.consent,true);return {accepted:true};}});
 assert.equal((await f.request('/api/v1/health')).data.data.storage,'matjari');
 assert.equal((await f.request('/api/v1/site/catalog')).data.data.version,2);assert.equal(reads,2);
 assert.equal((await f.request('/api/v1/site/view',{body:{consent:false}})).status,422);assert.equal(visits,0);
 assert.equal((await f.request('/api/v1/site/view',{body:{consent:true,event_id:randomUUID(),path:'/'}})).status,200);assert.equal(visits,1);
});
