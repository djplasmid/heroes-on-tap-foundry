export const MODULE='heroes-on-tap';
const key=item=>item.flags?.[MODULE]?.key;
const iconPath='modules/'+MODULE+'/icons/';
const genericArtwork=new Set(['icons/svg/item-bag.svg','icons/svg/mystery-man.svg','icons/svg/sword.svg',
 'icons/svg/shield.svg','icons/svg/aura.svg','icons/svg/book.svg','icons/svg/star.svg']);

function themedArt(item) {
 const name=item.name || '';
 const kind=item.system?.type?.value;
 if (item.type==='weapon') {
  const weapon=item.system?.type?.baseItem || name;
  if (kind==='natural' || /unarmed/i.test(name)) return 'fist';
  if (/halberd|glaive|pike/i.test(weapon)) return 'halberd';
  if (/axe/i.test(weapon)) return 'battle-axe';
  if (/bow/i.test(weapon) || /R$/.test(kind || '')) return 'bow-arrow';
  return 'broadsword';
 }
 if (item.type==='equipment') {
  if (kind==='shield') return 'checked-shield';
  if (kind==='light') return 'leather-armor';
  if (['medium','heavy'].includes(kind)) return 'chest-armor';
 }
 if (item.type==='spell') {
  if (/fire|flame|burn/i.test(name)) return 'fireball';
  if (/ice|frost|cold|snow/i.test(name)) return 'snowflake-2';
  return 'spell-book';
 }
 if (item.type==='class' || item.type==='subclass' || item.type==='feat') {
  if (/rage|reckless|barbarian/i.test(name)) return 'enrage';
  if (/world tree|branches of the tree|vitality of the tree/i.test(name)) return 'tree-face';
  if (/movement|adrenaline rush|step of the wind/i.test(name)) return 'sprint';
  if (/defen[cs]e|ward|endurance/i.test(name)) return 'checked-shield';
  if (/spell|magic|arcane/i.test(name)) return 'magic-swirl';
  return 'crossed-swords';
 }
 if (item.type==='loot' || item.type==='background') return 'backpack';
}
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
  const icon=themedArt(item);
  const custom=previous?.img && !genericArtwork.has(previous.img) && !previous.img.startsWith(iconPath);
  if(custom) delete item.img;
  else if(icon && (!item.img || genericArtwork.has(item.img) || item.img.startsWith(iconPath))) {
   item.img=iconPath+icon+'.svg';
  }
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
