import {pvpLevelBonus} from '../world/PvpRules.js';
import {publicHPPercent} from './CombatVisibility.js';
import PlayerStats, { PROFESSIONS } from '../player/PlayerStats.js';
import { activeRanks, skillInfo, SKILL_DEFS } from '../skills/SkillSystem.js';

// Jedno źródło reguł zarówno dla gry Phaser, jak i dla symulatora Node.js.
export const COMBAT_RULES=Object.freeze({
  armorPerLevel:20,blockReduction:.5,maxDodge:50,maxBlock:40,poisonArmorFraction:.25
});
export function armorReduction(armor,attackerLevel){
  const p=Math.max(0,armor||0),k=Math.max(1,attackerLevel||1)*COMBAT_RULES.armorPerLevel;
  return p/(p+k);
}
function statsFor(actor){return actor.profession?PlayerStats.getStats(actor):{...actor.baseStats};}
function modeFor(actor,stats){
  const p=PROFESSIONS[actor.profession],magic=stats.magicDamage>stats.physicalDamage;
  return {range:actor.attackRange??p?.attackRange??(magic?'ranged':'melee'),
    type:actor.damageType??p?.damageType??(magic?'magic':'physical')};
}
const percent=publicHPPercent;
const nameOf=actor=>actor.nickname??actor.name??'Przeciwnik';
const chance=(value,max=100)=>Math.max(0,Math.min(max,value||0));
const opponentTeam=team=>team==='player'?'monster':'player';
const cap=(n,min,max)=>Math.max(min,Math.min(max,n));

// Wspólny silnik 1–8 vs 1–8. Identyfikator uczestnika jest stały nawet
// po jego śmierci; pozycje w formacji nie są automatycznie przesuwane.
export const MAX_TEAM_SIZE=6;
export const MAX_LINE_SIZE=3;
export const TECH_MAX_TEAM_SIZE=8;
const TURN_EPSILON=1e-9;
const initialSpeed=stats=>Number.isFinite(stats.attackSpeed)?Math.max(.1,stats.attackSpeed):1;
const unitId=(team,index)=>index===0?team:team+':'+(index+1);

export class GroupFight{
  constructor(playerTeam,monsterTeam,random=Math.random,{log=true,experimentalEight=false,pvp=false}={}){
    const teamLimit=experimentalEight?TECH_MAX_TEAM_SIZE:MAX_TEAM_SIZE;
    this.lineCapacity=teamLimit/2;
    const teams=[playerTeam,monsterTeam];
    if(teams.some(t=>!Array.isArray(t)||t.length<1||t.length>teamLimit))
      throw new Error('Drużyna musi mieć 1–'+teamLimit+' uczestników.');
    const actors=teams.flat();
    if(new Set(actors).size!==actors.length)
      throw new Error('Ta sama jednostka nie może uczestniczyć w walce dwa razy.');
    if(actors.some(a=>!a||!a.resources?.hp||!Number.isFinite(a.resources.hp.current)||
      !Number.isFinite(a.resources.hp.max)||a.resources.hp.max<=0||a.resources.hp.current<0||
      a.resources.hp.current>a.resources.hp.max))
      throw new Error('Niepoprawne HP uczestnika.');
    if(teams.some(t=>!t.some(a=>a.resources.hp.current>0)))
      throw new Error('Każda drużyna musi mieć co najmniej jednego żywego uczestnika.');
    this.random=random;this.clock=0;this.turns=0;this.result=null;
    this.auto=false;this.recordLog=log;this.pvp=pvp;
    this.log=log?[{type:'system',text:'Rozpoczęto walkę.'}]:[];
    this.members={};this.teams={player:[],monster:[]};
    this.effects={};this.poison={};this.usedRecovery={};this.skillUses={};
    this.attacks={};this.approaches={};this.available={};this.selectedTargets={};
    for(const [team,list] of [['player',playerTeam],['monster',monsterTeam]]){
      const ids=this.teams[team];
      for(const [index,actor] of list.entries()){
        const id=unitId(team,index),stats=statsFor(actor),mode=modeFor(actor,stats);
        ids.push(id);
        this.members[id]={id,team,actor,stats,mode,line:0,slot:0,next:1/initialSpeed(stats)};
        this.effects[id]={};
        this.poison[id]={base:0,bonus:0,remaining:0,sourceLevel:1,baseSourceLevel:1,bonusSourceLevel:1};
        this.usedRecovery[id]=false;this.skillUses[id]=0;this.attacks[id]=0;
        this.approaches[id]=0;this.available[id]={};this.selectedTargets[id]=null;
        for(const [skillId,rank] of Object.entries(activeRanks(actor))){
          if(SKILL_DEFS[skillId]?.group==='active')this.available[id][skillId]=skillInfo(actor,skillId,rank);
        }
      }
      this.placeFormation(team);
    }
    // Stały losowy priorytet remisów SA w całej walce. W 1vs1 zachowujemy
    // dokładnie dawny pojedynczy rzut i kolejność RNG symulatora.
    this.tieOrder=[...this.teams.player,...this.teams.monster];
    if(this.tieOrder.length===2){
      if(random()>=.5)this.tieOrder.reverse();
    }else{
      for(let i=this.tieOrder.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        [this.tieOrder[i],this.tieOrder[j]]=[this.tieOrder[j],this.tieOrder[i]];
      }
    }
    this.tieSide=this.tieOrder[0];
    this.checkResult();
    if(!this.result)for(const id of this.tieOrder)this.selectAutoTarget(id);
  }

