import {randomUUID} from 'node:crypto';
import {GroupFight,MAX_TEAM_SIZE} from '../src/combat/CombatEngine.js';
import {PVP_TURN_TIME_MS} from '../src/combat/TurnClock.js';
import {PVP_ATTACK_RANGE} from '../src/world/PvpRules.js';
import PlayerStats from '../src/player/PlayerStats.js';
import {combatActorView} from './WorldCombat.js';
import {PARTY_RANGE} from './WorldParty.js';

const STEP_MS=350,RESULT_MS=60000;
const idFor=(g,p)=>g.actorIds.get(p.id);
const other=side=>side==='player'?'monster':'player';
const actorKey=(team,i)=>i===0?team:team+':'+(i+1);
const busy=p=>Boolean(p.combat||p.lootDelivery?.pending.length||p.recoveryUntilEpoch!=null||!PlayerStats.isAlive(p.character));

// Kanoniczne identyfikatory serwera pozostają niezmienne. Każdy klient
// ma swoją bijekcję: własna jednostka = player, sojusznicy po lewej,
// przeciwnicy po prawej, również gdy nie był inicjatorem.
export function pvpPerspective(f,self){
  const own=f.teamOf(self);
  const team=t=>t==null?t:own==='player'?t:other(t);
  const ids=new Map();
  const allies=[self,...f.teams[own].filter(id=>id!==self)];
  allies.forEach((id,i)=>ids.set(id,actorKey('player',i)));
  f.teams[other(own)].forEach((id,i)=>ids.set(id,actorKey('monster',i)));
  const reverse=new Map([...ids].map(([a,b])=>[b,a]));
  return {team,id:id=>id==null?id:ids.get(id),canonical:id=>reverse.get(id)};
}

