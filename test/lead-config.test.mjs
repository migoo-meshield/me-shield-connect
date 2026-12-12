import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as connectConfig } from '../functions/api/lead-config.js';
const website='https://codex-lead-protection.meshieldfinancial-site.pages.dev';
const connect='https://codex-lead-protection.me-shield-connect.pages.dev';
function environment(){return {env:{LEAD_STAGE_ENABLED:'true',LEAD_STAGE_WEBSITE_ORIGIN:website,LEAD_STAGE_CONNECT_ORIGIN:connect}};}
test('Connect runtime config isolates stage; canonical production config stays production',async()=>{
 const {env}=environment();
 for(const [origin,cfg,expected] of [[connect,env,website],['https://connect.meshieldfinancial.com',env,'https://meshieldfinancial.com'],['https://other.me-shield-connect.pages.dev',env,null],[connect,{...env,LEAD_STAGE_ENABLED:'false'},null],[connect,{...env,LEAD_STAGE_WEBSITE_ORIGIN:'https://meshieldfinancial.com'},null]]) {
  const result=connectConfig({request:new Request(origin+'/api/lead-config'),env:cfg});
  assert.equal(result.status,expected?200:503);
  assert.equal((await result.json()).origin??null,expected);
 }
});