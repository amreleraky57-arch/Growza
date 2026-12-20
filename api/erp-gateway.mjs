import {ApiError,leadInput,bodyJson} from '../server/app.mjs';
import {createMatjariBridge,publicCatalog} from '../server/matjari.mjs';

// ERP mode acknowledges only a durable ERP receipt. It never uses /tmp or
// process memory as customer storage and never exposes the integration key.
export function createErpGateway(env,{bridge:provided}={}){
 const bridge=provided||createMatjariBridge(env),hosts=(env.GROWZA_ALLOWED_HOSTS||'').split(',').map(v=>v.trim().toLowerCase()).filter(Boolean);
 const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 return async(req,res)=>{
  const host=String(req.headers.host||'').toLowerCase();if(!hosts.includes(host)){send(res,403,{error:{code:'host_rejected',message:'نطاق غير مسموح.'}});return true;}
  const path=new URL(req.url,'https://'+host).pathname;
  if(!['/api/v1/leads','/api/v1/health','/api/v1/site/catalog','/api/v1/site/view'].includes(path))return false;
  if(!bridge.enabled){send(res,503,{error:{code:'erp_unconfigured',message:'ربط استقبال الطلبات بمتجري غير مكتمل.'}});return true;}
  try{
   if(req.method==='GET'&&path==='/api/v1/health'){await bridge.catalog();send(res,200,{data:{status:'ok',storage:'matjari',api_version:'v1'}});return true;}
   if(req.method==='GET'&&path==='/api/v1/site/catalog'){send(res,200,{data:publicCatalog(await bridge.catalog())});return true;}
   if(req.method!=='POST'||!['/api/v1/leads','/api/v1/site/view'].includes(path))throw new ApiError(405,'method_not_allowed','طريقة الطلب غير مدعومة.');
   if(req.headers.origin&&req.headers.origin!=='https://'+host)throw new ApiError(403,'origin_rejected','مصدر الطلب غير مسموح.');
   if(path==='/api/v1/site/view'){const body=await bodyJson(req,16384);if(body?.consent!==true)throw new ApiError(422,'consent_required','الموافقة مطلوبة.');send(res,200,{data:await bridge.visit(body)});return true;}
   const input=leadInput(await bodyJson(req,16384));
   const result=await bridge.lead({...input,id:input.request_id,consent_at:new Date().toISOString()});
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(result?.id||'')||typeof result.replayed!=='boolean')throw Error('Missing durable ERP receipt');
   send(res,result.replayed?200:201,{data:{id:result.id,reference:'MTJ-'+result.id,status:'new',storage:'matjari'}});return true;
  }catch(error){
   if(error instanceof ApiError)send(res,error.status,{error:{code:error.code,message:error.message,...(error.fields?{fields:error.fields}:{})}});
   else if(req.method==='GET')send(res,503,{error:{code:'erp_unavailable',reason:error.reason|| (error.name==='TimeoutError'?'timeout':'network'),message:'تعذر تحديث بيانات الموقع من متجري.'}});
   else send(res,503,{error:{code:'erp_unavailable',message:'لم يصل تأكيد الحفظ من متجري. أعد المحاولة بنفس البيانات.'}});
   return true;
  }
 };
}
