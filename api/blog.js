import {createMatjariBridge} from '../server/matjari.mjs';
const base='https://www.growza.digital';
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const path=p=>'/blog/'+encodeURIComponent(p.slug);
const date=p=>new Date(p.published_at).toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'});
const cover=d=>d.cover&&/^https:\/\//i.test(d.cover)?'<img referrerpolicy="no-referrer" src="'+esc(d.cover)+'" alt="'+esc(d.alt||d.title)+'">':'';
function content(value){
 return value.split(/\n\s*\n/).map(block=>{
  const lines=block.trim().split('\n');let list=false,out='';
  for(const line of lines){
   if(line.startsWith('- ')){if(!list)out+='<ul>';list=true;out+='<li>'+esc(line.slice(2))+'</li>';continue}
   if(list){out+='</ul>';list=false}
   out+=line.startsWith('## ')?'<h2>'+esc(line.slice(3))+'</h2>':'<p>'+esc(line)+'</p>';
  }
  return out+(list?'</ul>':'');
 }).join('');
}
export function renderBlog(data,slug){
 const posts=data.posts||[],post=slug?posts.find(p=>p.slug===slug):null;
 if(!data.enabled||(slug&&!post))return null;
 const d=post?.details||{},title=d.seoTitle||(post?d.title+' | GROWZA':'مدونة جروزا | GROWZA');
 const description=d.description||d.summary||(post?post.body.slice(0,155):'مقالات جروزا في التسويق الرقمي والتجارة الإلكترونية وبناء العلامات التجارية.');
 const url=base+(post?path(post):'/blog'),image=d.cover||base+'/assets/growza-mark.webp';
 const schema={'@context':'https://schema.org','@type':post?'BlogPosting':'Blog',url,description,image,headline:d.title||title,
  ...(post?{datePublished:post.published_at,dateModified:post.updated_at,author:{'@type':d.author?'Person':'Organization',name:d.author||'GROWZA'}}:{})};
 const html=post?
 '<article><a href="/blog">→ كل المقالات</a><div class="meta">'+esc(d.category||'جروزا')+' · '+date(post)+' · '+esc(d.author||'GROWZA')+'</div><h1>'+esc(d.title)+'</h1><p class="summary">'+esc(d.summary)+'</p>'+cover(d)+'<section>'+content(post.body)+'</section><a class="cta" href="/#contact">تحدّث مع فريقنا ←</a></article>':
 '<div class="intro"><small>GROWZA / المدونة</small><h1>مدونة جروزا</h1><p>'+esc(description)+'</p></div><section class="cards">'+
 (posts.map(p=>{const item=p.details;return '<a class="card" href="'+path(p)+'">'+(cover(item)||'<div class="art" aria-hidden="true">✳</div>')+
 '<div class="copy"><small>'+esc(item.category||'جروزا')+' · '+date(p)+'</small><h2>'+esc(item.title)+'</h2><p>'+esc(item.summary)+'</p><b>اقرأ المقال ←</b></div></a>'}).join('')||'<p>نجهّز أول مقالاتنا. تابعنا قريبًا.</p>')+'</section>';
 return '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><link rel="canonical" href="'+url+'"><link rel="stylesheet" href="/blog.css"><link rel="icon" href="/assets/favicon.png">'+
 Object.entries({description,'og:title':title,'og:description':description,'og:url':url,'og:image':image,'og:type':post?'article':'website','twitter:card':'summary_large_image'}).map(([k,v])=>'<meta '+(k.startsWith('og:')?'property':'name')+'="'+k+'" content="'+esc(v)+'">').join('')+
 '<script type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script></head><body><header><a class="brand" href="/">GROWZA</a><a href="/#services">خدماتنا</a><a href="/#contact">تواصل معنا</a></header><main>'+html+'</main><footer><a href="/">العودة إلى جروزا ←</a></footer></body></html>';
}
export function sitemap(data){
 const paths=['/',...(data.enabled?['/blog',...data.posts.map(path)]:[])];
 return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(p=>'<url><loc>'+base+p+'</loc></url>').join('')+'</urlset>';
}
export default async function blog(req,res){
 res.setHeader('Cache-Control','private, no-store');
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
 const url=new URL(req.url,base),map=url.pathname==='/sitemap.xml'||url.searchParams.get('feed')==='xml';
 try{
  const slug=map?'':url.searchParams.get('slug')||decodeURIComponent(url.pathname.match(/^\/blog\/([^/]+)$/)?.[1]||'');
  const data=await createMatjariBridge().blog(slug);
  const result=map?sitemap(data):renderBlog(data,slug);
  if(!result)res.setHeader('X-Robots-Tag','noindex');
  res.writeHead(result?200:404,{'Content-Type':(map?'application/xml':'text/html')+'; charset=utf-8'});
  res.end(req.method==='HEAD'?undefined:result||'<html lang="ar" dir="rtl"><title>جروزا</title><p>الصفحة غير متاحة حاليًا.</p><a href="/">العودة إلى جروزا</a></html>');
 }catch{res.writeHead(503,{'Retry-After':'60'});res.end()}
}