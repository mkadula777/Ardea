import {itemDefinition} from './ItemCatalog.js';
import {monsterRank} from '../monsters/MonsterRanks.js';

export const LOOT_TIMEOUT_MS=20000;
export const RARITY_ORDER=Object.freeze(['common','unique','epic','legendary']);
export function highestRarity(entries){
  let rank=0;
  for(const entry of entries??[])rank=Math.max(rank,RARITY_ORDER.indexOf(itemDefinition(entry)?.rarity));
  return RARITY_ORDER[rank];
}
export function lootRollCount(size,random=Math.random){
  if(!Number.isInteger(size)||size<1||size>6)throw new Error('Drużyna łupów: 1–6 osób.');
  return 1+(size>=3&&random()<(size>=5?.66:.33)?1:0);
}
// Jedno losowanie = jeden przebieg istniejącej tabeli. Nie zmieniamy szans
// wpisów ani nie gwarantujemy dropu. Drugi przebieg jest niezależny.
export function rollLoot(table,size=1,random=Math.random){
  const entries=[];
  const rounds=lootRollCount(size,random);
  for(let n=0;n<rounds;n++)for(const e of table??[]){
    if(!itemDefinition(e)||!Number.isSafeInteger(e.quantity)||e.quantity<1||
      !Number.isFinite(e.chance)||e.chance<=0||e.chance>100)continue;
    if(random()*100<e.chance)entries.push({id:e.id,quantity:e.quantity});
  }
  return entries;
}
const draw=(ids,random)=>ids.length===1?ids[0]:ids[Math.min(ids.length-1,Math.max(0,Math.floor(random()*ids.length)))];
// Serwer przekazuje zamrożoną listę uczestników uprawnionych do podziału,
// włącznie z poległymi. Klient nie przesyła listy, szans ani zwycięzcy.
export class LootVote{
  constructor(entries,eligible,rank,now,random=Math.random){
    if(!eligible.length||eligible.length>6||new Set(eligible).size!==eligible.length)throw new Error('Niepoprawna drużyna łupów.');
    this.eligible=[...eligible];this.random=random;this.deadline=now+LOOT_TIMEOUT_MS;
    this.entries=entries.map((e,index)=>({index,id:e.id,quantity:e.quantity,votes:new Map(),winner:null}));
    this.voting=monsterRank(rank).vote&&eligible.length>1&&entries.length>0;
    this.confirmed=new Set();
    this.resolve(now);
  }
  vote(id,index,wants,now){
    if(!this.voting||this.resolve(now)||!this.eligible.includes(id)||this.confirmed.has(id)||!Number.isInteger(index)||typeof wants!=='boolean')return false;
    const e=this.entries[index];
    if(!e)return false;
    // Ponowne kliknięcie tej samej decyzji przywraca brak głosu.
    if(e.votes.get(id)===wants)e.votes.delete(id);
    else e.votes.set(id,wants);
    return true;
  }
  confirm(id,now){
    if(!this.voting||this.resolve(now)||!this.eligible.includes(id)||this.confirmed.has(id))return false;
    this.confirmed.add(id);this.resolve(now);return true;
  }
  resolve(now){
    if(this.entries.every(e=>e.winner!==null))return true;
    if(this.voting&&now<this.deadline&&this.confirmed.size<this.eligible.length)return false;
    for(const e of this.entries){
      if(e.winner!==null)continue;
      // Brak głosu = CHCĘ. Kiedy wszyscy odmówili, losujemy ze wszystkich.
      const wants=this.eligible.filter(id=>e.votes.get(id)!==false);
      e.winner=draw(wants.length?wants:this.eligible,this.random);
    }
    return this.entries.every(e=>e.winner!==null);
  }
  view(id,now){
    if(!this.eligible.includes(id))return null;
    return {remainingMs:Math.max(0,this.deadline-now),confirmed:this.confirmed.has(id),
      confirmedCount:this.confirmed.size,eligibleCount:this.eligible.length,entries:this.entries.map(e=>({
      index:e.index,id:e.id,quantity:e.quantity,choice:e.votes.get(id)??null,winner:e.winner
    }))};
  }
}
// Nie częściowo: InventorySystem.add jest atomowy. Każdy stos pozostaje
// w kolejce lub trafia do torby w całości. Po terminie nie ma drugiej próby.
export class LootDelivery{
  constructor(id,entries,deadline,awarded=[],lost=[]){
    this.id=id;this.pending=entries.map(e=>({...e}));this.deadline=deadline;
    this.awarded=awarded.map(e=>({...e}));this.lost=lost.map(e=>({...e}));
  }
  process(inventory,now){
    const awarded=[],lost=[],waiting=[];
    for(const entry of this.pending){
      if(now>=this.deadline){lost.push(entry);continue;}
      if(inventory.add(entry.id,entry.quantity).ok)awarded.push(entry);
      else waiting.push(entry);
    }
    this.pending=waiting;this.awarded.push(...awarded);this.lost.push(...lost);
    return {awarded,lost,changed:!!(awarded.length||lost.length)};
  }
  view(now){return {id:this.id,awarded:this.awarded,pending:this.pending,lost:this.lost,
    remainingMs:this.pending.length?Math.max(0,this.deadline-now):0};}
}
