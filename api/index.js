import {createErpGateway} from './erp-gateway.mjs';
import {createApp} from '../server/app.mjs';
import {openPostgres} from '../server/postgres.mjs';

let application;
export function makeHandler(env=process.env,{database,erpBridge}={}){
 let app,erpGateway;
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const url=new URL(req.url,'https://'+req.headers.host);
  if(url.pathname==='/api/index'||url.pathname==='/api'){
   const paths=url.searchParams.getAll('route');
   if(paths.length!==1||!/^[-a-zA-Z0-9/]+$/.test(paths[0])){res.writeHead(404);res.end();return;}
   url.pathname='/api/v1/'+paths[0];url.searchParams.delete('route');req.url=url.pathname+url.search;
  }
  if(env.GROWZA_LEAD_STORAGE==='matjari'){try{erpGateway ||= createErpGateway(env,{bridge:erpBridge});if(await erpGateway(req,res))return;}catch{res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{code:'erp_unconfigured',message:'ربط متجري يحتاج مراجعة إعدادات الخادم.'}}));return;}}
  const configured=Boolean(env.DATABASE_URL&&env.GROWZA_ADMIN_TOKEN&&env.GROWZA_ALLOWED_HOSTS);
  if(!configured&&!database){res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Retry-After':'60'});res.end(JSON.stringify({error:{code:'service_unconfigured',message:'استقبال الطلبات غير متاح مؤقتًا. تواصل معنا عبر واتساب.'}}));return;}
  try{
   if(!app){
    const db=database||openPostgres({connectionString:env.DATABASE_URL,ca:env.GROWZA_DATABASE_CA});
    const hosts=(env.GROWZA_ALLOWED_HOSTS||'').split(',').map(h=>h.trim().toLowerCase()).filter(Boolean);
    app=createApp({db,env,serverless:true,adminToken:env.GROWZA_ADMIN_TOKEN,allowedHosts:hosts,
     clientIp:r=>String(r.headers['x-vercel-forwarded-for']||r.socket?.remoteAddress||'unknown').split(',')[0].trim(),
     rateCheck:(...args)=>db.rateCheck(...args)});
   }
   await app.handler(req,res);
  }catch{
   console.error('GROWZA API unavailable; review secure provider configuration.');
   if(!res.headersSent){res.writeHead(503,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:{code:'service_unavailable',message:'تعذّر الاتصال بالخدمة. حاول لاحقًا أو تواصل عبر واتساب.'}}));}
  }
 };
}
export default function handler(req,res){application ||= makeHandler();return application(req,res);}