export class WorldPvpCombat{
  constructor(world,solo,dirty,random=Math.random){
    this.world=world;this.solo=solo;this.dirty=dirty;this.random=random;this.fights=new Map();
  }
  rejection(a,b){
    if(!a||!b||a===b||a.id===b.id||a.mapKey!==b.mapKey)return 'Gracz nie jest dostępny na tej mapie.';
    const map=this.world.maps.get(a.mapKey);
    if(!map)return 'Nieznana mapa.';
    if(busy(a)||busy(b))return 'Jedna z postaci walczy, odpoczywa lub odbiera łup.';
    const partyA=this.world.party.party(a.id),partyB=this.world.party.party(b.id);
    if(partyA&&partyA===partyB)return 'Nie możesz atakować członka własnej drużyny.';
    if(Math.hypot(a.x-b.x,a.y-b.y)>PVP_ATTACK_RANGE||
      !map.clearSight({x:a.x,y:a.y+16},{x:b.x,y:b.y+16}))return 'Podejdź do gracza — cel musi być w zasięgu i bez przeszkód.';
    if(!this.world.allowsPvpByZone(a,b)){
      return this.world.mapZone(a.mapKey).mode==='safe'?'Na tej mapie PvP jest zabronione.':'Obaj gracze muszą mieć włączoną zgodę na PvP.';
    }
    return null;
  }
  participants(p,center){
    const party=this.world.party.party(p.id);
    // Ten sam promień co w PvE. Zgoda dotyczy tylko dwóch inicjatorów,
    // a lista uprawnionych osób jest zamrożona w momencie ataku.
    return [p,...(party?.ids??[]).filter(id=>id!==p.id).map(id=>this.world.players.get(id)).filter(q=>
      q&&q.mapKey===p.mapKey&&!busy(q)&&Math.hypot(q.x-center.x,q.y-center.y)<=PARTY_RANGE)].slice(0,MAX_TEAM_SIZE);
  }
  start(a,b,now){
    if(this.rejection(a,b))return false;
    const center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    const left=this.participants(a,center),right=this.participants(b,center),players=[...left,...right];
    if(new Set(players.map(p=>p.id)).size!==players.length)return false;
    const id=randomUUID(),fight=new GroupFight(left.map(p=>p.character),right.map(p=>p.character),this.random,{pvp:true});
    const actorIds=new Map([...left.map((p,i)=>[p.id,actorKey('player',i)]),...right.map((p,i)=>[p.id,actorKey('monster',i)])]);
    fight.system('Rozpoczęto walkę PvP: '+left.length+' na '+right.length+'.');
    const g={id,players,fight,actorIds,group:players.length>2,fallen:new Set(),
      readyAt:now,deadline:now+PVP_TURN_TIME_MS,auto:new Set(),missed:new Map(),pending:null,settled:false};
    this.fights.set(id,g);
    for(const p of players){
      this.world.stop(p);p.lootDelivery=null;
      p.combat={id,phase:'fight',pvp:g,fight,reward:0,loot:[]};
    }
    this.touch(g);return true;
  }
  touch(g){
    for(const p of g.players)if(p.combat?.pvp===g){this.solo.touch(p);this.dirty.set(p.id,p);}
  }
  markFallen(g,now){
    for(const p of g.players){
      const id=idFor(g,p);
      if(g.fallen.has(p.id)||g.fight.isAlive(id))continue;
      g.fallen.add(p.id);g.auto.delete(id);
      this.world.recovery.begin(p,now,{pvp:true});
      // Ciało gracza pozostaje poległe na arenie, niezależnie od
      // powrotu jego właściwej postaci do świata i późniejszego pełnego HP.
      g.fight.members[id].actor=structuredClone(p.character);
    }
  }
  step(g,now,automatic,skillId=null,targets=null){
    const f=g.fight,side=f.turn;
    if(!side||f.result||now<g.readyAt)return false;
    if(!(automatic?f.autoAttack(side):f.attack(side,skillId,targets)))return false;
    g.readyAt=now+STEP_MS;g.deadline=g.readyAt+PVP_TURN_TIME_MS;
    this.markFallen(g,now);this.settle(g,now);this.touch(g);return true;
  }
  settle(g,now){
    if(!g.fight.result||g.settled)return;
    this.markFallen(g,now);g.settled=true;g.auto.clear();g.finishAt=now+RESULT_MS;
    const side=g.fight.result==='win'?'player':'monster';
    const winners=g.players.filter(p=>g.fight.teamOf(idFor(g,p))===side);
    g.fight.system('Zwycięska strona: '+winners.map(p=>p.nickname).join(', ')+'.');
    for(const p of g.players){
      if(g.fallen.has(p.id))continue;
      PlayerStats.restoreCombatResources(p.character);
      g.fight.members[idFor(g,p)].actor=structuredClone(p.character);
    }
  }
  finish(p,g,now){
    if((!g.settled&&!g.fallen.has(p.id))||p.combat?.pvp!==g)return false;
    p.combat=null;this.solo.touch(p);this.dirty.set(p.id,p);return true;
  }
  command(p,cmd,now){
    const g=p.combat?.pvp,f=g?.fight,self=g&&idFor(g,p);
    if(!g||cmd.fightId!==g.id||!self)return false;
    if(cmd.type==='combatFinish')return this.finish(p,g,now);
    if(f.result||!f.isAlive(self))return false;
    const v=pvpPerspective(f,self);
    // W PvP nie ma szybkiej walki ani automatu dowódcy.
    if(cmd.type==='combatAuto'){
      if(cmd.enabled!==false||!g.auto.has(self))return false;
      g.auto.delete(self);g.missed.set(self,0);
      if(f.turn===self)g.deadline=Math.max(now,g.readyAt)+PVP_TURN_TIME_MS;
      this.touch(g);return true;
    }
    if(cmd.type==='combatTarget'){
      const target=v.canonical(cmd.targetId),before=f.getTarget(self);
      if(!g.group||g.auto.has(self)||g.pending?.side===self||!f.selectTarget(self,target))return false;
      // Wybór celu jest prywatny; nie odświeżamy wszystkich uczestników.
      if(before!==target)this.solo.touch(p);
      return true;
    }
    if(cmd.type!=='combatAttack'||g.auto.has(self)||f.turn!==self||f.isStunned(self)||
      cmd.turn!==f.turns||g.pending||now>=g.deadline)return false;
    let targets=cmd.targetIds;
    if(targets!==undefined){
      if(!g.group||!Array.isArray(targets)||new Set(targets).size!==targets.length)return false;
      targets=targets.map(v.canonical);
      if(!targets.every(id=>f.actor(id)))return false;
      if(cmd.skillId){
        const plan=f.targetPlan(self,cmd.skillId);
        if(!plan||targets.length>plan.required||!targets.every(id=>plan.candidates.includes(id)))return false;
        targets=f.fillTargets(plan,targets);
      }else if(targets.length!==1)return false;
    }
    const skillId=cmd.skillId??null,target=targets===undefined?null:skillId?targets:targets[0];
    // Kliknięcie w ciągu 350 ms animacji jest legalnym wyborem bieżącej
    // tury, nie przepada. Serwer przyjmuje najwyżej jeden ruch i wykona
    // go po przerwie, również gdy karta gracza została uśpiona.
    if(skillId&&!f.canUseSkill(self,skillId,target??undefined))return false;
    if(!skillId&&target!=null&&(!f.isAlive(target)||!f.isEnemy(self,target)||
      (f.provoker(self)&&f.provoker(self)!==target)))return false;
    if(now<g.readyAt){
      g.pending={side:self,turn:f.turns,skillId,target};
      g.missed.set(self,0);return true;
    }
    const ok=this.step(g,now,false,skillId,target);
    if(ok)g.missed.set(self,0);return ok;
  }
  tick(now){
    for(const g of this.fights.values()){
      const f=g.fight,side=f.turn;
      if(!g.settled&&side&&now>=g.readyAt){
        const pending=g.pending;g.pending=null;
        if(pending&&pending.side===side&&pending.turn===f.turns&&
          this.step(g,now,false,pending.skillId,pending.target)){}
        else if(f.isStunned(side))this.step(g,now,true);
        else if(g.auto.has(side))this.step(g,now,true);
        else if(now>=g.deadline){
          const missed=(g.missed.get(side)??0)+1;g.missed.set(side,missed);
          if(missed>=3){
            g.auto.add(side);f.system(f.actor(side).nickname+': autowalka po 3 pominiętych turach.');
          }
          this.step(g,now,missed>=3);
        }
      }
      for(const p of g.players){
        if(p.combat?.pvp!==g)continue;
        const offline=this.world.offlinePlayers.has(p.id);
        const fallen=g.fallen.has(p.id);
        if(fallen&&(offline||!this.world.recovery.unconscious(p,now))||g.settled&&(offline||now>=g.finishAt)){
          this.finish(p,g,now);
          if(offline){this.world.offlinePlayers.delete(p.id);this.world.party.remove(p.id,{force:true});}
        }
      }
      if(g.players.every(p=>p.combat?.pvp!==g))this.fights.delete(g.id);
    }
  }
  disconnect(p){const g=p.combat?.pvp;if(g)this.touch(g);}
  packet(p,now){
    const c=p.combat,g=c.pvp,f=g.fight,self=idFor(g,p),v=pvpPerspective(f,self),t=v.id;
    const own=f.teamOf(self),mapped=fn=>Object.fromEntries(f.tieOrder.map(id=>[t(id),fn(id)]));
    const formation=team=>f.formation(team==='player'?own:other(own)).map(slot=>({...slot,id:t(slot.id),team}));
    const plan=x=>x&&({...x,candidates:x.candidates.map(t),forced:x.forced.map(t)});
    const fallen=g.fallen.has(p.id);
    const result=f.result?(own==='player'?f.result:f.result==='win'?'loss':'win'):fallen?'loss':null;
    const log=f.log.map(e=>({...e,...Object.fromEntries(['actorId','attackerId','targetId','sourceId'].filter(k=>e[k]!=null).map(k=>[k,t(e[k])])),...Object.fromEntries(['team','side'].filter(k=>e[k]!=null).map(k=>[k,v.team(e[k])]))}));
    const state={
      id:g.id,phase:'fight',pvp:true,group:g.group,fallen,canGroupAuto:false,turnTimeMs:PVP_TURN_TIME_MS,
      turn:t(f.turn),turns:f.turns,actionReceived:g.pending?.side===self&&g.pending.turn===f.turns,auto:g.auto.has(self),result,reward:0,loot:[],
      readyInMs:Math.max(0,g.readyAt-now),deadlineInMs:Math.max(0,g.deadline-now),
      actors:mapped(id=>({...combatActorView(f,id,self),texture:'hero'})),
      formations:{player:formation('player'),monster:formation('monster')},
      modes:mapped(id=>f.mode(id)),approaches:mapped(id=>f.approaches[id]),usedRecovery:mapped(id=>f.usedRecovery[id]),
      stunned:mapped(id=>f.isStunned(id)),
      playerTarget:t(f.getTarget(self)),playerProvoker:t(f.provoker(self)),playerCanReach:f.canReach(self,f.getTarget(self)),
      playerReachableTargets:f.enemies(self).filter(id=>f.canReach(self,id)).map(t),
      playerSkillPlans:Object.fromEntries(Object.keys(f.available[self]).map(id=>[id,plan(f.targetPlan(self,id))])),
      skills:f.available[self],skillReasons:Object.fromEntries(Object.keys(f.available[self]).map(id=>[id,f.skillReason(self,id)])),log
    };
    return {type:'combatState',version:p.combatVersion,character:p.character,state,lootView:null};
  }
}
