export class PaymentError extends Error{
 constructor(status,code,message){super(message);Object.assign(this,{status,code});}
}
export const paymentError=(status,code,message)=>{throw new PaymentError(status,code,message);};
export function paylinkConfig(env=process.env){
 const enabled=env.PAYLINK_ENABLED==='true';
 const mode=env.PAYLINK_ENV||'sandbox';
 if(!['sandbox','production'].includes(mode))throw Error('Invalid Paylink environment.');
 const origin=new URL(env.GROWZA_PUBLIC_URL||'https://www.growza.digital');
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('Payment public URL must be an HTTPS origin.');
 const id=env.PAYLINK_API_ID||'',secret=env.PAYLINK_API_SECRET||'',webhook=env.PAYLINK_WEBHOOK_SECRET||'',account=env.PAYLINK_MERCHANT_ACCOUNT||'';
 const configured=Boolean(id&&secret&&webhook.length>=32&&account);
 if(enabled&&!configured)throw Error('Complete private Paylink settings before enabling payments.');
 return {enabled,mode,configured,id,secret,webhook,account,origin:origin.origin,base:mode==='production'?'https://restapi.paylink.sa':'https://restpilot.paylink.sa'};
}
export function paymentURL(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||!(u.hostname==='paylink.sa'||u.hostname.endsWith('.paylink.sa')))throw Error();return u.href;}
 catch{paymentError(502,'gateway_invalid_response','رابط بوابة الدفع غير صالح. راجع الطلب من لوحة Paylink.');}
}
export function minorUnits(value){
 const text=String(value);if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(text))return null;
 const [major,fraction='']=text.split('.');const n=BigInt(major)*100n+BigInt(fraction.padEnd(2,'0'));return n<=BigInt(Number.MAX_SAFE_INTEGER)?Number(n):null;
}
export function createPaylink(config,{fetcher=fetch}={}){
 let token,expires=0,authenticating;
 async function json(path,{body,auth}={}){
  try{
   const r=await fetcher(config.base+path,{method:body?'POST':'GET',headers:{Accept:'application/json','Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(8000)});
   const text=await r.text();if(!r.ok||text.length>256000)throw Error('Gateway rejected request');return JSON.parse(text);
  }catch{paymentError(502,'gateway_unavailable','تعذر الاتصال ببوابة الدفع. لا تُنشئ طلبًا بديلًا قبل مراجعة حالة الطلب الحالي.');}
 }
 async function access(){
  if(token&&Date.now()<expires)return token;
  if(!authenticating)authenticating=(async()=>{const r=await json('/api/auth',{body:{apiId:config.id,secretKey:config.secret,persistToken:false}});if(typeof r.id_token!=='string'||!r.id_token||r.id_token.length>16000||/[\r\n]/.test(r.id_token))paymentError(502,'gateway_invalid_response','تعذر تأكيد مصادقة Paylink.');token=r.id_token;expires=Date.now()+25*60000;return token;})().finally(()=>{authenticating=null;});
  return authenticating;
 }
 return {
  async add(payload){return json('/api/addInvoice',{body:payload,auth:await access()});},
  async get(transaction){if(!/^[a-zA-Z0-9_-]{1,100}$/.test(String(transaction)))paymentError(422,'invalid_transaction','رقم معاملة غير صالح.');return json('/api/getInvoice/'+encodeURIComponent(transaction),{auth:await access()});}
 };
}
