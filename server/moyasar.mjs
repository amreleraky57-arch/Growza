import {paylinkConfig,paymentError} from './paylink.mjs';

export function gatewayConfig(env=process.env){
  const base=paylinkConfig(env);
  if(env.MOYASAR_ENABLED!=='true') return base;
  if(base.enabled) throw Error('Select one payment gateway.');
  const key=env.MOYASAR_SECRET_KEY||'';
  if(!/^sk_test_[A-Za-z0-9_-]+$/.test(key)) throw Error('A private Moyasar test key is required.');
  return {gateway:'moyasar',enabled:true,configured:true,mode:'sandbox',origin:base.origin,key};
}

const invalid=()=>paymentError(502,'gateway_invalid_response','تعذر تأكيد فاتورة ميسر. راجع لوحة ميسر قبل إعادة المحاولة.');
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
export function checkoutURL(value,id){
  let url;
  try{url=new URL(value)}catch{invalid()}
  if(!validId(id)||url.origin!=='https://checkout.moyasar.com'||url.username||url.password||url.pathname!=='/invoices/'+id)invalid();
  return url.href;
}

export function createMoyasar(config,fetcher=fetch){
  async function request(path,body){
    let invoice;
    try{
      const response=await fetcher('https://api.moyasar.com/v1/invoices'+path,{
        method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(12000),
        headers:{Authorization:'Basic '+Buffer.from(config.key+':').toString('base64'),'Content-Type':'application/json'},
        body:body?JSON.stringify(body):undefined
      });
      if(response.ok)invoice=await response.json();
    }catch{invalid()}
    if(!validId(invoice?.id)||!Number.isSafeInteger(invoice.amount)||invoice.currency!=='SAR')invalid();
    return invoice;
  }
  return {
    async add(order){
      const body={amount:Math.round(order.amount*100),currency:'SAR',description:order.products[0].title+' | '+order.orderNumber,
        success_url:order.callBackUrl,back_url:order.cancelUrl};
      const invoice=await request('',body);
      if(invoice.amount!==body.amount||invoice.description!==body.description||invoice.status!=='initiated')invalid();
      return {success:true,transactionNo:invoice.id,url:checkoutURL(invoice.url,invoice.id)};
    },
    async get(id){
      if(!validId(id))invalid();
      const invoice=await request('/'+id);
      if(invoice.id!==id||typeof invoice.description!=='string')invalid();
      const status=new Map([['paid','PAID'],['initiated','PENDING'],['on_hold','PENDING'],['failed','CANCELED'],
        ['expired','CANCELED'],['refunded','CANCELED'],['voided','CANCELED'],['canceled','CANCELED']]).get(invoice.status);
      if(!status)invalid();
      return {success:true,transactionNo:id,amount:invoice.amount/100,orderStatus:status,
        gatewayOrderRequest:{currency:invoice.currency,orderNumber:invoice.description.split(' | ').at(-1)}};
    }
  };
}
