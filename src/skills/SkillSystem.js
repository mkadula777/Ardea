// Jedna baza umiejętności dla interfejsu gry, silnika walki i symulatora.
// Wartości startowe do balansowania. Punkty zdobyte od 15 lvl są wspólną
// pulą dla aktywnych i pasywnych w DANYM zestawie, nie pomiędzy zestawami.
export const SKILL_MIN_LEVEL = 15;
export const SKILL_MAX_RANK = 10;
const active = (id,name,short,profession,description,kind,config={}) =>
  Object.freeze({id,name,short,profession,description,kind,group:'active',...config});
const passive = (id,name,description,stat,perRank,professions=null) =>
  Object.freeze({id,name,description,stat,perRank,professions,group:'passive'});

export const ACTIVE_SKILLS = Object.freeze([
  active('power_strike','Potężne uderzenie','Uderz.','wojownik','Mocny atak fizyczny.','attack',{power:1.15}),
  active('crush','Miażdżący cios','Miażdż.','wojownik','Atak i osłabienie pancerza fizycznego na 2 ruchy celu.','attack',{power:.65,effect:'armorDown'}),
  active('stun_strike','Uderzenie ogłuszające','Ogłusz.','wojownik','Szansa na odebranie celu jednego ruchu. Bez ogłuszenia w dwóch kolejnych ruchach.','attack',{power:.6,effect:'stun'}),
  active('holy_strike','Święte uderzenie','Święte','paladyn','Atak z częścią fizyczną i magiczną.','attack',{power:.85,mixed:true}),
  active('protective_shield','Tarcza ochronna','Tarcza','paladyn','Na siebie lub sojusznika: przez 2 własne ruchy celu pochłania część trafienia i przywraca tyle samo HP.','shield'),
  active('heal','Uzdrowienie','Lecz.','paladyn','Przywraca HP sobie lub wybranemu sojusznikowi.','heal'),
  active('precise_shot','Precyzyjny strzał','Precyz.','lucznik','Atak obniża oba krytyki celu przez 2 jego ruchy.','attack',{power:.8,effect:'critDown'}),
  active('poison_arrow','Zatruta strzała','Trutka','lucznik','Atak i czasowe wzmocnienie trucizny.','attack',{power:.5,effect:'poison'}),
  active('volley','Salwa','Salwa','lucznik','Atakuje 2–4 wybrane cele. Cios na każdy cel ma 60% mocy.','attack',{power:.55,area:true,damageScale:.6}),
  active('fireball','Ognisty podmuch','Podmuch','mag','Duże dodatkowe obrażenia magiczne.','attack',{power:1.3}),
  active('fire_rain','Deszcz ognia','Deszcz','mag','Atakuje 2–4 wybrane cele. Cios na każdy cel ma 60% mocy.','attack',{power:.65,area:true,damageScale:.6}),
  active('thunder','Grom z nieba','Grom','mag','Losuje 50–150% bonusu obrażeń magicznych. Obniża SA celu przez 2 jego ruchy.','attack',{power:.85,effect:'slow',bonusRollMin:50,bonusRollMax:150}),
  active('double_cut','Podwójne cięcie','2 cięcia','skrytobojca','Dwa osobne trafienia w jednym ruchu.','attack',{power:.7,hits:2,baseFactor:.65}),
  active('poison_strike','Zatruty cios','Trutka','skrytobojca','Atak i czasowe wzmocnienie trucizny.','attack',{power:.5,effect:'poison'}),
  active('vital_strike','Cios witalny','Witalny','skrytobojca','Silny atak z dodatkową szansą i mocą krytyka.','attack',{power:.95,effect:'critical'}),
  active('recover','Odzyskanie zasobów','Odnowa',null,'Wydaje jeden ruch, odnawia część maksymalnej many lub energii. Raz na walkę.','recover'),
  active('taunt','Prowokacja','Prowok.',null,'Wymusza atak na prowokującego przez 2 własne ruchy celu. Do 4 celów.','taunt')
]);
export const PASSIVE_SKILLS = Object.freeze([
  passive('vitality','Witalność','Maksymalne HP','hp',(level)=>10+level*3),
  passive('reflex','Refleks','Szybkość ataku','attackSpeed',()=>.025),
  passive('agility','Zwinność','Szansa na unik','dodge',()=>1),
  passive('physical_precision','Precyzja fizyczna','Szansa na krytyk fizyczny','physicalCriticalChance',()=>1.25,['wojownik','paladyn','lucznik','skrytobojca']),
  passive('magical_precision','Precyzja magiczna','Szansa na krytyk magiczny','magicCriticalChance',()=>1.25,['mag','paladyn']),
  passive('physical_power','Siła krytyka fiz.','Moc krytyka fizycznego','physicalCriticalMultiplier',()=>.025,['wojownik','paladyn','lucznik','skrytobojca']),
  passive('magical_power','Siła krytyka mag.','Moc krytyka magicznego','magicCriticalMultiplier',()=>.025,['mag','paladyn']),
  passive('body','Hart ciała','Pancerz fizyczny','armor',(level)=>2+level),
  passive('spirit','Hart ducha','Pancerz magiczny','magicResistance',(level)=>2+level),
  passive('focus','Koncentracja','Maksymalna mana','mana',()=>6,['mag','paladyn']),
  passive('stamina','Kondycja','Maksymalna energia','energy',()=>4,['wojownik','lucznik','skrytobojca'])
]);
export const SKILL_DEFS=Object.freeze(Object.fromEntries([...ACTIVE_SKILLS,...PASSIVE_SKILLS].map(s=>[s.id,s])));
export const resourceFor=profession=>['mag','paladyn'].includes(profession)?'mana':'energy';
export function skillsFor(profession){
  const definitions=ACTIVE_SKILLS.filter(s=>!s.profession||s.profession===profession).map(s=>
    s.id==='recover'?{...s,name:resourceFor(profession)==='mana'?'Medytacja':'Odzyskanie sił',
      short:resourceFor(profession)==='mana'?'Medyt.':'Odnowa'}:s);
  return [...definitions,
    ...PASSIVE_SKILLS.filter(s=>!s.professions||s.professions.includes(profession))];
}
export function skillAllowed(character,def){
  return Boolean(character?.profession && def && (!def.profession||def.profession===character.profession) &&
    (!def.professions||def.professions.includes(character.profession)));
}

