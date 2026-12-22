import test from 'node:test';
import assert from 'node:assert/strict';
import {renderHome} from '../api/home.js';
test('search and share tags render in the initial HTML with escaped text',()=>{
 const html=renderHome({title:'A & B <hello> $&',description:'"</script><evil>',socialTitle:'Share'});
 assert.ok(html.includes('<title>A &amp; B &lt;hello&gt; $&amp;</title>'));
 assert.ok(!html.includes('<evil>'));
 assert.ok(html.includes('property="og:title" content="Share"'));
 assert.equal(html.match(/name="description"/g).length,1);
 assert.ok(html.includes('content="index,follow"'));
 assert.ok(renderHome().includes('rel="canonical"'));
 assert.equal(JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]).description,'"</script><evil>');
});