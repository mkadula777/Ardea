import PlayerStats from '../player/PlayerStats.js';
import {ITEMS, itemDefinition, requirementError, STARTER_ITEMS, MAIN_WEAPON_SLOT, SUPPORT_SLOT, supportCompatible} from './ItemCatalog.js';

export const BAG_SIZE=36, BAG_COUNT=2;
const ok=(message='',extra={})=>({ok:true,message,...extra});
const fail=message=>({ok:false,message});
const validCell=(page,index)=>Number.isInteger(page)&&page>=0&&page<BAG_COUNT&&Number.isInteger(index)&&index>=0&&index<BAG_SIZE;
const cloneEntry=e=>e?{id:e.id,quantity:e.quantity}:null;
const slotKeys=['helmet','necklace','ring','armor','boots','weaponLeft','weaponRight','blessing'];
const emptyPages=()=>Array.from({length:BAG_COUNT},()=>Array(BAG_SIZE).fill(null));

export default class InventorySystem {
  constructor(character,{starter=false}={}){
    this.character=character;
    // Jedno źródło danych dla obu toreb i całej postaci.
    this.pages=Array.isArray(character.inventory)&&character.inventory.length===BAG_COUNT&&
      character.inventory.every(p=>Array.isArray(p)&&p.length===BAG_SIZE)?character.inventory:emptyPages();
    character.inventory=this.pages;
    character.equipment??=Object.fromEntries(slotKeys.map(k=>[k,null]));
    for(const k of slotKeys)character.equipment[k]??=null;
    if(starter)for(const e of STARTER_ITEMS)this.add(e.id,e.quantity);
    this.recalculate();
  }
  get equipment(){return this.character.equipment;}
  at(page,index){return validCell(page,index)?this.pages[page][index]:null;}
  firstFree(pages=this.pages,onlyPage=null){
    for(let page=0;page<BAG_COUNT;page++){
      if(onlyPage!==null&&page!==onlyPage)continue;
      const index=pages[page].findIndex(x=>!x);
      if(index!==-1)return {page,index};
    }
    return null;
  }
  freeSlots(){return this.pages.reduce((n,page)=>n+page.filter(e=>!e).length,0);}
  remove(page,index){
    const e=this.at(page,index);if(!e||!itemDefinition(e))return fail('Brak przedmiotu.');
    this.pages[page][index]=null;return ok('Usunięto: '+itemDefinition(e).name+'.',{entry:cloneEntry(e)});
  }
  snapshot(){return this.pages.map(page=>page.map(cloneEntry));}
  commitPages(next){
    // Nie wymieniamy tablic, bo panel UI trzyma referencję do obu stron.
    for(let p=0;p<BAG_COUNT;p++)for(let i=0;i<BAG_SIZE;i++)this.pages[p][i]=next[p][i];
  }
  add(id,quantity=1){
    const d=ITEMS[id];
    if(!d||!Number.isInteger(quantity)||quantity<1)return fail('Nieprawidłowy przedmiot.');
    const next=this.snapshot();let remaining=quantity,first=null;
    for(let p=0;p<BAG_COUNT&&remaining>0;p++)for(let i=0;i<BAG_SIZE&&remaining>0;i++){
      const e=next[p][i];if(e?.id!==id||e.quantity>=d.stackMax)continue;
      const n=Math.min(remaining,d.stackMax-e.quantity);e.quantity+=n;remaining-=n;first??={page:p,index:i};
    }
    while(remaining>0){
      const f=this.firstFree(next);if(!f)return fail('Brak miejsca w torbie.');
      const n=Math.min(remaining,d.stackMax);next[f.page][f.index]={id,quantity:n};remaining-=n;first??=f;
    }
    this.commitPages(next);return ok('',{added:quantity,...first});
  }
  move(fromPage,fromIndex,toPage,toIndex){
    if(!validCell(fromPage,fromIndex)||!validCell(toPage,toIndex))return fail('Nieprawidłowy slot.');
    if(fromPage===toPage&&fromIndex===toIndex)return ok();
    const a=this.at(fromPage,fromIndex),b=this.at(toPage,toIndex),d=itemDefinition(a);
    if(!a||!d)return fail('Brak przedmiotu.');
    if(b?.id===a.id&&d.stackMax>1){
      const n=Math.min(a.quantity,d.stackMax-b.quantity);
      if(n<=0)return fail('Stos jest pełny.');
      b.quantity+=n;a.quantity-=n;
      if(a.quantity===0)this.pages[fromPage][fromIndex]=null;
    }else{
      this.pages[toPage][toIndex]=a;this.pages[fromPage][fromIndex]=b??null;
    }
    return ok();
  }
  moveToPage(fromPage,fromIndex,toPage){
    if(!validCell(fromPage,fromIndex)||!Number.isInteger(toPage)||toPage<0||toPage>=BAG_COUNT)return fail('Nieprawidłowa torba.');
    if(fromPage===toPage)return ok();
    const a=this.at(fromPage,fromIndex),d=itemDefinition(a);if(!a||!d)return fail('Brak przedmiotu.');
    // Przeniesienie całego stosu do drugiej torby bez utraty części.
    const next=this.snapshot();let remaining=a.quantity;
    for(const b of next[toPage]){
      if(b?.id===a.id&&b.quantity<d.stackMax){const n=Math.min(remaining,d.stackMax-b.quantity);b.quantity+=n;remaining-=n;if(!remaining)break;}
    }
    if(remaining){const f=this.firstFree(next,toPage);if(!f)return fail('Druga torba jest pełna.');next[toPage][f.index]={id:a.id,quantity:remaining};}
    next[fromPage][fromIndex]=null;this.commitPages(next);return ok('Przeniesiono do torby '+(toPage+1)+'.');
  }
  equip(page,index){
    const entry=this.at(page,index),d=itemDefinition(entry);
    if(!entry||!d?.slot||!slotKeys.includes(d.slot))return fail('Tego przedmiotu nie można założyć.');
    const req=requirementError(this.character,d);if(req)return fail(req);
    // Wymiana jest atomowa: najpierw planujemy wolne miejsca także przy
    // zdejmowaniu drugiej ręki lub broni dwuręcznej. Bez utraty itemów.
    const next=this.snapshot();next[page][index]=null;
    const eq={...this.equipment};
    const displaced=[];
    if(d.slot===SUPPORT_SLOT&&!supportCompatible(itemDefinition(eq[MAIN_WEAPON_SLOT]),d))
      return fail('Obecna broń główna nie pozwala założyć tego wyposażenia pomocniczego.');
    if(eq[d.slot])displaced.push(eq[d.slot]);
    if(d.slot===MAIN_WEAPON_SLOT&&eq[SUPPORT_SLOT]&&!supportCompatible(d,itemDefinition(eq[SUPPORT_SLOT]))){
      displaced.push(eq[SUPPORT_SLOT]);eq[SUPPORT_SLOT]=null;
    }
    eq[d.slot]=cloneEntry(entry);
    for(const old of displaced){
      const f=!next[page][index]?{page,index}:this.firstFree(next);
      if(!f)return fail('Brak miejsca na zdejmowane wyposażenie.');
      next[f.page][f.index]=cloneEntry(old);
    }
    this.commitPages(next);Object.assign(this.equipment,eq);
    this.recalculate();return ok('Założono: '+d.name+'.');
  }
  unequip(key,target=null){
    if(!slotKeys.includes(key))return fail('Nieprawidłowy slot.');
    const entry=this.equipment[key],d=itemDefinition(entry);if(!d)return fail('Brak przedmiotu.');
    const f=target??this.firstFree();
    if(!f||!validCell(f.page,f.index)||this.at(f.page,f.index))return fail('Brak wolnego miejsca w torbie.');
    this.pages[f.page][f.index]=cloneEntry(entry);this.equipment[key]=null;
    this.recalculate();return ok('Zdjęto: '+d.name+'.');
  }
  use(page,index){
    const entry=this.at(page,index),d=itemDefinition(entry);
    if(!d?.heal)return fail('Tego przedmiotu nie można użyć.');
    const req=requirementError(this.character,d);if(req)return fail(req);
    const hp=this.character.resources.hp;
    if(hp.current<=0)return fail('Nie można użyć mikstury po śmierci.');
    const amount=Math.min(d.heal,hp.max-hp.current);
    if(amount<=0)return fail('Masz pełne punkty życia.');
    PlayerStats.changeResource(this.character,'hp',amount);
    entry.quantity--;if(entry.quantity===0)this.pages[page][index]=null;
    return ok('Odzyskano '+amount+' HP.',{healed:amount});
  }
  activate(page,index){
    const def=itemDefinition(this.at(page,index));
    if(!def)return fail('Brak przedmiotu.');
    return def.heal?this.use(page,index):this.equip(page,index);
  }
  recalculate(){
    // Od zera, żeby zmiana przedmiotu nie naliczała bonusu drugi raz.
    const bonuses={};
    for(const e of Object.values(this.equipment)){
      const d=itemDefinition(e);
      if(!d)continue;
      for(const [key,value] of Object.entries(d.bonuses)){
        if(Number.isFinite(value))bonuses[key]=(bonuses[key]??0)+value;
      }
    }
    this.character.equipmentBonuses=bonuses;
    // PlayerStats zachowuje bieżące zasoby i ogranicza je do nowego maksimum.
    // Samo zakładanie/zdejmowanie nie leczy i nie odnawia many ani energii.
    PlayerStats.updateResources(this.character);
  }
}
