import {createMoyasar,checkoutURL} from './moyasar.mjs';
import {randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {createPaylink,minorUnits,paymentURL,paymentError} from './paylink.mjs';

export const paymentSchema=`CREATE TABLE IF NOT EXISTS payments(
 id TEXT PRIMARY KEY,lead_id TEXT NOT NULL REFERENCES leads(id),request_id TEXT NOT NULL UNIQUE,request_hash TEXT NOT NULL,
 reference TEXT NOT NULL UNIQUE,title TEXT NOT NULL,amount_minor BIGINT NOT NULL CHECK(amount_minor>=500),currency TEXT NOT NULL DEFAULT 'SAR',
 status TEXT NOT NULL CHECK(status IN ('creating','pending','paid','canceled','reconcile_required')),transaction_no TEXT UNIQUE,
 payment_url TEXT NOT NULL DEFAULT '',gateway_status TEXT NOT NULL DEFAULT '',review_required INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL,updated_at TEXT NOT NULL,verified_at TEXT);
 CREATE INDEX IF NOT EXISTS payments_lead_idx ON payments(lead_id,created_at);`;
const digest=value=>createHash('sha256').update(value).digest();
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const bad=()=>paymentError(422,'validation_error','راجع عنوان الخدمة والمبلغ المعتمد ورقم الجوال.');
const stamp=()=>new Date().toISOString();
export function createPayments({db,transaction,config,provider=config.gateway==='moyasar'?createMoyasar(config):createPaylink(config),event}){
 let initialized=false;
 async function schema(){if(initialized)return;try{if(db.dialect!=='postgres')await db.exec(paymentSchema);else await db.prepare('SELECT id FROM payments LIMIT 1').get();initialized=true;}catch{paymentError(503,'payment_schema_required','يلزم تطبيق تحديث جداول الدفع قبل تفعيله.');}}
 function ready(){if(!config.enabled)paymentError(503,'payments_disabled','الدفع غير مفعّل حاليًا.');}
 const present=r=>({id:r.id,lead_id:r.lead_id,reference:r.reference,title:r.title,amount_minor:Number(r.amount_minor),currency:r.currency,status:r.status,payment_url:r.payment_url,transaction_no:r.transaction_no,review_required:Boolean(r.review_required),verified_at:r.verified_at,created_at:r.created_at});
 async function get(id){const r=await db.prepare('SELECT * FROM payments WHERE id=?').get(id);if(!r)paymentError(404,'not_found','طلب الدفع غير موجود.');return r;}
 function verifyDetails(remote,row){
  const request=remote?.gatewayOrderRequest;
  if(remote?.success!==true||String(remote.transactionNo)!==String(row.transaction_no)||request?.orderNumber!==row.reference||request.currency!=='SAR'||minorUnits(remote.amount)!==Number(row.amount_minor))paymentError(409,'payment_mismatch','تفاصيل بوابة الدفع لا تطابق طلب الدفع. يلزم مراجعة إدارية.');
  const status=String(remote.orderStatus).toUpperCase();if(!['PAID','PENDING','CANCELED'].includes(status))paymentError(502,'gateway_invalid_response','حالة الدفع غير معروفة.');return status;
 }
 async function reconcile(row,number){
  ready();const remote=await provider.get(number||row.transaction_no);
  const gateway=verifyDetails(remote,{...row,transaction_no:number||row.transaction_no});
  return transaction(async()=>{
   row=await get(row.id);const state=gateway.toLowerCase();const next=row.status==='paid'?'paid':state;
   const review=row.status==='paid'&&state!=='paid'?1:row.review_required;
   await db.prepare('UPDATE payments SET status=?,transaction_no=?,gateway_status=?,review_required=?,verified_at=?,updated_at=? WHERE id=?').run(next,String(remote.transactionNo),gateway,review,stamp(),stamp(),row.id);
   const updated=await get(row.id);
   if(next==='paid'&&row.status!=='paid')await event('payment.paid',{id:row.id,reference:row.reference,amount_minor:Number(row.amount_minor),currency:'SAR'});
   return updated;
  });
 }
 return {
  async config(){let schemaReady=true;try{await schema();}catch{schemaReady=false;}return {enabled:config.enabled,configured:config.configured,schema_ready:schemaReady,environment:config.mode,gateway:config.gateway||'paylink',webhook_url:config.gateway==='moyasar'?null:config.origin+'/api/v1/paylink/webhook'};},
  async create(body){
   ready();await schema();
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['lead_id','request_id','title','amount_minor','mobile','price_confirmed'].includes(k))||!uuid(body.lead_id)||!uuid(body.request_id)||typeof body.title!=='string'||body.title.trim().length<2||body.title.length>150||/[\x00-\x1f]/.test(body.title)||!Number.isSafeInteger(body.amount_minor)||body.amount_minor<500||body.amount_minor>100000000||body.price_confirmed!==true||typeof body.mobile!=='string'||!/^\+?[0-9]{9,15}$/.test(body.mobile))bad();
   const input={lead_id:body.lead_id,title:body.title.trim(),amount_minor:body.amount_minor,mobile:body.mobile};const fingerprint=digest(JSON.stringify(input)).toString('hex');
   const setup=await transaction(async()=>{
    const existing=await db.prepare('SELECT * FROM payments WHERE request_id=?').get(body.request_id);
    if(existing){if(existing.request_hash!==fingerprint)paymentError(409,'idempotency_conflict','المعرّف مستخدم لطلب مختلف.');return {row:existing,existing:true};}
    const lead=await db.prepare('SELECT id,name,email FROM leads WHERE id=?').get(body.lead_id);if(!lead)paymentError(404,'not_found','طلب العميل غير موجود.');
    const id=randomUUID(),time=stamp(),reference='GZP-'+id;
    await db.prepare("INSERT INTO payments(id,lead_id,request_id,request_hash,reference,title,amount_minor,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'creating',?,?)").run(id,body.lead_id,body.request_id,fingerprint,reference,input.title,input.amount_minor,time,time);
    return {row:await get(id),lead,existing:false};
   });
   if(setup.existing){if(!setup.row.transaction_no)paymentError(409,'reconciliation_required','طلب سابق قيد الإنشاء أو يحتاج مطابقة مع بوابة الدفع. لا تنشئ بديلًا قبل المراجعة.');return present(setup.row);}
   const row=setup.row;
   try{
    const callback=config.origin+'/payment-result.html?payment='+row.id;
    const remote=await provider.add({orderNumber:row.reference,amount:Number(row.amount_minor)/100,currency:'SAR',clientName:setup.lead.name,clientEmail:setup.lead.email,clientMobile:input.mobile,callBackUrl:callback,cancelUrl:callback,products:[{title:row.title,price:Number(row.amount_minor)/100,qty:1}],displayPending:true});
    if(remote?.success!==true||!/^[a-zA-Z0-9_-]{1,100}$/.test(String(remote.transactionNo)))paymentError(502,'gateway_invalid_response','تعذر تأكيد إنشاء الفاتورة. راجع بوابة الدفع قبل المحاولة مجددًا.');
    const url=config.gateway==='moyasar'?checkoutURL(remote.url,remote.transactionNo):paymentURL(remote.url);
    await transaction(async()=>{await db.prepare("UPDATE payments SET transaction_no=?,payment_url=?,status='pending',updated_at=? WHERE id=?").run(String(remote.transactionNo),url,stamp(),row.id);});
    // Creation success is never payment success. Webhook/status must verify separately.
    return present(await get(row.id));
   }catch(e){await db.prepare("UPDATE payments SET status='reconcile_required',updated_at=? WHERE id=? AND status='creating'").run(stamp(),row.id);throw e;}
  },
  async list(lead){await schema();if(!uuid(lead))bad();return (await db.prepare('SELECT * FROM payments WHERE lead_id=? ORDER BY created_at DESC,id LIMIT 100').all(lead)).map(present);},
  async check(id,number){ready();await schema();if(!uuid(id))bad();const row=await get(id);if(!row.transaction_no&&!number)paymentError(409,'reconciliation_required','أدخل رقم المعاملة من بوابة الدفع لمراجعة الطلب.');return present(await reconcile(row,number));},
  async publicStatus(id){ready();await schema();if(!uuid(id))bad();let row=await get(id);if(row.transaction_no&&(!row.verified_at||Date.now()-Date.parse(row.verified_at)>10000))row=await reconcile(row);
   return {status:row.status,amount_minor:Number(row.amount_minor),currency:'SAR',review_required:Boolean(row.review_required)};},
  async webhook(headers,body){
   ready();const supplied=headers['x-growza-webhook-secret'];
   if(typeof supplied!=='string'||supplied.length>512||!config.webhook||!timingSafeEqual(digest(supplied),digest(config.webhook)))paymentError(401,'unauthorized','إشعار غير مصرح.');
   if(!body||body.apiVersion!=='v2'||String(body.merchantAccountNo)!==config.account||typeof body.transactionNo!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(body.transactionNo))paymentError(422,'invalid_webhook','راجع إصدار الإشعار وحساب التاجر.');
   await schema();const row=await db.prepare('SELECT * FROM payments WHERE transaction_no=?').get(body.transactionNo);
   if(!row)paymentError(409,'unknown_payment','معاملة غير مطابقة لطلب مسجل.');
   await reconcile(row);return {acknowledged:true};
  }
 };
}