  placeFormation(team){
    const ids=this.teams[team],front=[],back=[];
    // Najpierw rozstawiamy po profesjach, potem nadmiar w wolnych miejscach.
    const melee=ids.filter(id=>this.mode(id).range==='melee');
    const ranged=ids.filter(id=>this.mode(id).range!=='melee');
    front.push(...melee.slice(0,this.lineCapacity));
    back.push(...ranged.slice(0,this.lineCapacity));
    front.push(...ranged.slice(this.lineCapacity));
    back.push(...melee.slice(this.lineCapacity));
    for(const [line,row] of [[1,front],[2,back]]){
      row.forEach((id,slot)=>Object.assign(this.members[id],{line,slot}));
    }
  }
  formation(team){
    return (this.teams[team]??[]).map(id=>{
      const {line,slot}=this.members[id];
      return {id,team,line,slot,alive:this.isAlive(id),advanced:this.approaches[id]>0};
    });
  }
  actor(id){return this.members[id]?.actor;}
  stats(id){return this.members[id]?.stats;}
  mode(id){return this.members[id]?.mode;}
  teamOf(id){return this.members[id]?.team;}
  isAlive(id){return (this.actor(id)?.resources.hp.current??0)>0;}
  living(team){return (this.teams[team]??[]).filter(id=>this.isAlive(id));}
  enemies(id){
    const team=this.teamOf(id);
    return team?this.living(opponentTeam(team)):[];
  }
  next(id){return this.members[id]?.next??Infinity;}
  setNext(id,time){this.members[id].next=time;}
  speed(id){return Math.max(.1,(Number.isFinite(this.stats(id).attackSpeed)?this.stats(id).attackSpeed:1)*(1-(this.effects[id].slow?.value??0)));}
  get turn(){
    if(this.result)return null;
    let first=null,time=Infinity;
    for(const id of this.tieOrder){
      if(!this.isAlive(id))continue;
      const next=this.next(id);
      if(next<time-TURN_EPSILON){first=id;time=next;}
    }
    return first;
  }
  record(entry){if(this.recordLog)this.log.push(entry);}
  system(text,details={}){this.record({type:'system',text,...details});}
  checkResult(){
    if(!this.teams.monster.some(id=>this.isAlive(id)))this.result='win';
    else if(!this.teams.player.some(id=>this.isAlive(id)))this.result='loss';
    return this.result;
  }
  isEnemy(id,target){
    return Boolean(this.teamOf(id)&&this.teamOf(target)&&this.teamOf(id)!==this.teamOf(target));
  }
  canReach(id,target){
    return this.isAlive(id)&&this.isAlive(target)&&this.isEnemy(id,target)&&
      (this.mode(id).range!=='melee'||this.approaches[id]>0||this.members[target].line===1||this.approaches[target]>0);
  }
  // Wybór celu jest darmowy, również poza własnym ruchem. Można wskazać
  // nieosiągalnego przeciwnika, by zwykłym atakiem wykonać podejście.
  provoker(id){
    const target=this.effects[id]?.taunt?.value;
    return target&&this.isAlive(target)&&this.isEnemy(id,target)?target:null;
  }
  selectTarget(id,target){
    if(this.result||!this.isAlive(id)||!this.isAlive(target)||!this.isEnemy(id,target))return false;
    if(this.provoker(id)&&this.provoker(id)!==target)return false;
    this.selectedTargets[id]=target;
    return true;
  }
  priorityTargets(id){
    if(!this.isAlive(id))return [];
    const forced=this.provoker(id);if(forced)return [forced];
    const enemies=this.enemies(id),reachable=enemies.filter(target=>this.canReach(id,target));
    const pool=reachable.length?reachable:enemies;
    if(!pool.length)return [];
    const minLevel=Math.min(...pool.map(target=>this.actor(target).level??1));
    return pool.filter(target=>(this.actor(target).level??1)===minLevel);
  }
  getTarget(id){
    if(this.result||!this.isAlive(id))return null;
    const forced=this.provoker(id);if(forced)return forced;
    const selected=this.selectedTargets[id];
    if(this.isAlive(selected)&&this.isEnemy(id,selected))return selected;
    // Podgląd nie losuje i nie zmienia stanu. Losowanie zastępstwa następuje
    // dopiero przy wyborze automatu/wykonaniu akcji.
    return this.priorityTargets(id)[0]??null;
  }
  selectAutoTarget(id){
    const choices=this.priorityTargets(id);
    if(!choices.length){this.selectedTargets[id]=null;return null;}
    const current=this.selectedTargets[id];
    if(choices.includes(current))return current;
    const target=choices.length===1?choices[0]:choices[Math.floor(this.random()*choices.length)];
    this.selectedTargets[id]=target;
    return target;
  }
  getSkill(side,id){return this.available[side]?.[id]??null;}
  isStunned(side){return Boolean(this.effects[side]?.stun);}
  // Plan wyboru celów jest czystym podglądem, nie losuje i nie wydaje zasobu.
  targetPlan(side,id){
    const s=this.getSkill(side,id);
    if(!s||!this.isAlive(side))return null;
    if(s.kind==='recover')return {candidates:[],forced:[],required:0,select:false};
    let candidates,forced=[];
    if(s.kind==='heal'||s.kind==='shield'){
      candidates=this.living(this.teamOf(side));
      if(s.kind==='heal')candidates=candidates.filter(t=>this.actor(t).resources.hp.current<this.actor(t).resources.hp.max);
    }else{
      const provoker=this.provoker(side);
      if(s.kind==='attack'&&!s.area){
        const target=this.getTarget(side);
        candidates=target&&this.canReach(side,target)?[target]:[];
      }else{
        candidates=this.enemies(side);
        if(s.kind==='attack')candidates=candidates.filter(t=>this.canReach(side,t));
      }
      if(provoker){
        if(!candidates.includes(provoker))return {candidates:[],forced:[],required:0,select:false};
        forced=[provoker];
      }
    }
    const required=Math.min(s.maxTargets??1,candidates.length);
    return {candidates,forced,required,
      select:required>forced.length&&candidates.length>required};
  }
  validTargets(plan,targets){
    return Boolean(plan&&Array.isArray(targets)&&targets.length===plan.required&&
      new Set(targets).size===targets.length&&targets.every(t=>plan.candidates.includes(t))&&
      plan.forced.every(t=>targets.includes(t)));
  }
  // Zachowaj wybory ręczne + wymuszone; brakujące dobierz losowo bez powtórek.
  fillTargets(plan,selected=[]){
    if(!plan)return [];
    const result=[...plan.forced];
    for(const id of selected)if(result.length<plan.required&&plan.candidates.includes(id)&&!result.includes(id))result.push(id);
    const pool=plan.candidates.filter(id=>!result.includes(id));
    while(result.length<plan.required&&pool.length){
      const index=pool.length===1?0:Math.floor(this.random()*pool.length);
      result.push(pool.splice(index,1)[0]);
    }
    return result;
  }
  skillReason(side,id,target=undefined){
    const s=this.getSkill(side,id),actor=this.actor(side);
    if(!s)return 'Nie rozwinięto umiejętności.';
    if(this.result||this.turn!==side)return 'Poczekaj na swój ruch.';
    if(this.isStunned(side))return 'Ogłuszenie.';
    const resource=actor.resources[s.resource];
    if(!resource||resource.max<=0)return 'Brak zasobu.';
    if(s.kind==='recover'){
      if(this.usedRecovery[side])return 'Odnowa została już użyta.';
      if(resource.current===resource.max)return 'Zasób jest pełny.';
    }
    if(resource.current<s.cost)return 'Za mało '+(s.resource==='mana'?'many.':'energii.');
    // Zwykły atak może dostać jawny cel zamiast aktualnie zaznaczonego.
    if(s.kind==='attack'&&!s.area&&target!==undefined){
      const t=Array.isArray(target)?target.length===1?target[0]:null:target;
      if(!this.isAlive(t)||!this.isEnemy(side,t))return 'Wybierz żywego przeciwnika.';
      if(this.provoker(side)&&this.provoker(side)!==t)return 'Prowokacja wymusza inny cel.';
      return this.canReach(side,t)?'':'Najpierw podejdź.';
    }
    const plan=this.targetPlan(side,id);
    if(s.kind!=='recover'&&!plan.required)return s.kind==='heal'?'Brak rannych sojuszników.':'Najpierw podejdź lub wybierz dostępny cel.';
    if(target!==undefined&&!this.validTargets(plan,Array.isArray(target)?target:[target]))return 'Nieprawidłowy wybór celów.';
    return '';
  }
  canUseSkill(side,id,target){return !this.skillReason(side,id,target);}

