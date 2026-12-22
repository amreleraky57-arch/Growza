import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBlog,sitemap} from '../api/blog.js';
import {renderHome} from '../api/home.js';
test('blog discovery, safe markup, Arabic URLs and disabled state',()=>{
 const p={slug:'نمو',details:{title:'A & B'},body:'## أهلاً\n\n- <script>bad</script>',published_at:'2026-12-20'};
 const data={enabled:true,posts:[p]};
 assert.equal(renderHome({blogEnabled:true}).match(/href="\/blog"/g).length,2);
 assert.ok(!renderHome({}).includes('href="/blog"'));
 assert.ok(sitemap(data).includes(encodeURIComponent(p.slug)));
 assert.ok(renderBlog(data,'').includes('A &amp; B'));
 const html=renderBlog(data,p.slug);
 assert.ok(html.includes('<h2>أهلاً</h2>'));
 assert.ok(html.includes('<li>&lt;script&gt;bad&lt;/script&gt;</li>'));
 data.enabled=false;
 assert.equal(renderBlog(data,p.slug),null);assert.ok(!sitemap(data).includes('/blog'));
});