export function ensureBuilds(character){
  if(!Array.isArray(character.skillBuilds)||character.skillBuilds.length!==3){
    character.skillBuilds=[{name:'PvP solo',ranks:{...character.skills}},{name:'Grupowy',ranks:{}},{name:'PvE',ranks:{}}];
  }
  if(!Number.isInteger(character.activeSkillBuild)||character.activeSkillBuild<0||character.activeSkillBuild>2)character.activeSkillBuild=0;
  // Stary format character.skills zawsze wskazuje aktywny zestaw.
  character.skills=character.skillBuilds[character.activeSkillBuild].ranks;
  return character.skillBuilds;
}
export function activeRanks(character){
  if(!character?.profession||character.level<SKILL_MIN_LEVEL)return {};
  const ranks=ensureBuilds(character)[character.activeSkillBuild].ranks;
  const clean={};
  for(const [id,rank] of Object.entries(ranks)){
    if(skillAllowed(character,SKILL_DEFS[id])&&Number.isInteger(rank)&&rank>0)clean[id]=Math.min(SKILL_MAX_RANK,rank);
  }
  return clean;
}
export function remainingPoints(character,index=character.activeSkillBuild??0){
  const builds=ensureBuilds(character);
  const spent=Object.values(builds[index]?.ranks??{}).reduce((sum,r)=>sum+(Number.isInteger(r)&&r>0?r:0),0);
  return Math.max(0,(character.skillPoints??0)-spent);
}
export function learnSkill(character,id,index=character.activeSkillBuild??0){
  const def=SKILL_DEFS[id];
  if(character.level<SKILL_MIN_LEVEL||!skillAllowed(character,def)||!Number.isInteger(index)||index<0||index>=3)return false;
  const ranks=ensureBuilds(character)[index].ranks;
  if((ranks[id]??0)>=SKILL_MAX_RANK||remainingPoints(character,index)<1)return false;
  ranks[id]=(ranks[id]??0)+1;
  return true;
}
export function unlearnSkill(character,id,index=character.activeSkillBuild??0){
  const ranks=ensureBuilds(character)[index]?.ranks;
  if(!ranks||!ranks[id])return false;
  if(--ranks[id]===0)delete ranks[id];
  return true;
}
export function selectBuild(character,index){
  if(!Number.isInteger(index)||index<0||index>2)return false;
  ensureBuilds(character);
  character.activeSkillBuild=index;
  character.skills=character.skillBuilds[index].ranks;
  return true;
}
export function getPassiveBonuses(character){
  const bonuses={};
  for(const [id,rank] of Object.entries(activeRanks(character))){
    const d=SKILL_DEFS[id];
    if(d.group!=='passive')continue;
    bonuses[d.stat]=(bonuses[d.stat]??0)+d.perRank(character.level)*rank;
  }
  return bonuses;
}