  // Debuff SA przesuwa JUŻ oczekujący ruch proporcjonalnie do pozostałego czasu.
  // Dzięki temu spowolnienie nie czeka z działaniem do następnej rundy.
  effect(side,key,value,remaining){
    const before=this.speed(side);
    this.effects[side][key]={value,remaining,appliedAt:this.turns};
    if(key==='slow'){
      const after=this.speed(side);
      const old=this.next(side);
      this.setNext(side,this.clock+Math.max(0,old-this.clock)*before/after);
    }
  }
  endTurn(side){
    for(const [key,e] of Object.entries(this.effects[side])){
      if(e.appliedAt===this.turns)continue;
      if(--e.remaining<=0)delete this.effects[side][key];
    }
    this.setNext(side,this.clock+1/this.speed(side));
  }
  poisonTick(side){
    const poison=this.poison[side],value=poison.base+(poison.remaining>0?poison.bonus:0);
    if(value>0){
      const actor=this.actor(side),hp=actor.resources.hp;
      const armor=this.stats(side).armor*(1-(this.effects[side].armorDown?.value??0));
      const baseFactor=1-armorReduction(armor,poison.baseSourceLevel)*COMBAT_RULES.poisonArmorFraction;
      const bonusFactor=1-armorReduction(armor,poison.bonusSourceLevel)*COMBAT_RULES.poisonArmorFraction;
      const activeBonus=poison.remaining>0?poison.bonus:0;
      const reduced=baseFactor===bonusFactor?value*baseFactor:poison.base*baseFactor+activeBonus*bonusFactor;
      const damage=Math.max(1,Math.round(reduced));
      const actual=Math.min(hp.current,damage);
      hp.current=Math.max(0,hp.current-damage);
      this.system(nameOf(actor)+' otrzymuje '+actual+' obrażeń od trucizny.',{effect:'poison',target:nameOf(actor),targetId:side,damage:actual});
    }
    if(poison.remaining>0&&--poison.remaining===0)poison.bonus=0;
  }
  onHit(side,target,s){
    const attacker=this.actor(side),d=this.effects[target],poison=this.poison[target];
    const base=Math.max(0,this.stats(side).poisonDamage||0);
    if(base>0&&(base>poison.base||(base===poison.base&&attacker.level>poison.baseSourceLevel))){
      poison.base=base;poison.baseSourceLevel=attacker.level;poison.sourceLevel=attacker.level;
    }
    if(!s?.effect||this.result)return;
    switch(s.effect){
      case 'armorDown':
        this.effect(target,'armorDown',s.armorDown,2);this.system('Pancerz fizyczny celu osłabiony.',{effect:'armorDown',targetId:target});break;
      case 'critDown':
        this.effect(target,'critDown',s.critDown,2);this.system('Szansa na krytyk celu obniżona.',{effect:'critDown',targetId:target});break;
      case 'slow':
        this.effect(target,'slow',s.slow,2);this.system('Cel spowolniony.',{effect:'slow',targetId:target});break;
      case 'stun':
        if(!d.stun&&!d.stunImmune&&this.random()*100<s.stunChance){
          this.effect(target,'stun',1,1);this.system('Cel ogłuszony – traci następny ruch.',{effect:'stun',targetId:target});
        }break;
      case 'poison':
        // Słabsza trucizna innego uczestnika nie może przedłużyć mocniejszego bonusu.
        if(s.poisonBonus>=poison.bonus){
          if(s.poisonBonus>poison.bonus||attacker.level>poison.bonusSourceLevel){
            poison.bonus=s.poisonBonus;poison.bonusSourceLevel=attacker.level;
          }
          poison.remaining=s.poisonTurns;poison.sourceLevel=attacker.level;
          this.system('Trucizna wzmocniona na '+s.poisonTurns+' ruchy celu.',{effect:'poisonBoost',targetId:target});
        }
        break;
    }
  }

