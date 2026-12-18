import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {createPayments} from '../server/payments.mjs';
import {createMoyasar,gatewayConfig,checkoutURL} from '../server/moyasar.mjs';

test('defaults off and accepts only test credentials for Moyasar',()=>{
  assert.equal(gatewayConfig({}).enabled,false);
  assert.throws(()=>gatewayConfig({MOYASAR_ENABLED:'true',MOYASAR_SECRET_KEY:'invalid'}));
  assert.throws(()=>checkoutURL('https://example.org/invoices/'+randomUUID(),randomUUID()));
});
test('invoice creation, retries and verification against stored order',async t=>{
  const db=new DatabaseSync(':memory:'); t.after(()=>db.close());
  db.exec('CREATE TABLE leads(id TEXT PRIMARY KEY,name TEXT,email TEXT)');
  const lead_id=randomUUID(),id=randomUUID();
  db.prepare('INSERT INTO leads VALUES (?,?,?)').run(lead_id,'Test','test@example.org');
  let invoice,posts=0,events=0;
  const config=gatewayConfig({MOYASAR_ENABLED:'true',MOYASAR_SECRET_KEY:'sk_test_'+randomUUID()});
  const provider=createMoyasar(config,async(url,options)=>{
    if(options.method==='POST'){
      posts++;
      invoice={...JSON.parse(options.body),id,status:'initiated',url:'https://checkout.moyasar.com/invoices/'+id};
    }else assert.equal(url,'https://api.moyasar.com/v1/invoices/'+id);
    return Response.json(invoice);
  });
  const payments=createPayments({db,config,provider,transaction:fn=>fn(),event:()=>events++});
  const input={lead_id,request_id:randomUUID(),title:'Test',mobile:'0500000000',amount_minor:19999,price_confirmed:true};
  const row=await payments.create(input);
  assert.equal(row.status,'pending');
  assert.equal(invoice.amount,19999);
  assert.equal((await payments.create(input)).id,row.id);
  assert.equal(posts,1);
  await assert.rejects(payments.create({...input,amount_minor:20000}));
  invoice.status='paid';invoice.amount++;
  await assert.rejects(payments.check(row.id));invoice.amount--;
  const original=invoice.description;invoice.description='wrong';
  await assert.rejects(payments.check(row.id));invoice.description=original;
  assert.equal(events,0);
  assert.equal((await payments.check(row.id)).status,'paid');
  await payments.check(row.id);assert.equal(events,1);
});