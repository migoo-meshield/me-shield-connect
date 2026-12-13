import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as config } from '../functions/api/lead-config.js';
import { onRequest as proxy } from '../functions/api/lead-stage.js';
const website='https://codex-lead-protection.meshieldfinancial-site.pages.dev';
const connect='https://codex-lead-protection.me-shield-connect.pages.dev';
const canonical='https://connect.meshieldfinancial.com';
const env={ LEAD_STAGE_ENABLED:'true',LEAD_STAGE_WEBSITE_ORIGIN:website,LEAD_STAGE_CONNECT_ORIGIN:connect,
  LEAD_STAGE_ACCESS_CLIENT_ID:'fixture-client-id',LEAD_STAGE_ACCESS_CLIENT_SECRET:'fixture-secret' };
const call=(origin, cfg=env)=>config({request:new Request(origin+'/api/lead-config'),env:cfg});
const run=(path,opts={},cfg=env,host=connect)=>proxy({request:new Request(host+path,opts),env:cfg});
test('Connect config keeps canonical intake, exposes only stage-local paths, and fails closed',async()=>{
 assert.deepEqual(await call(canonical).json(),{endpoint:'https://meshieldfinancial.com/api/lead-intake',script:'https://meshieldfinancial.com/lead-challenge.js'});
 assert.deepEqual(await call(connect).json(),{endpoint:'/api/lead-stage',script:'/api/lead-stage?asset=challenge'});
 assert.equal(call('https://other.me-shield-connect.pages.dev').status,503);
 for(const cfg of [{...env,LEAD_STAGE_ENABLED:'false'},{...env,LEAD_STAGE_WEBSITE_ORIGIN:'https://meshieldfinancial.com'},{...env,LEAD_STAGE_ACCESS_CLIENT_SECRET:undefined}])assert.equal(call(connect,cfg).status,503);
});
test('stage challenge, stage script and stage submission use only exact destinations and trusted headers',async t=>{
 const want=['/api/lead-intake?challenge=1','/lead-challenge.js','/api/lead-intake'];let i=0;
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   assert.equal(url,website+want[i]);
   const h=new Headers(init.headers);
   assert.equal(init.redirect,'manual');
   assert.equal(h.get('origin'),connect);
   assert.equal(h.get('cf-access-client-id'),env.LEAD_STAGE_ACCESS_CLIENT_ID);
   assert.equal(h.get('cf-access-client-secret'),env.LEAD_STAGE_ACCESS_CLIENT_SECRET);
   for(const name of ['cookie','authorization','cf-connecting-ip','x-forwarded-for','x-unknown'])assert.equal(h.has(name),false);
   if(i===2){assert.equal(init.method,'POST');assert.equal(h.get('content-type'),'application/json');assert.equal(new TextDecoder().decode(init.body),'{"example":true}');}
   else {assert.equal(init.method,'GET');assert.equal(init.body,undefined);}
   i++;
   return i===2 ? new Response('/* test script */',{headers:{'content-type':'application/javascript','set-cookie':'must-not-escape=1'}})
     : Response.json({ok:true},{headers:{'set-cookie':'must-not-escape=1'}});
 });
 const callerHeaders={'cookie':'ignored','authorization':'ignored','cf-connecting-ip':'192.0.2.7','x-forwarded-for':'192.0.2.7','x-unknown':'ignored','cf-access-client-secret':'not-trusted'};
 const responses=await Promise.resolve().then(async()=>[
  await run('/api/lead-stage?challenge=1',{headers:callerHeaders}),
  await run('/api/lead-stage?asset=challenge',{headers:callerHeaders}),
  await run('/api/lead-stage',{method:'POST',headers:{...callerHeaders,origin:connect,'content-type':'application/json; charset=utf-8'},body:'{"example":true}'}),
 ]);
 assert.equal(i,3);
 for(const r of responses){assert.equal(r.status,200);assert.equal(r.headers.has('set-cookie'),false);assert.equal(r.headers.get('cache-control'),'no-store');}
 assert.equal(await responses[1].text(),'/* test script */');
});
test('stage proxy denies other origins, paths, methods, queries, types, oversized or unauthenticated config',async t=>{
 const outbound=t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected network'));
 const json={'origin':connect,'content-type':'application/json'};
 for(const [path,opts,cfg,host,code] of [
  ['/api/lead-stage?url=https://example.com',{},env,connect,404],
  ['/api/lead-stage?challenge=1&extra=true',{},env,connect,404],
  ['/api/lead-stage?asset=challenge',{method:'POST',headers:json,body:'{}'},env,connect,404],
  ['/other?asset=challenge',{},env,connect,405],
  ['/api/lead-stage',{method:'DELETE'},env,connect,405],
  ['/api/lead-stage',{method:'POST',headers:{...json,origin:'https://example.com'},body:'{}'},env,connect,403],
  ['/api/lead-stage',{method:'POST',headers:{'content-type':'application/json'},body:'{}'},env,connect,403],
  ['/api/lead-stage',{method:'POST',headers:{...json,'content-type':'text/plain'},body:'{}'},env,connect,415],
  ['/api/lead-stage',{method:'POST',headers:json,body:'x'.repeat(16385)},env,connect,413],
  ['/api/lead-stage?challenge=1',{},env,canonical,503],
  ['/api/lead-stage?challenge=1',{}, {...env,LEAD_STAGE_ACCESS_CLIENT_SECRET:undefined},connect,503],
 ])assert.equal((await run(path,opts,cfg,host)).status,code);
 assert.equal(outbound.mock.callCount(),0);
});
test('proxy rejects redirects, login HTML, verification, edge errors and fetch failures with redacted diagnostics',async t=>{
 const replies=[
  new Response(null,{status:302,headers:{location:'https://other.example'}}),
  new Response('<h1>Login</h1>',{status:403,headers:{'content-type':'text/html'}}),
  new Response('private verification body',{status:403,headers:{'CF-Mitigated':'challenge'}}),
  Response.json({private:'error body'},{status:500,headers:{'CF-Error-Type':'1042','CF-Error-Origin':'do not forward'}}),
  new Error('synthetic private failure'),
  new DOMException('synthetic private timeout','TimeoutError'),
 ];
 t.mock.method(globalThis,'fetch',async()=>{
  const r=replies.shift();
  if(r instanceof Error)throw r;
  return r;
 });
 for(const entry of ['upstream_redirect_302','unexpected_upstream_content_403','upstream_verification_required','cloudflare_error_1042','upstream_fetch_failed','upstream_timeout']){
  const r=await run('/api/lead-stage?challenge=1');
  assert.equal(r.status,502);assert.equal(r.headers.has('location'),false);
  assert.equal(r.headers.has('cf-error-origin'),false);assert.equal(r.headers.has('cf-mitigated'),false);
  assert.equal(r.headers.get('x-lead-stage-diagnostic'),entry);
  assert.deepEqual(await r.json(),{ok:false,error:'stage_intake_unavailable',diagnostic:entry});
 }
});