  rollPart(side,target,type,bonus=0,baseFactor=1,skill=null){
    const a=this.stats(side),d=this.stats(target);
    const base=Math.max(0,a[type+'Damage']||0);
    const low=Math.max(0,Math.floor(a[type+'DamageMin']??base*.8));
    const high=Math.max(low,Math.ceil(a[type+'DamageMax']??base*1.2));
    const baseDamage=Math.round((low+Math.floor(this.random()*(high-low+1)))*baseFactor);
    const raw=baseDamage+bonus;
    const criticalChance=(a[type+'CriticalChance']??a.criticalChance??0)-
      (this.effects[side].critDown?.value??0)+(skill?.effect==='critical'?skill.critBonus:0);
    const levelBonus=this.pvp?pvpLevelBonus(this.actor(side).level,this.actor(target).level):{chance:0,multiplier:0};
    const crit=this.random()*100<chance(chance(criticalChance,50)+levelBonus.chance);
    const multiplier=Math.max(1,(a[type+'CriticalMultiplier']??a.criticalMultiplier??1.5)+
      (skill?.effect==='critical'?skill.critPower:0)+levelBonus.multiplier);
    const defense=type==='magic'?d.magicResistance:(d.armor||0)*(1-(this.effects[target].armorDown?.value??0));
    const total=raw*(crit?multiplier:1),afterArmor=total*(1-armorReduction(defense,this.actor(side).level));
    return {type,baseDamage,skillBonus:bonus,raw,crit,multiplier,total,afterArmor};
  }
  strike(side,target,s=null,hitIndex=0,showCost=true){
    const a=this.actor(side),b=this.actor(target),d=this.stats(target);
    const type=this.mode(side).type,entry={type:'attack',side:this.teamOf(side),attackerId:side,targetId:target,attacker:nameOf(a),target:nameOf(b),
      attackerHP:percent(a.resources.hp),targetHP:percent(b.resources.hp),magic:type==='magic',skill:s?.name,
      skillId:s?.id,skillCost:hitIndex===0&&showCost?s?.cost:undefined,skillResource:s?.resource};
    if(this.random()*100<chance(d.dodge,COMBAT_RULES.maxDodge)){
      entry.dodge=true;this.record(entry);return;
    }
    let bonus=s?.bonus??0;
    if(s?.bonusRollMin!=null){
      // Losujemy wyłącznie bonus umiejętności, nie zwykły atak ani krytyk.
      const power=s.bonusRollMin+Math.floor(this.random()*(s.bonusRollMax-s.bonusRollMin+1));
      bonus=Math.round(bonus*power/100);
      entry.skillPowerPercent=power; // diagnostyka/symulator, nie log gracza
    }
    const damageScale=s?.damageScale??1;
    bonus=Math.round(bonus*damageScale);
    const hits=s?.hits??1;
    // Rozdzielamy całkowity bonus bez zgubienia/dodania jednego punktu.
    const hitBonus=Math.floor(bonus/hits)+(hitIndex<bonus%hits?1:0);
    const physicalBonus=Math.ceil(hitBonus/2);
    const parts=s?.mixed?[
      this.rollPart(side,target,'physical',physicalBonus,1,s),
      this.rollPart(side,target,'magic',hitBonus-physicalBonus,1,s)
    ]:[this.rollPart(side,target,type,hitBonus,(s?.baseFactor??1)*damageScale,s)];
    const total=parts.reduce((sum,p)=>sum+p.total,0),afterArmor=parts.reduce((sum,p)=>sum+p.afterArmor,0);
    const blocked=this.random()*100<chance(d.block,COMBAT_RULES.maxBlock);
    const damage=total>0?Math.max(1,Math.round(afterArmor*(blocked?1-COMBAT_RULES.blockReduction:1))):0;
    const hp=b.resources.hp;
    const shield=this.effects[target].shield;
    const absorbed=Math.min(damage,shield?.value??0);
    const hpBefore=hp.current;
    // Pochłonięcie + leczenie to jeden efekt, bez chwilowej śmierci.
    const unshieldedDamage=damage-absorbed;
    const healed=Math.max(0,Math.min(absorbed,hp.max-(hpBefore-unshieldedDamage)));
    hp.current=cap(hpBefore-unshieldedDamage+healed,0,hp.max);
    const actual=shield?unshieldedDamage:Math.min(hpBefore,damage);
    Object.assign(entry,{
      baseDamage:parts.reduce((sum,p)=>sum+p.baseDamage,0),
      skillBonus:parts.reduce((sum,p)=>sum+p.skillBonus,0),
      raw:parts.reduce((sum,p)=>sum+p.raw,0),afterCrit:Math.round(total),
      crit:parts.some(p=>p.crit),multiplier:parts[0].multiplier,blocked,
      reduction:Math.max(0,Math.round(total)-Math.round(afterArmor)),
      blockReduction:Math.max(0,Math.round(afterArmor)-damage),
      damage:actual,targetHP:percent(hp),absorbed,healed,
      overkill:Math.max(0,unshieldedDamage-actual),
      ...(parts.length>1?{parts:parts.map(({type,baseDamage,skillBonus,raw,crit,multiplier,total,afterArmor})=>({type,baseDamage,skillBonus,raw,crit,multiplier,afterCrit:Math.round(total),afterArmor:Math.round(afterArmor)}))}:{})
    });
    this.record(entry);
    this.checkResult();
    if(this.isAlive(target)&&!this.result)this.onHit(side,target,s);
    if(!this.isAlive(target))this.recordDeath(target,side);
  }

