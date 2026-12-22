(()=>{
 const fonts=['Tajawal','Arial','Tahoma','Segoe UI','Georgia','Times New Roman','Verdana','Courier New','serif','sans-serif','monospace'];
 const colors=['#062d24','#222222','#126448','#935e10','#974154','#1d4e89','#6553a5','#687580'];
 const tags='p div h2 h3 h4 blockquote b strong i em u s strike ol ul li br hr a img font span sub sup pre'.split(' ');
 const prefix='GZDOC1:';
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 function check(valid){if(!valid)throw Error('راجع تنسيق المقال والصور والروابط.')}
 function jpeg(value){
  check(typeof value==='string'&&value.length<=850000&&/^data:image\/jpeg;base64,\/9j\/[a-z0-9+/]+={0,2}$/i.test(value)&&value.startsWith('data:image/jpeg;base64,'));
  return value;
 }
 function safeUrl(s){
  try{const url=new URL(s);return typeof s==='string'&&s.length<=1500&&['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:''}catch{return ''}
 }
 function decode(raw){
  if(!raw?.startsWith(prefix))return null;
  const doc=JSON.parse(raw.slice(prefix.length));
  let count=0,plain='',images=0;
  function render(list,depth){
   check(depth<32&&Array.isArray(list));
   return list.map(n=>{
    check(++count<=6000);
    if(typeof n==='string'){plain+=n+' ';return esc(n)}
    check(Array.isArray(n)&&tags.includes(n[0]));
    const [tag,a,children]=n;
    check(a&&typeof a==='object');
    if(tag==='img'){
     check(++images<=12&&typeof a.alt==='string'&&a.alt.length<=180);
     return '<img src="'+jpeg(a.src)+'" alt="'+esc(a.alt)+'">';
    }
    if(tag==='hr'||tag==='br')return '<'+tag+'>';
    let attrs='';
    if(tag==='a'){const href=safeUrl(a.href);check(href);attrs=' href="'+esc(href)+'" rel="noopener noreferrer"'}
    if(tag==='font'){
     if(fonts.includes(a.face))attrs+=' face="'+a.face+'"';
     if(typeof a.size==='string'&&/^[1-7]$/.test(a.size))attrs+=' size="'+a.size+'"';
     if(colors.includes(a.color))attrs+=' color="'+a.color+'"';
    }
    if(['right','left','center','justify'].includes(a.align))attrs+=' align="'+a.align+'"';
    return '<'+tag+attrs+'>'+render(children,depth+1)+'</'+tag+'>';
   }).join('');
  }
  const html=render(doc.nodes,0);
  return {html,plain:plain.trim(),cover:doc.cover?jpeg(doc.cover):''};
 }
 globalThis.GrowzaDoc=Object.freeze({fonts,colors,tags,prefix,safeUrl,decode});
})();