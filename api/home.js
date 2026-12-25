import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createMatjariBridge} from '../server/matjari.mjs';

const template=readFileSync(join(process.cwd(),'dist/index.html'),'utf8');
const site='https://www.growza.digital/';
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const allowedMeta=new Set(['google-site-verification','msvalidate.01','yandex-verification','p:domain_verify','pinterest-site-verification']);

export function renderHome(seo={},bundle=null){
 const seoCfg=bundle?.seo?.config;
 const homeMeta=seoCfg?.metadata?.find?.(m=>m.path==='/');
 const title=homeMeta?.title||seo.title||template.match(/<title>(.*?)<\/title>/)[1];
 const description=homeMeta?.description||seo.description||template.match(/name="description" content="([^"]+)"/)[1];
 const image=/^https:\/\//i.test(homeMeta?.og_image||seo.image||'')?(homeMeta?.og_image||seo.image):site+'assets/growza-mark.webp';
 const socialTitle=homeMeta?.og_title||seo.socialTitle||title;
 const socialDescription=homeMeta?.og_description||seo.socialDescription||description;
 const canonical=homeMeta?.canonical_url||site;
 const robots=homeMeta?.robots||'index,follow';
 const verificationTags=(seoCfg?.verification_meta||[])
   .filter(m=>allowedMeta.has(String(m.name||'').toLowerCase())&&m.content)
   .map(m=>`<meta name="${escape(m.name)}" content="${escape(m.content)}">`);
 const hreflangs=(homeMeta?.alternate_urls||[])
   .filter(a=>a.locale&&a.url)
   .map(a=>`<link rel="alternate" hreflang="${escape(a.locale)}" href="${escape(a.url)}">`);
 const jsonLdEntities=(homeMeta?.json_ld?.length?homeMeta.json_ld:seoCfg?.schema?.length?seoCfg.schema:[{'@context':'https://schema.org','@type':'Organization',name:'GROWZA',url:site,logo:site+'assets/growza-mark.webp',description}]);

 const tags=[
  '<title>'+escape(title)+'</title>',
  '<link rel="canonical" href="'+escape(canonical)+'">',
  ...hreflangs,
  ...verificationTags,
  ...Object.entries({description,robots,'og:url':canonical,'og:type':'website','og:site_name':seoCfg?.site_name||'GROWZA','og:locale':homeMeta?.locale||'ar_SA',
    'og:title':socialTitle,'og:description':socialDescription,'og:image':image,
    'twitter:card':'summary_large_image','twitter:title':socialTitle,'twitter:description':socialDescription,'twitter:image':image})
    .map(([key,value])=>'<meta '+(key.startsWith('og:')?'property':'name')+'="'+key+'" content="'+escape(value)+'">'),
  ...jsonLdEntities.map(entity=>'<script type="application/ld+json">'+JSON.stringify(entity).replaceAll('<','\\u003c')+'</script>')
 ];
 return template.replaceAll('<a href="#about">من نحن</a>',match=>match+(seo.blogEnabled?'<a href="/blog">المدونة</a>':'')).replace(/<meta (?:name="(?:description|robots)"|property="og:[^"]+") content="[^"]*">/g,'')
   .replace(/<title>.*?<\/title>/,()=>tags.join('\n'));
}

let cache,bundleCache,lastGoodCache,lastGoodBundle,expires=0;
export default async function home(req,res){
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
 if(Date.now()>=expires){
  try{
   const bridge=createMatjariBridge(process.env,{fetcher:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(2200)})});
   const [catalogRes,bundleRes]=await Promise.all([bridge.catalog(),bridge.bundle().catch(()=>null)]);
   cache=catalogRes.seo||{};
   bundleCache=bundleRes||null;
   lastGoodCache=cache;
   if(bundleCache)lastGoodBundle=bundleCache;
   expires=Date.now()+15000;
  }catch{
   // Last-known-good fallback keeps GROWZA online if MATJARI is temporarily unreachable.
   cache=lastGoodCache;
   bundleCache=lastGoodBundle;
   expires=Date.now()+3000;
  }
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=0, must-revalidate','X-Growza-SEO':cache?'managed':'default'});
 res.end(req.method==='HEAD'?undefined:renderHome(cache,bundleCache));
}
