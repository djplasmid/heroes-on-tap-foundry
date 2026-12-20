import {test} from 'node:test';
import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {planSync,MODULE} from '../heroes-on-tap/sync.js';
const item=(id,key,name='Sword')=>({_id:id,name,type:'weapon',system:{quantity:3,equipped:true,description:{value:'Updated'}},flags:{[MODULE]:{key}}});
const payload=()=>({id:'hero',revision:2,actor:{name:'Hero',type:'character',system:{abilities:{str:{value:16}},attributes:{hp:{max:30,value:30}},currency:{gp:10},spells:{spell1:{value:3,override:3}},details:{race:'heroesOriginRace'}},items:[item('heroesOriginRace','race','Elf'),item(undefined,'sword')],effects:[],prototypeToken:{name:'Hero'}}});

test('imports use bundled themed icons while sync keeps custom Foundry artwork',async()=>{
 const incoming=payload();
 incoming.actor.items=[
  {type:'weapon',name:'Halberd',system:{type:{value:'martialM',baseItem:'halberd'}},flags:{[MODULE]:{key:'weapon'}}},
  {type:'equipment',name:'Scale Mail',system:{type:{value:'medium'}},flags:{[MODULE]:{key:'armor'}}},
  {type:'spell',name:'Fireball',flags:{[MODULE]:{key:'spell'}}},
  {type:'feat',name:'Rage',flags:{[MODULE]:{key:'rage'}}}
 ];
 const path='modules/heroes-on-tap/icons/';
 const fresh=planSync(null,incoming,'https://heroes.example');
 assert.deepEqual(fresh.create.map(entry=>entry.img),['halberd','chest-armor','fireball','enrage'].map(name=>path+name+'.svg'));
 await Promise.all(fresh.create.map(entry=>access(new URL('../heroes-on-tap/icons/'+entry.img.slice(path.length),import.meta.url))));
 const existing={items:[
  {...incoming.actor.items[0],_id:'customHalberd',img:'worlds/example/custom-halberd.webp'},
  {...incoming.actor.items[1],_id:'genericArmor',img:'icons/svg/shield.svg'}
 ]};
 const refreshed=planSync(existing,incoming,'https://heroes.example');
 assert.equal(refreshed.update[0].img,undefined);
 assert.equal(refreshed.update[1].img,path+'chest-armor.svg');
});

test('repeat sync preserves IDs and play state and removes only managed items',()=>{
 const incoming=payload();
 const existing={system:{attributes:{hp:{value:4}},details:{race:'existingRace'}},flags:{[MODULE]:{link:{slots:['spell1','spell2']}}},items:[item('existingRace','race','Elf'),item('existingSword','sword'),item('obsolete','old'),{_id:'local',name:'Local item'}]};
 const original=structuredClone({incoming,existing});
 const plan=planSync(existing,incoming,'https://heroes.example');
 assert.equal(plan.create.length,0);assert.deepEqual(plan.update.map(i=>i._id),['existingRace','existingSword']);
 assert.deepEqual(plan.remove,['obsolete']);assert.equal(plan.actor['system.details.race'],'existingRace');
 assert.equal(plan.actor['system.attributes.hp.max'],30);assert.equal(plan.actor['system.abilities.str.value'],16);
 for(const field of ['system.attributes.hp.value','system.currency.gp','system.spells.spell1.value','prototypeToken.name','effects'])assert.ok(!(field in plan.actor));
 assert.equal(plan.actor['system.spells.spell1.override'],3);assert.equal(plan.actor['system.spells.spell2.override'],null);
 for(const patch of plan.update){assert.ok(!('system.quantity' in patch));assert.ok(!('system.equipped' in patch));}
 assert.deepEqual({incoming,existing},original);
});

test('new items retain initial quantities and removed origins clear the actor reference',()=>{
 const incoming=payload();incoming.actor.items=[item(undefined,'new')];delete incoming.actor.system.details.race;
 const existing={system:{details:{race:'oldRace'}},items:[item('oldRace','race')]};
 const plan=planSync(existing,incoming,'https://heroes.example');
 assert.equal(plan.create[0].system.quantity,3);assert.equal(plan.actor['system.details.race'],null);assert.deepEqual(plan.remove,['oldRace']);
 assert.deepEqual(plan.actor['flags.'+MODULE+'.link'],{server:'https://heroes.example',id:'hero',revision:2,slots:['spell1']});
});
