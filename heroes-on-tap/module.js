import {MODULE,planSync} from './sync.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const Dialog=()=>foundry.applications.api.DialogV2;
let busy=false;
const storageKey=()=>MODULE+':'+game.world.id+':'+game.user.id;
function storedConnection(store) {
 try { return JSON.parse(store.getItem(storageKey()) || 'null'); }
 catch { return null; }
}
function connection() {
 return storedConnection(sessionStorage) || storedConnection(localStorage);
}
function forgetConnection() {
 sessionStorage.removeItem(storageKey());
 localStorage.removeItem(storageKey());
}
async function connect(){
 const saved=connection();
 const remembered=Boolean(storedConnection(localStorage));
 const data=await Dialog().input({window:{title:'Connect Heroes on Tap'},content:`<p>In Heroes on Tap, open All characters → Connect Foundry and create a token for <strong>${esc(location.origin)}</strong>.</p><label>Heroes on Tap server URL<input name="server" type="url" required value="${esc(saved?.server||'')}"></label><label>Connection token<input name="token" type="password" ${saved?'placeholder="Use saved token"':'required'} autocomplete="off"></label><label><input name="remember" type="checkbox" ${remembered?'checked':''}> Remember this connection on this browser</label><p>Use Remember on a browser you trust. Disconnect Heroes clears the saved connection.</p>`,ok:{label:'Connect'}});
 if(!data)return;
 const url=new URL(data.server);
 if(url.username||url.password||url.search||url.hash||!['https:','http:'].includes(url.protocol))throw Error('Enter an HTTP(S) server URL without credentials, query, or fragment.');
 if(url.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Use HTTPS for a remote Heroes on Tap server.');
 const server=url.href.replace(/\/$/,'');
 const token=String(data.token || '').trim() || (saved?.server===server ? saved.token : '');
 if (!token) throw Error('Enter a connection token for this server.');
 const c={server,token};
 await request(c,'characters');
 const remember=data.remember===true || data.remember==='on';
 const store=remember?localStorage:sessionStorage;
 const other=remember?sessionStorage:localStorage;
 store.setItem(storageKey(),JSON.stringify(c));
 other.removeItem(storageKey());
 return c;
}
async function request(c,path){
 let response;
 try{response=await fetch(c.server+'/integrations/foundry/'+path,{headers:{Authorization:'Bearer '+c.token},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});}catch{throw Error('Could not reach Heroes on Tap. Check the server URL, HTTPS, and the Foundry address used when creating this token.');}
 const data=await response.json().catch(()=>{throw Error('Server returned an unexpected response. Check reverse-proxy authentication rules.');});
 if(!response.ok)throw Error(data.error||'Import request failed.');return data;
}
function linkedActor(c,id){
 const matches=game.actors.filter(a=>{const link=a.getFlag(MODULE,'link');return link?.server===c.server&&link.id===id;});
 if(matches.length>1)throw Error('Multiple linked actors found. Resolve the duplicate links first.');
 return matches[0];
}
async function sync(c,id,target,{bulk=false,snapshot=target?.toObject()}={}){
 if(linkedActor(c,id)!==target)throw Error('The linked actor changed. Reopen the importer and retry.');
 if(target&&!target.isOwner)throw Error('You need Owner permission on this actor.');
 const payload=await request(c,'characters/'+encodeURIComponent(id));
 if(linkedActor(c,id)!==target)throw Error('The linked actor changed during import. Retry from the importer.');
 if(!target){
  if(!game.user.can('ACTOR_CREATE'))throw Error('Ask your GM to allow Create Actor, or have the GM import and assign the character first.');
  const data=payload.actor;delete data._stats;
  data.flags={[MODULE]:{link:{server:c.server,id,revision:payload.revision,slots:Object.keys(data.system.spells)}}};
  data.ownership={default:0,[game.user.id]:3};
  const actor=await Actor.create(data,{keepId:true,keepEmbeddedIds:true});
  if(!actor)throw Error('Foundry did not create the actor.');
  if(bulk)return;
  await actor.sheet.render({force:true});
  ui.notifications.info('Character imported from Heroes on Tap.');return;
 }

 const plan=planSync(snapshot,payload,c.server);
 const confirmed=bulk||await Dialog().confirm({window:{title:'Update '+target.name},content:`<p>Update character details, abilities, proficiencies, maximum HP, and maximum spell slots.</p><p>Imported items: ${plan.create.length} added, ${plan.update.length} updated, ${plan.remove.length} removed.</p><p>Current HP, spent slots, currency, existing item quantities and equipment state, effects, and Foundry-only items are preserved. Imported descriptions and attack definitions are refreshed.</p><p>A local JSON backup will be downloaded before changes begin.</p>`,rejectClose:false});
 if(!confirmed)return;
 if(JSON.stringify(target.toObject())!==JSON.stringify(snapshot))throw Error('This actor changed while you reviewed the update. Open the importer again to review the latest changes.');
 if(!bulk)downloadBackup(snapshot,'heroes-backup-'+target.id+'-'+Date.now()+'.json');
 // Foundry document operations are not transactional; publish the revision last.
 const revision=plan.actor['flags.'+MODULE+'.link'];delete plan.actor['flags.'+MODULE+'.link'];
 try{
  if(plan.create.length)await target.createEmbeddedDocuments('Item',plan.create,{keepId:true});
  if(plan.update.length)await target.updateEmbeddedDocuments('Item',plan.update);
  await target.update(plan.actor);
  if(plan.remove.length)await target.deleteEmbeddedDocuments('Item',plan.remove);
  await target.setFlag(MODULE,'link',revision);
 }catch(e){throw Error('Update stopped: '+e.message+'. Some changes may have applied. Retry the update or restore the downloaded backup.');}
 if(!bulk)ui.notifications.info('Character updated from Heroes on Tap.');
}
function downloadBackup(data,filename){
 const blob=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=blob;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(blob),10000);
}
async function syncCampaign(connection,campaign,characters){
 const ready=[],skipped=[];
 for(const character of characters.filter(c=>c.campaignId===campaign.id)){
  try{
   const target=linkedActor(connection,character.id);
   if(target?!target.isOwner:!game.user.can('ACTOR_CREATE')){
    throw Error(target?'Owner permission required':'Create Actor permission required');
   }
   ready.push({character,target,snapshot:target?.toObject()});
  }catch(error){skipped.push(character.name+' · '+error.message);}
 }
 const list=entries=>'<ul>'+entries.map(text=>'<li>'+esc(text)+'</li>').join('')+'</ul>';
 const content='<p>'+esc(campaign.name)+'</p>'+
  list(ready.map(({character,target})=>(target?'Update ':'Create ')+character.name))+
  (skipped.length?'<p>Skipped</p>'+list(skipped):'')+
  '<p>Updates can remove items previously imported from Heroes. A single JSON file containing the original actors downloads before updates begin.</p>';
 if(!ready.length){
  await Dialog().prompt({window:{title:'No actors to import'},content,rejectClose:false});
  return;
 }
 if(!await Dialog().confirm({window:{title:'Import campaign'},content,rejectClose:false}))return;
 const backups=ready.flatMap(({snapshot})=>snapshot?[snapshot]:[]);
 if(backups.length)downloadBackup(backups,'heroes-campaign-backup-'+Date.now()+'.json');
 let created=0,updated=0;
 const failed=[];
 for(const {character,target,snapshot} of ready){
  try{
   await sync(connection,character.id,target,{bulk:true,snapshot});
   if(target)updated++;else created++;
  }catch(error){failed.push(character.name+' · '+error.message);}
 }
 await Dialog().prompt({
  window:{title:'Campaign import results'},
  content:`<p>${created} created, ${updated} updated, ${skipped.length} skipped, ${failed.length} failed.</p>`+
   (skipped.length?'<p>Skipped</p>'+list(skipped):'')+
   (failed.length?'<p>Failed</p>'+list(failed):''),
  rejectClose:false
 });
}
async function open(){
 if(busy)return;
 busy=true;
 try{
  if(game.system.id!=='dnd5e'||game.system.version!=='6.1.2'||Number(game.release.generation)!==14)throw Error('This release targets Foundry V14 with D&D 5e 6.1.2.');
  const c=connection()||await connect();if(!c)return;
  const {characters,campaigns=[]}=await request(c,'characters');
  if(!characters.length){ui.notifications.info('No characters available. You must own a character or be its campaign DM in Heroes on Tap.');return;}
  const campaignOptions=campaigns.map(c=>`<option value="campaign:${esc(c.id)}">${esc(c.name)} · ${characters.filter(character=>character.campaignId===c.id).length} characters</option>`).join('');
  const characterOptions=characters.map(c=>`<option value="character:${esc(c.id)}">${esc(c.name)} · Level ${esc(c.level)}</option>`).join('');
  const choice=await Dialog().input({window:{title:'Heroes on Tap'},content:`<label>Import from Heroes<select name="id"><optgroup label="Individual characters">${characterOptions}</optgroup>${campaignOptions?'<optgroup label="Campaigns">'+campaignOptions+'</optgroup>':''}</select></label>`,ok:{label:'Continue'}});
  if(!choice)return;
  const separator=choice.id.indexOf(':');
  const id=choice.id.slice(separator+1);
  if(choice.id.startsWith('campaign:')){
   const campaign=campaigns.find(c=>c.id===id);
   if(campaign)await syncCampaign(c,campaign,characters);
  }else await sync(c,id,linkedActor(c,id));
 }catch(e){ui.notifications.error(e.message);}finally{busy=false;}
}
Hooks.once('ready',()=>{
 game.modules.get(MODULE).api={open,connect:async()=>{try{await connect();}catch(e){ui.notifications.error(e.message);}},disconnect:()=>{forgetConnection();ui.notifications.info('Heroes on Tap disconnected in this browser.');}};
});
Hooks.on('renderActorDirectory',(app,html)=>{
 const root=html instanceof HTMLElement?html:html[0];if(!root||root.querySelector('[data-heroes-import]'))return;
 const bar=document.createElement('div');bar.className='header-actions action-buttons flexrow';
 for(const [label,action] of [['Heroes on Tap',open],['Disconnect Heroes',()=>game.modules.get(MODULE).api.disconnect()]]){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.heroesImport='';b.onclick=action;bar.append(b);
 }
 (root.querySelector('.directory-header')||root).prepend(bar);
});
