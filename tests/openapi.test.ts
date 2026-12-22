import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {classes,validateApplication} from '../src/lib/applicationContract';
import {spec,validate} from '../scripts/lib/openapi.mjs';

test('docs/openapi.json lists exactly the implemented /site-api/v1 routes and methods',()=>{
 const root=path.resolve('src/app'),found:string[]=[];
 for(const file of readdirSync(path.join(root,'site-api'),{recursive:true}) as string[]){
  if(path.basename(file)!=='route.ts')continue;
  const source=readFileSync(path.join(root,'site-api',file),'utf8');
  const route='/site-api/'+path.dirname(file).replaceAll(path.sep,'/').replace(/\[(\w+)\]/g,'{$1}');
  for(const method of ['GET','POST','PUT','PATCH','DELETE'])if(new RegExp(`export (?:async )?function ${method}\\b|export \\{[^}]*\\b${method}\\b[^}]*\\}`).test(source))found.push(`${method} ${route}`);
 }
 const documented=Object.entries(spec.paths as Record<string,object>).flatMap(([route,item])=>Object.keys(item).map(method=>`${method.toUpperCase()} ${route}`));
 assert.ok(found.length>=8);assert.deepEqual(documented.sort(),found.sort());
});

test('documented application input agrees with the shared validator',()=>{
 const schema=spec.components.schemas.ApplicationInput;
 const body:Record<string,unknown>={characterName:'Sebas',realm:'Terokkar',faction:'Alliance',className:'Druid',discord:'sebas',availability:'Увечері після 19:00',sourceCreator:'Лігво Друїда',sourcePlatform:'Twitch',consent:true};
 assert.deepEqual(schema.properties.className.enum,classes);
 assert.equal(validateApplication(body),null);assert.deepEqual(validate(schema,body),[]);
 for(const field of schema.required){const {[field]:_,...partial}=body;assert.ok(validateApplication(partial),`${field} is required by the validator`);assert.ok(validate(schema,partial).length,`${field} is required by the contract`);}
 for(const [field,rule] of Object.entries(schema.properties as Record<string,{maxLength?:number}>))if(rule.maxLength)assert.ok(validateApplication({...body,[field]:'а'.repeat(rule.maxLength+1)}),`${field} limit`);
});

test('contract validator rejects leaked or malformed application fields',()=>{
 const item={number:1,character_name:'A',realm:'B',class_name:'',faction:'',status_key:'review',status_text:'',created_at:'',updated_at:''};
 const payload=(value:object)=>({data:{schema:'mistblossom.public-applications.v1',updated_at:'x',counts:{all:1,review:1,accepted:0,declined:0},items:[value]},sync:{source:'dashboard',stale:false,checkedAt:null,updatedAt:null}});
 const schema=spec.components.schemas.ApplicationsEnvelope;
 assert.deepEqual(validate(schema,payload(item)),[]);
 assert.deepEqual(validate(schema,payload({...item,discord:'private'})),['$.data.items[0]: undocumented discord']);
 assert.ok(validate(schema,payload({...item,number:'1'})).length);
});
