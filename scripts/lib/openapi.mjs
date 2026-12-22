import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
export const spec=JSON.parse(readFileSync(new URL('../../docs/openapi.json',import.meta.url),'utf8'));
const typeOf=value=>value===null?'null':Array.isArray(value)?'array':Number.isInteger(value)?'integer':typeof value;
/** Small JSON Schema subset: exactly the keywords used by docs/openapi.json. */
export function validate(schema,value,at='$'){
 if(schema.$ref)return validate(schema.$ref.slice(2).split('/').reduce((node,key)=>node[key],spec),value,at);
 const fail=text=>[`${at}: ${text}`],actual=typeOf(value);
 if('const' in schema&&value!==schema.const)return fail(`expected ${JSON.stringify(schema.const)}`);
 if(schema.enum&&!schema.enum.includes(value))return fail('value is outside the enum');
 if(schema.type&&![schema.type].flat().some(type=>type===actual||(type==='number'&&actual==='integer')))return fail(`expected ${schema.type}, got ${actual}`);
 const errors=[];
 if(typeof value==='number'&&value<(schema.minimum??-Infinity))errors.push(...fail('below minimum'));
 if(actual==='string'&&(value.length<(schema.minLength??0)||value.length>(schema.maxLength??Infinity)))errors.push(...fail('length out of range'));
 if(actual==='array'){
  if(value.length>(schema.maxItems??Infinity))errors.push(...fail('too many items'));
  if(schema.items)value.forEach((item,index)=>errors.push(...validate(schema.items,item,`${at}[${index}]`)));
 }
 if(actual==='object'){
  const properties=schema.properties||{};
  for(const key of schema.required||[])if(!Object.hasOwn(value,key))errors.push(...fail(`missing ${key}`));
  for(const [key,item] of Object.entries(value)){
   if(Object.hasOwn(properties,key))errors.push(...validate(properties[key],item,`${at}.${key}`));
   else if(schema.additionalProperties===false)errors.push(...fail(`undocumented ${key}`));
   else if(typeof schema.additionalProperties==='object')errors.push(...validate(schema.additionalProperties,item,`${at}.${key}`));
  }
 }
 return errors;
}
export async function assertContract(route,method,response){
 const documented=spec.paths[route]?.[method]?.responses[response.status];assert.ok(documented,`${method} ${route} ${response.status} is not documented`);
 const schema=documented.content?.['application/json']?.schema;if(!schema)return;
 assert.match(response.headers.get('content-type')||'',/application\/json/);
 assert.deepEqual(validate(schema,await response.json()),[],`${method} ${route} ${response.status}`);
}
