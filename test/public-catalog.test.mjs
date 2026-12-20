import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicCatalog} from '../server/app.mjs';
test('catalog response includes service details but no financial fields',()=>{
 const plan={id:'social-0',category:'social',slot:0,name:'Entry',description:'Service',features:['Content'],price_minor:10000,period:'monthly',terms:'50% upfront'};
 const result=publicCatalog({plans:[plan],content:{headline:'Agency'}});
 assert.deepEqual(result,{plans:[{id:plan.id,category:plan.category,slot:0,name:plan.name,description:plan.description,features:plan.features}],content:{headline:'Agency'}});
 assert.equal(publicCatalog({plans:[{...plan,price_minor:null}]}).plans.length,1);
});
test('public cards, comparison and request flow do not render or require package prices',()=>{
 const js=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 for(const term of ['price_minor','data.prices','order-price','class="price"','السعر الاسترشادي'])assert.ok(!js.includes(term),term);
 assert.ok(!html.includes('id="order-price"'));
 assert.ok(!html.includes('جميع الأسعار بالريال السعودي'));
});
