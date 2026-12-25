// Only public service details cross the storefront boundary.
export function publicCatalog(catalog){
 const {plans,...rest}=catalog;
 return {...rest,plans:plans.map(({id,category,slot,name,description,features})=>({id,category,slot,name,description,features}))};
}
export function createMatjariBridge(env=process.env,{fetcher=fetch}={}){
 const enabled=env.MATJARI_ENABLED==='true';let origin;
 const key=env.GROWZA_MANAGED_KEY||env.MATJARI_INTEGRATION_KEY;
 if(enabled){origin=new URL(env.MATJARI_URL);if(origin.username||origin.password||origin.search||origin.hash||origin.pathname!=='/'||!(origin.protocol==='https:'||(env.NODE_ENV!=='production'&&origin.protocol==='http:'&&['localhost','127.0.0.1'].includes(origin.hostname))))throw Error('Configure a trusted HTTPS Matjari server origin.');if(!/^mtj_[A-Za-z0-9_-]{43}$/.test(key||''))throw Error('Configure the private Matjari integration key.');}
 async function call(path,body,event){if(!enabled)throw Error('Matjari is not configured.');const response=await fetcher(origin.origin+'/api/v1/integrations/'+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(7000),headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{}),...(event?{'Idempotency-Key':event}:{})},body:body?JSON.stringify(body):undefined});if(!response.ok){
    const reason=({401:'connection',403:'access',404:'route',429:'busy',500:'remote',503:'service'})[response.status]||'response';
    throw Object.assign(Error('Matjari request was not accepted.'),{reason});
  }return (await response.json()).data;}
 return {enabled,catalog:()=>call('site-catalog'),seo:()=>call('site-seo'),bundle:()=>call('site-bundle'),trackEvent:body=>call('site-events',body,body?.event_id),blog:slug=>call('site-blog?slug='+encodeURIComponent(slug||'')),visit:body=>call('site-views',body),lead:row=>call('leads',{name:row.name,business_name:row.business,email:row.email,phone:row.phone,requested_service:row.service,message:row.message,source:'website',consent:Boolean(row.consent_at)},row.id)};
}
