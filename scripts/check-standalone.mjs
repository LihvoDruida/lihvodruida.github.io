import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {auditPageSeo} from './lib/seo-audit.mjs';
import {assertContract} from './lib/openapi.mjs';
const entry=path.resolve('.next/standalone/server.js');assert.ok(existsSync(entry),'Build first');
const temp=mkdtempSync(path.join(tmpdir(),'site-runtime-')),token='runtime-fixture-token-'.repeat(3),png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jw7sAAAAASUVORK5CYII=','base64'),id=createHash('sha256').update(png).digest('hex');
let failed=false,submitted=false,decision='review',child,logs='',browserPosts=0,contentVersion=1,articlePublished=true,guildVersion=1,raidCapable=true,guildUnavailable=false,contentUnavailable=false,streamerRequests=0;
let contentHold=null,releaseContent,lastSubmission=null;
const upstream=createServer(async(req,res)=>{
 try{
  assert.equal(req.headers.authorization,`Bearer ${token}`);assert.equal(req.headers.cookie,undefined);
  if(failed){res.writeHead(503);return res.end('{}');}
  const url=new URL(req.url,'http://dashboard:3000');res.setHeader('Content-Type','application/json');
  if(contentHold&&url.pathname==='/api/site/content')await contentHold;
  if((guildUnavailable&&url.pathname==='/api/site/guild')||(contentUnavailable&&url.pathname==='/api/site/content')){res.writeHead(503);return res.end('{}');}
  // Dashboard 3.18+ removed the streamer module; the site must never ask for it.
  if(url.pathname==='/api/site/streamers'){streamerRequests++;res.writeHead(404);return res.end('{}');}
  const version=text=>createHash('md5').update(text).digest('hex');
  const payloads={
   '/api/site/sync':{schema:'mistblossom.public-sync.v1',resources:{content:version(String(contentVersion)),guild:version('guild-'+guildVersion),applications:version(String(submitted)+decision)},checked_at:new Date().toISOString()},
   '/api/site/guild':{schema:'mistblossom.public-guild.v1',metadata:{updated_at:new Date().toISOString()},guild:{name:'Runtime Test Guild',realm:{name:'Terokkar',slug:'terokkar'},member_count:1},members:[{rank:0,character:{name:'Sebas',realm:{slug:'terokkar'},playable_class:{name:'Druid'},active_spec:{name:'Restoration',role:'HEALING'}}}],raid_seasons:{schema_version:2,current_season_id:'mn-2',seasons:[{id:'mn-2',label:'Midnight · Сезон 2',expansion:'Midnight',current:true,raids:['not-available']},{id:'mn-1',label:'Midnight · Сезон 1',expansion:'Midnight',raids:['tier-mn-1']},{id:'tww-1',label:'The War Within · Сезон 1',expansion:'The War Within',raids:['nerubar-palace','not-available']}],catalog:{'tier-mn-1':{name:'Midnight Tier One',bosses:9},'nerubar-palace':{name:'Nerub-ar Palace',bosses:8},'not-available':{name:'Unverified Raid',bosses:9}}},raid_progression:{'tier-mn-1':{total_bosses:9,normal_bosses_killed:9,heroic_bosses_killed:7,mythic_bosses_killed:guildVersion===1?2:3},...(guildVersion>1?{'nerubar-palace':{total_bosses:8,normal_bosses_killed:0,heroic_bosses_killed:0,mythic_bosses_killed:0}}:{})},scheduled_raids:[]},
   '/api/site/content':{schema:'mistblossom.public-content.v2',revision:'runtime-'+contentVersion,total:articlePublished?2:0,next_page:null,items:articlePublished?[{kind:'guides',slug:'runtime-guide',title:'Runtime Guide',description:'A runtime guide with practical advice for World of Warcraft.',body:contentVersion===1?'Article from the dashboard CMS.':'Updated article from the dashboard CMS.',date:'2026-10-16',updated_at:'2026-10-17T07:00:00Z',tags:[],author:'Admin',image:`/api/site/media/${id}`},{kind:'news',slug:'runtime-news',title:'Runtime Community News',description:'Community news from the Ukrainian World of Warcraft guild.',body:'News from the community.',date:'2026-10-16',updated_at:'2026-10-17T07:00:00Z',tags:['WoW'],author:'Sebas',image:`/api/site/media/${id}`}]:[]},
   '/api/site/status':{ok:true,protocol:'mistblossom.site-bridge.v2',store:'postgres',schemas:{content:'mistblossom.public-content.v2'},capabilities:['guild:read','applications:read','applications:submit','content:read','media:read','sync:revisions:v1',...(raidCapable?['guild:raid-history:v2']:[])]},
   '/api/site/applications':{schema:'mistblossom.public-applications.v1',updated_at:new Date().toISOString(),counts:{all:submitted?1:0,review:submitted&&decision==='review'?1:0,accepted:submitted&&decision==='accepted'?1:0,declined:0},items:submitted?[{number:42,character_name:'Sebas',realm:'Terokkar',class_name:'Druid',faction:'Alliance',status_key:decision,status_text:decision==='accepted'?'Прийнято':'На розгляді',created_at:'2026-10-16',updated_at:'2026-10-16'}]:[]},
  };
  if(url.pathname===`/api/site/media/${id}`){res.setHeader('Content-Type','image/png');return res.end(png);}
  if(url.pathname==='/api/site/applications'&&req.method==='POST'){
   assert.equal(req.headers.origin,'https://lihvodruida.pp.ua');assert.equal(req.headers['x-site-client-ip'],'203.0.113.25');
   const chunks=[];for await(const chunk of req)chunks.push(chunk);lastSubmission=JSON.parse(Buffer.concat(chunks));assert.equal(lastSubmission.characterName,'Sebas');
   res.statusCode=submitted?200:201;res.end(JSON.stringify({ok:true,application_number:42,tracking_number:'PRIVATE-42',duplicate:submitted}));submitted=true;return;
  }
  if(payloads[url.pathname])return res.end(JSON.stringify(payloads[url.pathname]));res.statusCode=404;res.end('{}');
 }catch(error){console.error(error);res.statusCode=500;res.end('{}');}
});
const listen=s=>new Promise(resolve=>s.listen(0,'127.0.0.1',()=>resolve(s.address().port)));
const upstreamPort=await listen(upstream),reservation=createServer(),port=await listen(reservation);await new Promise(resolve=>reservation.close(resolve));
// Reproduce the live deployment: a retired edge Worker owns only /api/*.
const edge=createServer(async(req,res)=>{
 if(req.url.startsWith('/api/')){res.writeHead(404,{'Content-Type':'application/json','X-Guild-Worker-Request-Id':'fixture-worker'});return res.end(JSON.stringify({error:'Сторінку не знайдено.'}));}
 if(req.url.startsWith('/site-api/')&&req.method==='POST'){
  browserPosts++;
  if(!String(req.headers.cookie||'').includes('cf_clearance=fixture')){res.writeHead(403,{'Content-Type':'text/html','cf-mitigated':'challenge'});return res.end('<html>Cloudflare challenge</html>');}
 }
 try{const chunks=[];for await(const part of req)chunks.push(part);const headers={...req.headers,'x-real-ip':'203.0.113.25'};delete headers.host;const response=await fetch(`http://127.0.0.1:${port}${req.url}`,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks),redirect:'manual'});const outgoing=Object.fromEntries(response.headers);delete outgoing['content-length'];delete outgoing['content-encoding'];res.writeHead(response.status,outgoing);res.end(Buffer.from(await response.arrayBuffer()));}catch{res.writeHead(502);res.end();}
});
const edgePort=await listen(edge);
const preload=path.join(temp,'upstream.cjs');writeFileSync(preload,`const original=global.fetch;global.fetch=(input,init)=>{const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);if(url.hostname==='dashboard'&&url.port==='3000'){url.hostname='127.0.0.1';url.port='${upstreamPort}';return original(url,init);}return original(input,init);};`);
try{
 child=spawn(process.execPath,['--require',preload,entry],{cwd:path.dirname(entry),env:{...process.env,NODE_ENV:'production',HOSTNAME:'127.0.0.1',PORT:String(port),SITE_URL:'https://lihvodruida.pp.ua',DASHBOARD_INTERNAL_URL:'http://dashboard:3000',PUBLIC_SITE_BRIDGE_TOKEN:token,GOOGLE_SITE_VERIFICATION:'fixture-google-code',BING_SITE_VERIFICATION:'fixture-bing-code',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',d=>logs=(logs+d).slice(-8000));child.stderr.on('data',d=>logs=(logs+d).slice(-8000));
 const origin=`http://127.0.0.1:${port}`;const base=`http://127.0.0.1:${edgePort}`;let ready=false;
 for(let n=0;n<100;n++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,logs);
 for(const route of ['/callback','/callback.html']){
  const response=await fetch(base+route+'?code=callback-fixture&state=pending-fixture',{redirect:'manual'});
  assert.equal(response.status,200,route);assert.equal(response.headers.get('location'),null,route);
  assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  assert.match(response.headers.get('x-robots-tag'),/noindex/);assert.match(response.headers.get('content-security-policy'),/^default-src 'none'/,route);
  const html=await response.text();assert.ok(html.includes('/assets/js/oauth-callback.js'));assert.ok(html.includes('id="callback-open"'));
  assert.ok(!html.includes('callback-fixture'));assert.ok(!html.includes('/_next/'));assert.ok(!html.includes('guild/apply'));
 }
 for(const asset of ['/assets/js/oauth-callback.js','/assets/css/oauth-callback.css']){
  const response=await fetch(base+asset);assert.equal(response.status,200,asset);assert.ok((await response.text()).length>100);
 }
 console.log('PASS callback and legacy callback.html preserve the app return flow with packaged assets and no-store headers');
 // A slow CMS must not hold the hero, navigation or primary call to action.
 // Return a failure afterwards so the cold-cache outage checks below stay cold.
 contentUnavailable=true;contentHold=new Promise(resolve=>{releaseContent=resolve;});
 try{
  const response=await fetch(origin+'/',{signal:AbortSignal.timeout(5000),headers:{'User-Agent':'Mozilla/5.0'}});
  const reader=response.body.getReader(),decoder=new TextDecoder();let shell='';
  while(!shell.includes('class="hero-content"')){const part=await reader.read();assert.ok(!part.done,'Hero must stream before the CMS resolves');shell+=decoder.decode(part.value,{stream:true});}
  assert.ok(shell.includes('fetchPriority="high"')||shell.includes('fetchpriority="high"'));
  assert.ok(!shell.includes('Runtime Guide'));
  releaseContent();contentHold=null;
  while(!(await reader.read()).done){}
 }finally{releaseContent();contentHold=null;contentUnavailable=false;}
 console.log('PASS homepage streams its first screen while the dashboard CMS is still waiting');
 guildUnavailable=true;let cold=await fetch(base+'/guild',{headers:{'User-Agent':'Googlebot'}});assert.equal(cold.status,200);const coldHtml=await cold.text();auditPageSeo(coldHtml,'/guild');assert.ok(coldHtml.includes('Українська гільдія для рейдів та Mythic+'));assert.ok(coldHtml.includes('Mistblossom Vanguard'));guildUnavailable=false;console.log('PASS cold guild outage retains server-rendered public guild identity, search content and schema without invented statistics');
 contentUnavailable=true;cold=await fetch(base+'/sitemap.xml');assert.equal(cold.status,503);assert.equal(cold.headers.get('retry-after'),'60');contentUnavailable=false;console.log('PASS cold CMS outage returns retryable 503 rather than a misleading empty sitemap');
 // The deliberate cold failures above start the existing four-second upstream backoff.
 await new Promise(resolve=>setTimeout(resolve,4200));
 for(const [route,text] of [['/guild','Runtime Test Guild'],['/guides/runtime-guide','Article from the dashboard CMS.'],['/feed.xml','runtime-guide'],['/sitemap.xml','runtime-guide']]){const response=await fetch(base+route);assert.equal(response.status,200,route);assert.ok((await response.text()).includes(text),route);}console.log('PASS production SSR, CMS article, RSS and sitemap');
 const seoTitles=new Set(),seoDescriptions=new Set(),pageAssets=new Set();
 for(const route of ['/','/guides','/news','/mods','/guild','/guild/apply','/donate','/guides/runtime-guide','/news/runtime-news','/guild/applications']){
  const response=await fetch(base+route,{headers:{'User-Agent':'Googlebot'}});assert.equal(response.status,200,route);
  const policy=response.headers.get('content-security-policy')||'';for(const rule of ["object-src 'none'","base-uri 'self'","form-action 'self'","frame-ancestors 'none'"])assert.ok(policy.includes(rule),`${route}: CSP ${rule}`);assert.ok(!policy.includes('unsafe-eval'));assert.equal(response.headers.get('strict-transport-security'),'max-age=31536000',route);
  const html=await response.text();const result=auditPageSeo(html,route,{index:route!=='/guild/applications',article:route.includes('/runtime-')});
  if(route==='/'){assert.match(html,/<meta name="google-site-verification" content="fixture-google-code"/);assert.match(html,/<meta name="msvalidate.01" content="fixture-bing-code"/);}
  assert.ok(!seoTitles.has(result.title),`${route}: unique title`);assert.ok(!seoDescriptions.has(result.description),`${route}: unique description`);seoTitles.add(result.title);seoDescriptions.add(result.description);
  if(route==='/guild/applications')assert.match(response.headers.get('x-robots-tag'),/noindex/);
  // Every bundled asset a rendered page references must exist (catches dynamic paths a source grep misses).
  for(const asset of new Set([...html.matchAll(/\/assets\/[A-Za-z0-9_.\/%-]+\.(?:webp|avif|png|jpe?g|svg|ico|css|js|woff2?)/g)].map(m=>decodeURIComponent(m[0])))){
   if(!pageAssets.has(asset)){const r=await fetch(base+asset,{method:'HEAD'});assert.equal(r.status,200,`${route} references missing ${asset}`);pageAssets.add(asset);}
  }
 }
 console.log(`PASS all ${pageAssets.size} bundled assets referenced by rendered pages exist`);
 const robotRules=await (await fetch(base+'/robots.txt')).text();assert.ok(!robotRules.includes('Disallow: /guild/applications'));assert.ok(!robotRules.includes('Disallow: /site-api/v1/media'));assert.ok(robotRules.includes('https://lihvodruida.pp.ua/sitemap.xml'));
 const missing=await fetch(base+'/guides/not-a-published-article',{headers:{'User-Agent':'facebookexternalhit/1.1'}});assert.equal(missing.status,404);assert.match(await missing.text(),/name="robots" content="noindex"/);
 console.log('PASS production SEO on 10 pages: unique titles/descriptions, canonical, social previews, single H1, JSON-LD, robots, noindex and real article 404');
 const retiredStreamers=await fetch(base+'/site-api/v1/streamers');assert.equal(retiredStreamers.status,404);await retiredStreamers.arrayBuffer();assert.equal(streamerRequests,0,'site must not call the removed dashboard streamer route');console.log('PASS retired streamer API is gone and the dashboard is never asked for it');
 let response=await fetch(base+'/site-api/v1/status');assert.equal(response.status,200);assert.equal((await response.json()).integration,'ready');console.log('PASS bridge readiness');
 const integrationEntry=path.join(path.dirname(entry),'check-integration.mjs');assert.ok(existsSync(integrationEntry),'Packaged integration diagnostic must exist');
 const checkIntegration=()=>new Promise((resolve,reject)=>{
  const processChild=spawn(process.execPath,['--require',preload,integrationEntry,'--upstream'],{env:{...process.env,DASHBOARD_INTERNAL_URL:'http://dashboard:3000',PUBLIC_SITE_BRIDGE_TOKEN:token},stdio:['ignore','pipe','pipe']});let output='';
  processChild.stdout.on('data',data=>output+=data);processChild.stderr.on('data',data=>output+=data);processChild.once('error',reject);processChild.once('exit',code=>resolve({code,output}));
 });
 assert.equal((await checkIntegration()).code,0);raidCapable=false;const incompatible=await checkIntegration();assert.equal(incompatible.code,1);assert.ok(incompatible.output.includes('dashboard_capabilities_missing'));assert.ok(!incompatible.output.includes(token));raidCapable=true;console.log('PASS packaged deployment diagnostic accepts compatible dashboard and explains missing raid-history capability');
 response=await fetch(base+`/site-api/v1/media/${id}`);assert.equal(response.status,200);assert.ok(Buffer.from(await response.arrayBuffer()).equals(png));console.log('PASS cover bytes and content hash');
 const body={characterName:'Sebas',realm:'Terokkar',faction:'Alliance',className:'Druid',discord:'sebas',availability:'Увечері після 19:00',sourceCreator:'Лігво Друїда',sourcePlatform:'Twitch',consent:true};
 const init={method:'POST',headers:{Origin:'https://lihvodruida.pp.ua','Content-Type':'application/json','X-Real-IP':'203.0.113.25',Cookie:'must-not-reach-dashboard=1; cf_clearance=fixture'},body:JSON.stringify(body)};
 response=await fetch(base+'/site-api/v1/applications',init);assert.equal(response.status,201);assert.equal((await response.json()).application_number,42);response=await fetch(base+'/site-api/v1/applications',init);assert.equal(response.status,200);assert.equal((await response.json()).duplicate,true);console.log('PASS submission and duplicate receipt');
 response=await fetch(base+'/site-api/v1/guild');const etag=response.headers.get('etag');response=await fetch(base+'/site-api/v1/guild',{headers:{'If-None-Match':etag}});assert.equal(response.status,304);console.log('PASS unchanged snapshot HTTP 304');
 for(const route of ['health','status','sync','guild','applications','mods'])await assertContract(`/site-api/v1/${route}`,'get',await fetch(`${base}/site-api/v1/${route}`));
 await assertContract('/site-api/v1/applications','post',await fetch(base+'/site-api/v1/applications',init));
 await assertContract('/site-api/v1/applications','post',await fetch(base+'/site-api/v1/applications',{...init,body:'{}'}));
 console.log('PASS live API responses match docs/openapi.json; page security headers are present');
 const intercepted=await fetch(base+'/api/bridge/guild');assert.equal(intercepted.status,404);assert.ok(intercepted.headers.has('x-guild-worker-request-id'));console.log('PASS regression: old /api/* is intercepted but new public routes work');
 if(process.env.SITE_QA_PERFORMANCE){const probe=createRequire(import.meta.url)(process.env.SITE_QA_PERFORMANCE);await probe({base:origin});}
 if(process.env.SITE_QA_BROWSER==='1'){
  const require=createRequire(import.meta.url);
  const run=require(process.env.SITE_QA_SCROLL_ONLY==='1'?'./check-home-scroll.cjs':process.env.SITE_QA_SOURCES_ONLY==='1'?'./check-application-sources.cjs':process.env.SITE_QA_BANNER_ONLY==='1'?'./check-banner-browser.cjs':'./check-browser.cjs');
  const before=browserPosts;
  await run({base:process.env.SITE_QA_SCROLL_ONLY==='1'?origin:base,holdContent:()=>{contentVersion++;contentHold=new Promise(resolve=>{releaseContent=resolve;});return ()=>{releaseContent();contentHold=null;};},changeGuild:()=>{guildVersion++;},accept:()=>{decision='accepted';},changeContent:()=>{contentVersion++;},unpublish:()=>{articlePublished=false;contentVersion++;},lastSubmission:()=>lastSubmission,posts:()=>browserPosts-before});
 }
 failed=true;const outage=await fetch(base+'/site-api/v1/applications?q=cold-failure');assert.equal(outage.status,503);await assertContract('/site-api/v1/applications','get',outage);assert.equal((await fetch(origin+'/api/health')).status,200);console.log('PASS outage HTTP 503 and independent liveness');
 console.log('[check-standalone] OK — production integration and SEO; controlled upstream, no live database or Discord');
}catch(error){console.error('ISOLATED_SERVER_DIAGNOSTIC',logs.slice(-4000));throw error;}finally{releaseContent?.();child?.kill('SIGTERM');await new Promise(resolve=>edge.close(resolve));await new Promise(resolve=>upstream.close(resolve));rmSync(temp,{recursive:true,force:true});}