// Koszt zależy od poziomu/rangi, NIE od maksymalnej puli zasobu z EQ.
// Dzięki temu dodatkowa mana/energia może pozwolić na dodatkowe użycie.
export function skillInfo(character,id,rank){
  const d=SKILL_DEFS[id];
  if(!d||!skillAllowed(character,d)||rank<1||rank>SKILL_MAX_RANK)return null;
  const level=character.level, resource=resourceFor(character.profession);
  if(d.group==='passive')return {...d,rank,value:d.perRank(level)*rank};
  const base=10+2*level;
  const power=base*(1+.12*(rank-1));
  const price=resource==='mana'
    ? (character.profession==='paladyn'?22+.65*(level-1):30+(level-1))+rank*1.6
    : 30+rank*1.5;
  const factor=d.kind==='taunt'?1.5:d.kind==='heal'?1.1:d.kind==='shield'?1.15:d.area?1.05:1;
  const cost=d.kind==='recover'?0:Math.ceil(price*factor);
  return {...d,...(d.id==='recover'?{name:resource==='mana'?'Medytacja':'Odzyskanie sił'}:{}),rank,resource,cost,bonus:Math.round(power*(d.power??1)),
    heal:Math.round(power*2.6),absorb:Math.round(power*.65),
    maxTargets:d.area?(rank<=3?2:rank<10?3:4):d.kind==='taunt'?(rank<=3?1:rank<=6?2:rank<10?3:4):1,
    recovery:Math.min(.6,.30+.035*(rank-1)),
    armorDown:.12+.012*(rank-1),critDown:6+rank,slow:.08+.012*rank,
    stunChance:15+rank,poisonBonus:Math.round(power*.42),
    poisonTurns:rank>=7?3:2,critBonus:5+rank,critPower:.08+.012*rank};
}
export function skillSummary(info){
  if(!info)return '';
  if(info.group==='passive'){
    const v=info.value;
    const percent=/critical|dodge/i.test(info.stat);
    const x=/multiplier/i.test(info.stat)?v*100:v;
    return '+'+Number(x.toFixed(2))+(percent?'%':'')+' · '+info.description;
  }
  if(info.kind==='recover')return 'Odnawia '+Math.round(info.recovery*100)+'% maks. zasobu (raz na walkę).';
  const cost=info.cost+' '+(info.resource==='mana'?'many':'energii');
  if(info.kind==='heal')return '+'+info.heal+' HP · '+cost;
  if(info.kind==='taunt')return 'Do '+info.maxTargets+' celów · 2 ruchy celu · '+cost;
  if(info.kind==='shield')return 'Pochłania '+info.absorb+' / trafienie · '+cost;
  const damageRange=info.bonusRollMin!=null
    ? Math.round(info.bonus*info.bonusRollMin/100)+'–'+Math.round(info.bonus*info.bonusRollMax/100)+' ('+info.bonusRollMin+'–'+info.bonusRollMax+'%)'
    : info.bonus;
  let text='+'+damageRange+' obrażeń · '+cost;
  if(info.area)text+=' · '+Math.round(info.damageScale*100)+'% całego ciosu · do '+info.maxTargets+' celów';
  if(info.effect==='poison')text+=' · +'+info.poisonBonus+' trucizny';
  if(info.effect==='stun')text+=' · '+info.stunChance+'% ogłusz.';
  if(info.effect==='slow')text+=' · −'+Math.round(info.slow*100)+'% SA';
  if(info.effect==='armorDown')text+=' · −'+Math.round(info.armorDown*100)+'% pancerza';
  if(info.effect==='critDown')text+=' · −'+info.critDown+' p.p. krytyka';
  if(info.effect==='critical')text+=' · +'+info.critBonus+' p.p. krytyka';
  return text;
}
