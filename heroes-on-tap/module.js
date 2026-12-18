import {MODULE,planSync} from './sync.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const Dialog=()=>foundry.applications.api.DialogV2;
let busy=false;
const storageKey=()=>MODULE+':'+game.world.id+':'+game.user.id;
function connection(){try{return JSON.parse(sessionStorage.getItem(storageKey())||'null');}catch{return null;}}
async function connect(){
 const saved=connection();
 const data=await Dialog().input({window:{title:'Connect Heroes on Tap'},content:`<p>In Heroes on Tap, open All characters → Connect Foundry and create a token for <strong>${esc(location.origin)}</strong>.</p><label>Heroes on Tap server URL<input name="server" type="url" required value="${esc(saved?.server||'')}"></label><label>Connection token<input name="token" type="password" required autocomplete="off"></label><p>The token stays in this browser tab until you disconnect or close the tab.</p>`,ok:{label:'Connect'}});
 if(!data)return;
 const url=new URL(data.server);
 if(url.username||url.password||url.search||url.hash||!['https:','http:'].includes(url.protocol))throw Error('Enter an HTTP(S) server URL without credentials, query, or fragment.');
 if(url.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Use HTTPS for a remote Heroes on Tap server.');
 const c={server:url.href.replace(/\/$/,''),token:String(data.token).trim()};
 await request(c,'characters');sessionStorage.setItem(storageKey(),JSON.stringify(c));return c;
}
async function request(c,path){
 let response;
 try{response=await fetch(c.server+'/integrations/foundry/'+path,{headers:{Authorization:'Bearer '+c.token},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});}catch{throw Error('Could not reach Heroes on Tap. Check the server URL, HTTPS, and the Foundry address used when creating this token.');}
 const data=await response.json().catch(()=>{throw Error('Server returned an unexpected response. Check reverse-proxy authentication rules.');});
 if(!response.ok)throw Error(data.error||'Import request failed.');return data;
}
async function sync(c,id,target){
 if(target&&!target.isOwner)throw Error('You need Owner permission on this actor.');
 const payload=await request(c,'characters/'+encodeURIComponent(id));
 if(!target){
  if(!game.user.can('ACTOR_CREATE'))throw Error('Ask your GM to allow Create Actor, or have the GM import and assign the character first.');
  const data=payload.actor;delete data._stats;
  data.flags={[MODULE]:{link:{server:c.server,id,revision:payload.revision,slots:Object.keys(data.system.spells)}}};
  data.ownership={default:0,[game.user.id]:3};
  const actor=await Actor.create(data,{keepId:true,keepEmbeddedIds:true});await actor.sheet.render({force:true});
  ui.notifications.info('Character imported from Heroes on Tap.');return;
 }
 const snapshot=target.toObject();
 const plan=planSync(snapshot,payload,c.server);
 const confirmed=await Dialog().confirm({window:{title:'Update '+target.name},content:`<p>Update character details, abilities, proficiencies, maximum HP, and maximum spell slots.</p><p>Imported items: ${plan.create.length} added, ${plan.update.length} updated, ${plan.remove.length} removed.</p><p>Current HP, spent slots, currency, existing item quantities and equipment state, effects, and Foundry-only items are preserved. Imported descriptions and attack definitions are refreshed.</p><p>A local JSON backup will be downloaded before changes begin.</p>`,rejectClose:false});
 if(!confirmed)return;
 if(JSON.stringify(target.toObject())!==JSON.stringify(snapshot))throw Error('This actor changed while you reviewed the update. Open the importer again to review the latest changes.');
 const blob=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=blob;a.download='heroes-backup-'+target.id+'-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(blob),10000);
 // Foundry document operations are not transactional; publish the revision last.
 const revision=plan.actor['flags.'+MODULE+'.link'];delete plan.actor['flags.'+MODULE+'.link'];
 try{
  if(plan.create.length)await target.createEmbeddedDocuments('Item',plan.create,{keepId:true});
  if(plan.update.length)await target.updateEmbeddedDocuments('Item',plan.update);
  await target.update(plan.actor);
  if(plan.remove.length)await target.deleteEmbeddedDocuments('Item',plan.remove);
  await target.setFlag(MODULE,'link',revision);
 }catch(e){throw Error('Update stopped: '+e.message+'. Some changes may have applied. Retry the update or restore the downloaded backup.');}
 ui.notifications.info('Character updated from Heroes on Tap.');
}
async function open(){
 if(busy)return;
 busy=true;
 try{
  if(game.system.id!=='dnd5e'||game.system.version!=='6.1.2'||Number(game.release.generation)!==14)throw Error('This release targets Foundry V14 with D&D 5e 6.1.2.');
  const c=connection()||await connect();if(!c)return;
  const {characters}=await request(c,'characters');
  if(!characters.length){ui.notifications.info('No characters available. You must own a character or be its campaign DM in Heroes on Tap.');return;}
  const choice=await Dialog().input({window:{title:'Heroes on Tap'},content:`<p>Import or update a linked character. Changes flow only into Foundry.</p><label>Character<select name="id">${characters.map(c=>`<option value="${esc(c.id)}">${esc(c.name)} · Level ${esc(c.level)}</option>`).join('')}</select></label>`,ok:{label:'Continue'}});
  if(!choice)return;
  const linked=game.actors.filter(a=>{const l=a.getFlag(MODULE,'link');return l?.server===c.server&&l.id===choice.id;});
  if(linked.length>1)throw Error('Multiple linked actors found. Remove the extra actor’s Heroes on Tap link before updating.');
  await sync(c,choice.id,linked[0]);
 }catch(e){ui.notifications.error(e.message);}finally{busy=false;}
}
Hooks.once('ready',()=>{
 game.modules.get(MODULE).api={open,connect:async()=>{try{await connect();}catch(e){ui.notifications.error(e.message);}},disconnect:()=>{sessionStorage.removeItem(storageKey());ui.notifications.info('Heroes on Tap disconnected in this tab.');}};
});
Hooks.on('renderActorDirectory',(app,html)=>{
 const root=html instanceof HTMLElement?html:html[0];if(!root||root.querySelector('[data-heroes-import]'))return;
 const bar=document.createElement('div');bar.className='header-actions action-buttons flexrow';
 for(const [label,action] of [['Heroes on Tap',open],['Disconnect Heroes',()=>game.modules.get(MODULE).api.disconnect()]]){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.heroesImport='';b.onclick=action;bar.append(b);
 }
 (root.querySelector('.directory-header')||root).prepend(bar);
});
