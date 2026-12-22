import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createMatjariBridge} from '../server/matjari.mjs';

const template=readFileSync(join(process.cwd(),'dist/index.html'),'utf8');
const site='https://www.growza.digital/';
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function renderHome(seo={}){
 const title=seo.title||template.match(/<title>(.*?)<\/title>/)[1];
 const description=seo.description||template.match(/name="description" content="([^"]+)"/)[1];
 const image=/^https:\/\//i.test(seo.image||'')?seo.image:site+'assets/growza-mark.webp';
 const socialTitle=seo.socialTitle||title,socialDescription=seo.socialDescription||description;
 const tags=[
  '<title>'+escape(title)+'</title>',
  '<link rel="canonical" href="'+site+'">',
  ...Object.entries({description,robots:'index,follow','og:url':site,'og:type':'website','og:site_name':'GROWZA','og:locale':'ar_SA',
    'og:title':socialTitle,'og:description':socialDescription,'og:image':image,
    'twitter:card':'summary_large_image','twitter:title':socialTitle,'twitter:description':socialDescription,'twitter:image':image})
    .map(([key,value])=>'<meta '+(key.startsWith('og:')?'property':'name')+'="'+key+'" content="'+escape(value)+'">'),
  '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'Organization',name:'GROWZA',url:site,logo:site+'assets/growza-mark.webp',description}).replaceAll('<','\\u003c')+'</script>'
 ];
 return template.replaceAll('<a href="#about">من نحن</a>',match=>match+(seo.blogEnabled?'<a href="/blog">المدونة</a>':'')).replace(/<meta (?:name="(?:description|robots)"|property="og:[^"]+") content="[^"]*">/g,'')
   .replace(/<title>.*?<\/title>/,()=>tags.join('\n'));
}
let cache,expires=0;
export default async function home(req,res){
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
 if(Date.now()>=expires){
  try{
   const bridge=createMatjariBridge(process.env,{fetcher:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(2200)})});
   const result=await bridge.catalog();
   cache=result.seo||{};expires=Date.now()+15000;
  }catch{cache=undefined;expires=Date.now()+3000}
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=0, must-revalidate','X-Growza-SEO':cache?'managed':'default'});
 res.end(req.method==='HEAD'?undefined:renderHome(cache));
}