  recordDeath(target,sourceId=null){
    // W pojedynku zachowujemy dotychczasową zwięzłość logu (komunikat
    // zwycięstwa/porażki dopisuje CombatManager).
    if(this.tieOrder.length>2)this.system(nameOf(this.actor(target))+' pada.',{effect:'death',targetId:target,sourceId});
    this.selectedTargets[target]=null;
    for(const id of this.tieOrder){
      if(this.effects[id].taunt?.value===target)delete this.effects[id].taunt;
      if(this.selectedTargets[id]!==target)continue;
      this.selectedTargets[id]=null;
      // Nowy cel losujemy raz po śmierci; UI może go od razu zaznaczyć.
      if(!this.result&&this.isAlive(id))this.selectAutoTarget(id);
    }
  }

  attack(side,skillId=null,targetId=null){
    if(this.result||side!==this.turn)return false;
    const actor=this.actor(side),name=nameOf(actor),stunned=this.isStunned(side);
    const s=skillId?this.getSkill(side,skillId):null;
    let targets=[];
    if(!stunned&&skillId){
      if(!s||!this.canUseSkill(side,skillId,targetId??undefined))return false;
      const plan=this.targetPlan(side,skillId);
      if(targetId!=null)targets=Array.isArray(targetId)?[...targetId]:[targetId];
      else if(s.kind==='attack'&&!s.area)targets=[this.getTarget(side)];
      else{
        const preferred=(s.kind==='heal'||s.kind==='shield')?[side]:[this.getTarget(side)];
        targets=this.fillTargets(plan,preferred);
      }
    }else if(!stunned){
      const forced=this.provoker(side);
      if(targetId!=null&&(!this.isAlive(targetId)||!this.isEnemy(side,targetId)||(forced&&forced!==targetId)))return false;
      const target=targetId??this.getTarget(side)??this.selectAutoTarget(side);
      if(!target)return false;
      targets=[target];
    }
    const target=targets[0];
    if(target&&this.isEnemy(side,target)&&(!this.provoker(side)||this.provoker(side)===target))
      this.selectedTargets[side]=target;
    this.clock=this.next(side);this.turns++;
    this.poisonTick(side);
    this.checkResult();
    if(!this.isAlive(side)){this.recordDeath(side);return true;}
    if(stunned){
      delete this.effects[side].stun;
      this.effect(side,'stunImmune',1,1);
      this.system(name+' traci ruch wskutek ogłuszenia.',{effect:'stunnedTurn',actorId:side});
      this.endTurn(side);return true;
    }
    if(!s&&!this.canReach(side,target)){
      this.approaches[side]++;
      this.system(name+' podchodzi do przeciwnika.',{effect:'approach',actorId:side,targetId:target,team:this.teamOf(side)});
      this.endTurn(side);return true;
    }
    if(s){
      this.skillUses[side]++;
      const resource=actor.resources[s.resource];
      resource.current-=s.cost;
      if(s.cost&&s.kind!=='attack')this.system(name+' używa: '+s.name+' (−'+s.cost+' '+(s.resource==='mana'?'many':'energii')+').');
      switch(s.kind){
        case 'recover':{
          this.usedRecovery[side]=true;
          const amount=Math.min(Math.round(resource.max*s.recovery),resource.max-resource.current);
          resource.current+=amount;this.system(name+' odzyskuje '+amount+' '+(s.resource==='mana'?'many.':'energii.'));break;
        }
        case 'heal':{
          const ally=this.actor(target),hp=ally.resources.hp,amount=Math.min(s.heal,hp.max-hp.current);
          hp.current+=amount;this.system(name+' leczy '+nameOf(ally)+' o '+amount+' HP.',{effect:'heal',actorId:side,targetId:target,amount});break;
        }
        case 'shield':
          this.effect(target,'shield',s.absorb,2);
          this.system(name+' osłania '+nameOf(this.actor(target))+'.',{effect:'shield',actorId:side,targetId:target});break;
        case 'taunt':
          for(const t of targets){
            this.effect(t,'taunt',side,2);this.selectedTargets[t]=side;
            this.system(nameOf(this.actor(t))+' sprowokowany przez '+name+'.',{effect:'taunt',actorId:side,targetId:t});
          }
          break;
        case 'attack':
          this.attacks[side]++;
          for(const [index,t] of targets.entries()){
            for(let hit=0;hit<(s.hits??1)&&!this.result&&this.isAlive(t);hit++)this.strike(side,t,s,hit,index===0);
          }
          break;
      }
    }else{
      this.attacks[side]++;this.strike(side,target);
    }
    this.checkResult();this.endTurn(side);return true;
  }
  // Bardzo proste AI testowe. Te same decyzje w grze AUTO i symulatorze.
  chooseAutoSkill(side){
    if(this.result||this.turn!==side||this.isStunned(side))return null;
    const a=this.actor(side),target=this.getTarget(side),hp=a.resources.hp,own=this.effects[side],enemy=this.effects[target];
    const can=id=>this.canUseSkill(side,id);
    if(hp.current/hp.max<.4&&can('heal'))return 'heal';
    if(hp.current/hp.max<.75&&!own.shield&&can('protective_shield'))return 'protective_shield';
    if(!this.canReach(side,target))return null;
    const area=Object.values(this.available[side]).find(s=>s.area&&can(s.id)&&this.targetPlan(side,s.id).required>1);
    if(area)return area.id;
    if(can('poison_arrow')&&this.poison[target].remaining===0)return 'poison_arrow';
    if(can('poison_strike')&&this.poison[target].remaining===0)return 'poison_strike';
    if(can('crush')&&!enemy.armorDown&&this.stats(target).armor>=a.level*5)return 'crush';
    if(can('precise_shot')&&!enemy.critDown)return 'precise_shot';
    if(can('thunder')&&!enemy.slow)return 'thunder';
    const attacks=Object.values(this.available[side]).filter(s=>s.kind==='attack'&&can(s.id))
      .sort((x,y)=>(y.bonus*(y.damageScale??1))-(x.bonus*(x.damageScale??1)));
    if(attacks.length)return attacks[0].id;
    if(can('recover')){
      const s=this.getSkill(side,'recover'),res=a.resources[s.resource];
      const restored=Math.min(Math.round(res.max*s.recovery),res.max-res.current);
      if(Object.values(this.available[side]).some(x=>x.kind==='attack'&&x.cost<=res.current+restored))return 'recover';
    }
    return null;
  }
  autoAttack(side){
    if(this.result||side!==this.turn)return false;
    this.selectAutoTarget(side);
    return this.attack(side,this.chooseAutoSkill(side));
  }
}

// Adapter używany w istniejącej grze i dotychczasowym symulatorze.
// Wszystkie obliczenia są wykonywane w GroupFight; nie ma drugiego silnika.
export class TurnFight extends GroupFight{
  constructor(player,monster,random=Math.random,options={}){
    super([player],[monster],random,options);
    this.player=player;this.monster=monster;
    this.playerStats=this.stats('player');this.monsterStats=this.stats('monster');
    this.playerMode=this.mode('player');this.monsterMode=this.mode('monster');
  }
  get nextPlayer(){return this.next('player');}
  set nextPlayer(value){this.setNext('player',value);}
  get nextMonster(){return this.next('monster');}
  set nextMonster(value){this.setNext('monster',value);}
  get inMelee(){
    return this.playerMode.range===this.monsterMode.range||
      this.approaches.player>0||this.approaches.monster>0;
  }
}
