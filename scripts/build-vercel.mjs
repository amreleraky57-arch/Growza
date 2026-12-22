import {cp,mkdir,readFile,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=process.cwd(),out=resolve(root,'public');
await mkdir(out,{recursive:true});
for(const file of ['index.html','blog.css','app.js','style.css','admin.html','admin.js','admin.css','payment-result.html','payment-result.js','assets'])await cp(resolve(root,'dist',file),resolve(out,file),{recursive:true});
let html=await readFile(resolve(out,'index.html'),'utf8');
html=html.replace('content="noindex,nofollow"','content="index,follow"');
html=html.replace('</head>','<link rel="canonical" href="https://www.growza.digital/"><meta property="og:url" content="https://www.growza.digital/"><meta property="og:type" content="website"><meta property="og:image" content="https://www.growza.digital/assets/growza-mark.webp"></head>');
if(process.env.VERCEL==='1')await unlink(resolve(out,'index.html'));
else await writeFile(resolve(out,'index.html'),html);
await writeFile(resolve(out,'robots.txt'),'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /payment-result.html\nSitemap: https://www.growza.digital/sitemap.xml\n');
if(process.env.VERCEL!=='1')await writeFile(resolve(out,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.growza.digital/</loc></url></urlset>');
console.log('Built public site without server source or secrets.');

let admin=await readFile(resolve(out,'admin.html'),'utf8');
admin=admin.replace('إدارة محلية','إدارة الأعمال').replace('الطلبات والعملاء · نسخة محلية','الطلبات والعملاء');
admin=admin.replace('المفتاح موجود في ملف <bdi>admin-token.txt</bdi> على جهاز الخادم.','استخدم مفتاح الإدارة الذي حفظته عند إعداد الموقع.');
await writeFile(resolve(out,'admin.html'),admin);
