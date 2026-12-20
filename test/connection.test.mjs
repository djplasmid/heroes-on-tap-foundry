import {test} from 'node:test';
import assert from 'node:assert/strict';

function storage() {
 const values = new Map();
 return {getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value),
  removeItem:key=>values.delete(key)};
}

test('remembered connection survives a new tab and Disconnect clears it', async () => {
 const module = {};
 let ready;
 let prompts = 0;
 let remember = false;
 globalThis.sessionStorage = storage();
 globalThis.localStorage = storage();
 globalThis.Hooks = {once:(_name,fn)=>{ready=fn;},on:()=>{}};
 globalThis.game = {world:{id:'world'},user:{id:'player'},modules:new Map([['heroes-on-tap',module]]),
  system:{id:'dnd5e',version:'6.1.2'},release:{generation:14}};
 globalThis.location = {origin:'https://foundry.example'};
 globalThis.ui = {notifications:{info:()=>{},error:message=>assert.fail(message)}};
 globalThis.foundry = {applications:{api:{DialogV2:{input:async ()=>{
  prompts++;
  return {server:'https://heroes.example',token:remember?'':'test-token',remember};
 }}}}};
 globalThis.fetch = async (_url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer test-token');
  return {ok:true,json:async()=>({characters:[]})};
 };
 await import('../heroes-on-tap/module.js');
 ready();
 await module.api.connect();
 const key = 'heroes-on-tap:world:player';
 assert.ok(sessionStorage.getItem(key));
 assert.equal(localStorage.getItem(key),null);

 remember = true;
 await module.api.connect();
 assert.equal(sessionStorage.getItem(key),null);
 assert.ok(localStorage.getItem(key));
 globalThis.sessionStorage = storage();
 await module.api.open();
 assert.equal(prompts,2);

 module.api.disconnect();
 assert.equal(localStorage.getItem(key),null);
 assert.equal(sessionStorage.getItem(key),null);
});
