export const MODULE='heroes-on-tap';
const key=item=>item.flags?.[MODULE]?.key;
function flatten(value,prefix='',result={}){
 for(const [k,v] of Object.entries(value)){const path=prefix?prefix+'.'+k:k;if(v&&typeof v==='object'&&!Array.isArray(v))flatten(v,path,result);else if(v!==undefined)result[path]=v;}
 return result;
}
export function planSync(existing,payload,server){
 const incoming=structuredClone(payload.actor);
 const link={server,id:payload.id,revision:payload.revision,slots:Object.keys(incoming.system.spells)};
 const currentItems=existing?.items||[];
 const managed=new Map(currentItems.filter(key).map(i=>[key(i),i]));
 const create=[],update=[],remove=[];
 const originIds={};
 for(const item of incoming.items){
  const previous=managed.get(key(item));
  if(previous){
   managed.delete(key(item));
   if(item._id)originIds[item._id]=previous._id;
   delete item._id;
   const patch=flatten(item);
   // Keep play-state and manual additions; patch only exported fields.
   for(const field of ['system.quantity','system.equipped','system.attunement'])delete patch[field];
   update.push({_id:previous._id,...patch});
  }else create.push(item);
 }
 for(const item of managed.values())remove.push(item._id);
 if(existing){
  delete incoming.system.attributes.hp.value;
  delete incoming.system.currency;
  for(const slot of Object.values(incoming.system.spells))delete slot.value;
  for(const slot of existing.flags?.[MODULE]?.link?.slots||[]){
   if(/^(spell[1-9]|pact)$/.test(slot)&&!incoming.system.spells[slot])incoming.system.spells[slot]={override:null};
  }
  for(const field of ['race','background']){
   if(incoming.system.details[field])incoming.system.details[field]=originIds[incoming.system.details[field]]||incoming.system.details[field];
   else if(existing.system?.details?.[field]&&remove.includes(existing.system.details[field]))incoming.system.details[field]=null;
  }
 }
 delete incoming.items;delete incoming.effects;delete incoming._stats;
 if(existing)delete incoming.prototypeToken;
 const actor=flatten(incoming);
 actor['flags.'+MODULE+'.link']=link;
 return {actor,create,update,remove};
}
