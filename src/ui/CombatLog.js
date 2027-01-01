// Formatowanie wpisów jest niezależne od silnika i Phasera, dzięki czemu
// można testować wyświetlane liczby i kolory bez uruchamiania gry.
import {RARITIES,itemDefinition} from '../items/ItemCatalog.js';
export const LOG_COLORS=Object.freeze({
  normal:'#fff0df',physical:'#ced6e2',magic:'#94caff',fire:'#ff8a80',thunder:'#ffe46b',poison:'#a5ed78',
  muted:'#d4d0c8',heal:'#a7eea0',avoid:'#9fdcff'
});
const C=LOG_COLORS;
const value=(text,color=C.normal)=>({text:String(text),color});
const numberColor=(type,skillId)=>{
  if(skillId==='fireball'||skillId==='fire_rain')return C.fire;
  if(skillId==='thunder')return C.thunder;
  if(skillId==='poison_arrow'||skillId==='poison_strike')return C.poison;
  return type==='physical'?C.physical:type==='magic'?C.magic:C.normal;
};

export function combatLogLines(entry){
  const lines=[];
  const line=(parts,bold=false)=>lines.push({
    parts:typeof parts==='string'?[value(parts)]:parts,bold
  });
  const amount=(prefix,n,suffix='',color=C.normal,bold=false)=>
    line([value(prefix),value(n,color),value(suffix)],bold);
  if(entry.type==='system'){
    if(entry.effect==='loot'){
      const d=itemDefinition(entry.itemId);
      line([value('Zdobyto: '),value((d?.name??entry.itemId)+(entry.quantity>1?' ×'+entry.quantity:''),RARITIES[d?.rarity]?.text??C.normal)],true);
    }else if(entry.effect==='poison'){
      amount(entry.target+' otrzymuje ',entry.damage,' obrażeń od trucizny.',C.poison);
    }else line(entry.text);
    return lines;
  }
  line(entry.attacker+' ('+entry.attackerHP+'%) → '+entry.target,true);
  if(entry.skill){
    const cost=entry.skillCost?' · −'+entry.skillCost+' '+(entry.skillResource==='mana'?'many':'energii'):'';
    line(entry.skill+cost,true);
  }
  if(entry.dodge){
    line([value('Unik!',C.avoid)],true);
    return lines;
  }

  const attackLine=(part,label,type)=>{
    const base=part.baseDamage??part.raw;
    if(entry.skill){
      line([value(label+': '),value(base,numberColor(type)),value(' + '),
        value(part.skillBonus??0,numberColor(type,entry.skillId)),value(' = '),value(part.raw,type==='magic'?C.magic:C.normal)]);
    }else amount(label+': ',part.raw,'',numberColor(type));
    if(part.crit){
      amount('Krytyk ×'+Number(part.multiplier.toFixed(2))+': ',part.afterCrit??Math.round(part.raw*part.multiplier),'',type==='magic'?C.magic:C.normal,true);
    }
  };
  if(entry.parts){
    for(const part of entry.parts)attackLine(part,part.type==='magic'?'Magiczny':'Fizyczny',part.type);
    amount(entry.crit?'Łącznie po krytyku: ':'Łącznie: ',entry.afterCrit??entry.raw);
  }else{
    attackLine(entry,entry.skill?'Atak':entry.magic?'Atak magiczny':'Atak fizyczny',entry.magic?'magic':'physical');
  }
  if(entry.reduction)amount((entry.parts?'Pancerze':entry.magic?'Pancerz magiczny':'Pancerz')+': −',entry.reduction,'',C.muted);
  if(entry.blocked)amount('Blok: −',entry.blockReduction,' obrażeń',C.muted);
  if(entry.absorbed)amount('Tarcza ochronna: −',entry.absorbed,' obrażeń',C.muted);
  if(entry.overkill)amount('Nadmiar obrażeń: ',entry.overkill,'',C.muted);
  amount('Zadano ',entry.damage,' obrażeń · HP: '+entry.targetHP+'%',entry.magic&&!entry.parts?C.magic:C.normal,true);
  if(entry.healed)amount('Tarcza: +',entry.healed,' HP',C.heal,true);
  return lines;
}
