import {randomUUID} from 'node:crypto';
import {GroupFight} from '../src/combat/CombatEngine.js';
import {TURN_TIME_MS} from '../src/combat/TurnClock.js';
import MonsterData from '../src/monsters/MonsterData.js';
import PlayerStats from '../src/player/PlayerStats.js';
import {LootVote,LootDelivery,LOOT_TIMEOUT_MS,rollLoot} from '../src/items/LootRules.js';
import {combatActorView} from './WorldCombat.js';

const STEP_MS=350;
// Roboczy balans: grupowy EXP dzielony po równo i mocno ograniczony różnicą poziomów.
export function groupExperience(levels,total){
  if(levels.length<2)return Math.floor(total);
  const gap=Math.max(...levels)-Math.min(...levels);
  return gap>10?0:Math.floor(total/levels.length*(1-.09*gap));
}
const entriesOnly=entries=>entries.map(({id,quantity})=>({id,quantity}));
const actorKey=(team,i)=>i===0?team:team+':'+(i+1);
// Każdy klient widzi siebie jako player, tak jak w istniejącym CombatPanel.
// Zamiana jest symetryczna i nie zmienia serwerowego ID jednostki.
const ownId=(g,p)=>g.actorIds.get(p.id);
const translate=(id,self)=>id==='player'?self:id===self?'player':id;

export class WorldGroupCombat{
  constructor(world,solo,random){this.world=world;this.solo=solo;this.random=random;this.groups=new Map();this.dirty=new Map();}
  membersFor(p,m){
    const allies=this.world.party.participants(p,m);
    const enemies=m.groupId?[m,...[...this.world.monsters.instances.values()].filter(q=>q!==m&&q.groupId===m.groupId&&q.mapKey===m.mapKey&&q.active&&!q.engagedBy)].slice(0,6):[m];
    return {allies,enemies};
  }
  start(p,m,now,allies,enemies){
    if(!this.world.canStartMonster(p,m)||allies.some(q=>q.combat)||enemies.some(q=>!q.active||q.engagedBy))return false;
    const f=new GroupFight(allies.map(q=>q.character),enemies.map(q=>MonsterData.createMonster(q.definitionId)),this.random);
    const party=this.world.party.party(p.id),id=randomUUID(),actorIds=new Map(allies.map((q,i)=>[q.id,actorKey('player',i)]));
    const leader=allies.find(q=>q.id===party?.leader)??p;
    const g={id,fight:f,allies:[...allies],enemies:[...enemies],actorIds,leader:leader.id,readyAt:now,deadline:now+TURN_TIME_MS,
      levels:new Map(allies.map(q=>[q.id,q.character.level])),auto:new Set(),missed:new Map(),settled:false,resolved:false,fallen:new Set(),votes:[],notWon:new Map(),rewards:new Map()};
    this.groups.set(id,g);
    for(const enemy of enemies)enemy.engagedBy=id;
    for(const q of allies){this.world.stop(q);q.lootDelivery=null;q.combat={id,phase:'fight',group:g,fight:f,loot:[],reward:0};}
    this.touch(g);return true;
  }
  touch(g){
    for(const p of g.allies)if(p.combat?.group===g&&(!g.fallen.has(p.id)||g.settled)){this.solo.touch(p);this.dirty.set(p.id,p);}
  }
  updateMonsters(g){
    g.enemies.forEach((m,i)=>{if(m.engagedBy===g.id)m.hp=g.fight.actor(actorKey('monster',i)).resources.hp.current;});
  }
  step(g,now,automatic,skillId=null,targets=null){
    const f=g.fight,side=f.turn;
    if(f.result||!side)return false;
    if(!(automatic?f.autoAttack(side):f.attack(side,skillId,targets)))return false;
    this.updateMonsters(g);g.readyAt=now+STEP_MS;g.deadline=g.readyAt+TURN_TIME_MS;
    this.markFallen(g,now);this.settle(g,now);this.touch(g);return true;
  }
  markFallen(g,now){
    for(const p of g.allies){
      const id=ownId(g,p);
      if(g.fallen.has(p.id)||g.fight.isAlive(id))continue;
      g.fallen.add(p.id);g.auto.delete(id);
      this.world.recovery.begin(p,now);
      g.fight.members[id].actor=structuredClone(p.character);
    }
  }
  settle(g,now){
    const f=g.fight;if(!f.result||g.settled)return;
    this.markFallen(g,now);g.settled=true;g.auto.clear();
    if(f.result==='win'){
      const total=g.enemies.reduce((sum,m,i)=>sum+(f.actor(actorKey('monster',i)).experience??0),0);
      const xp=groupExperience([...g.levels.values()],total);
      for(const q of g.allies){q.combat.reward=xp;g.rewards.set(q.id,xp);PlayerStats.addExperience(q.character,xp);}
      f.system('Zwycięstwo! EXP rozdzielono między uczestników.');
      for(const [i,m] of g.enemies.entries()){
        if(m.engagedBy!==g.id||!this.world.monsters.defeat(m.id,now))continue;
        const enemy=f.actor(actorKey('monster',i));
        const eligible=g.allies.filter(q=>g.levels.get(q.id)<=enemy.level+10).map(q=>q.id);
        if(eligible.length){
          const loot=rollLoot(enemy.loot,eligible.length,this.random);
          if(loot.length)g.votes.push(new LootVote(loot,eligible,enemy.type,now,this.random));
        }
      }
    }else f.system('Porażka — odrodzenie w bazie.');
    for(const m of g.enemies)if(m.engagedBy===g.id){m.engagedBy=null;if(m.active)m.hp=m.maxHp;}
    for(const q of g.allies)if(!g.fallen.has(q.id))f.members[ownId(g,q)].actor=structuredClone(q.character);
    this.resolve(g,now);
  }
  // Kilka potworów może mieć osobne pule i uprawnionych. Wspólny widok
  // pokazuje aktualną nierozstrzygniętą pulę danemu graczowi.
  voteFor(g,id){return g.votes.find(v=>v.eligible.includes(id)&&!v.entries.every(e=>e.winner!==null));}
  resolve(g,now){
    if(!g.settled||g.resolved)return false;
    let ready=true,changed=false;
    for(const v of g.votes){const wasResolved=v.entries.every(e=>e.winner!==null);if(!v.resolve(now))ready=false;else if(!wasResolved)changed=true;}
    if(!ready){if(changed)this.touch(g);return false;}
    g.resolved=true;
    for(const p of g.allies){
      const available=g.votes.filter(v=>v.eligible.includes(p.id)).flatMap(v=>v.entries);
      g.notWon.set(p.id,entriesOnly(available.filter(e=>e.winner!==p.id)));
      const won=entriesOnly(available.filter(e=>e.winner===p.id));
      if(won.length){
        p.lootDelivery=new LootDelivery(g.id,won,now+LOOT_TIMEOUT_MS);
        p.lootExpiresEpoch=this.world.wallClock()+LOOT_TIMEOUT_MS;
        this.solo.processLoot(p,now);
        if(p.lootDelivery.pending.length)g.fight.system(p.nickname+': brak miejsca na łup (20 s).');
      }
    }
    this.touch(g);return true;
  }
  finish(p,g,now){
    if(!g.settled||!g.resolved||p.lootDelivery?.pending.length)return false;
    PlayerStats.restoreCombatResources(p.character);p.combat=null;p.lootDelivery=null;
    this.solo.touch(p);this.dirty.set(p.id,p);return true;
  }
  command(p,cmd,now){
    const g=p.combat?.group,self=g&&ownId(g,p),f=g?.fight;
    if(!g||cmd.fightId!==g.id||!self)return false;
    const convert=id=>translate(id,self);
    if(cmd.type==='combatFinish')return this.finish(p,g,now);
    if(cmd.type==='lootVote'||cmd.type==='lootConfirm'){
      if(!g.settled||g.resolved)return false;
      const v=this.voteFor(g,p.id);
      if(!v||g.votes.indexOf(v)!==cmd.round)return false;
      const ok=cmd.type==='lootVote'?v.vote(p.id,cmd.index,cmd.wants,now):v.confirm(p.id,now);
      this.resolve(g,now);if(ok)this.touch(g);return ok;
    }
    if(f.result)return false;
    if(cmd.type==='combatGroupAuto'){
      if(p.id!==g.leader)return false;
      for(const id of f.living('player'))g.auto.add(id);
      this.touch(g);return true;
    }
    if(!f.isAlive(self))return false;
    if(cmd.type==='combatAuto'){
      if(typeof cmd.enabled!=='boolean')return false;
      if(cmd.enabled)g.auto.add(self);else{g.auto.delete(self);g.missed.set(self,0);}
      this.touch(g);return true;
    }
    if(cmd.type==='combatTarget'){
      if(g.auto.has(self)||!f.selectTarget(self,convert(cmd.targetId)))return false;
      this.touch(g);return true;
    }
    if(cmd.type!=='combatAttack'||g.auto.has(self)||f.turn!==self||f.isStunned(self)||
      cmd.turn!==f.turns||now<g.readyAt||now>=g.deadline)return false;
    let targets=cmd.targetIds?.map(convert);
    if(targets&&(!targets.every(id=>f.actor(id))||!cmd.skillId&&targets.length!==1))return false;
    if(targets&&cmd.skillId){
      const plan=f.targetPlan(self,cmd.skillId);
      if(!plan||targets.length>plan.required||!targets.every(id=>plan.candidates.includes(id)))return false;
      targets=f.fillTargets(plan,targets);
    }
    const requested=targets?(cmd.skillId?targets:targets[0]):null;
    const ok=this.step(g,now,false,cmd.skillId??null,requested);
    if(ok)g.missed.set(self,0);return ok;
  }
  tick(now){
    for(const g of this.groups.values()){
      const f=g.fight;
      if(!g.settled){
        const side=f.turn,owner=g.allies.find(p=>ownId(g,p)===side);
        const allAuto=f.living('player').every(id=>g.auto.has(id));
        if(allAuto&&side){
          const started=performance.now();
          for(let i=0;i<128&&!f.result&&performance.now()-started<6;i++)if(!this.step(g,now,true))break;
        }else if(g.auto.has(side)&&side)this.step(g,now,true);
        else if(now>=g.readyAt&&side){
          if(!owner||f.isStunned(side))this.step(g,now,true);
          else if(now>=g.deadline){
            const missed=(g.missed.get(side)??0)+1;g.missed.set(side,missed);
            if(missed>=3){g.auto.add(side);f.system(owner.nickname+': włączono autowalkę po 3 pominiętych turach.');}
            this.step(g,now,false);
          }
        }
      }
      if(g.settled){
        this.resolve(g,now);
        for(const p of g.allies)if(g.fallen.has(p.id)&&p.combat?.group===g&&g.resolved&&!g.votes.length&&!this.world.recovery.unconscious(p,now)&&!p.lootDelivery?.pending.length&&!this.world.offlinePlayers.has(p.id))this.finish(p,g,now);
        for(const p of g.allies)if(this.world.offlinePlayers.has(p.id)&&p.combat?.group===g&&g.resolved){
          // Rozłączenie nie anuluje walki ani łupu. Dane kolejki pozostają
          // w zapisie postaci, a czas upływa nawet bez połączenia.
          if(p.lootDelivery?.pending.length){this.solo.processLoot(p,now);this.dirty.set(p.id,p);if(p.lootDelivery.pending.length)continue;}
          this.finish(p,g,now);
          this.world.offlinePlayers.delete(p.id);this.world.party.remove(p.id,{force:true});
        }
      }
      if(g.allies.every(p=>p.combat?.group!==g))this.groups.delete(g.id);
    }
  }
  disconnect(p){
    const g=p.combat.group,self=ownId(g,p);
    g.auto.add(self);this.touch(g);
  }
  packet(p,now){
    const c=p.combat,g=c.group,f=g.fight,self=ownId(g,p),t=id=>translate(id,self);
    if(g.fallen.has(p.id)&&!g.settled)return {type:'combatState',version:p.combatVersion,character:p.character,state:null,lootView:null};
    const mapped=fn=>Object.fromEntries(f.tieOrder.map(id=>[t(id),fn(id)]));
    const plan=x=>x&&({...x,candidates:x.candidates.map(t),forced:x.forced.map(t)});
    const view={
      id:g.id,phase:'fight',turn:t(f.turn),turns:f.turns,auto:g.auto.has(self),result:f.result,
      group:true,canGroupAuto:g.leader===p.id,turnTimeMs:TURN_TIME_MS,
      reward:c.reward,loot:c.loot,readyInMs:Math.max(0,g.readyAt-now),deadlineInMs:Math.max(0,g.deadline-now),
      actors:mapped(id=>combatActorView(f,id,self)),
      formations:Object.fromEntries(['player','monster'].map(team=>[team,f.formation(team).map(x=>({...x,id:t(x.id)}))])),
      modes:mapped(id=>f.mode(id)),approaches:mapped(id=>f.approaches[id]),usedRecovery:mapped(id=>f.usedRecovery[id]),
      stunned:mapped(id=>f.isStunned(id)),
      playerTarget:t(f.getTarget(self)),playerProvoker:t(f.provoker(self)),playerCanReach:f.canReach(self,f.getTarget(self)),
      playerReachableTargets:f.enemies(self).filter(id=>f.canReach(self,id)).map(t),
      playerSkillPlans:Object.fromEntries(Object.keys(f.available[self]).map(id=>[id,plan(f.targetPlan(self,id))])),
      skills:f.available[self],skillReasons:Object.fromEntries(Object.keys(f.available[self]).map(id=>[id,f.skillReason(self,id)])),
      log:f.log.map(e=>({...e,...Object.fromEntries(['actorId','attackerId','targetId'].filter(k=>e[k]!=null).map(k=>[k,t(e[k])]))}))
    };
    const vote=this.voteFor(g,p.id),voteIndex=g.votes.indexOf(vote);
    const lootView=!g.resolved&&vote?{id:g.id+':'+voteIndex,voting:true,...vote.view(p.id,now)}:
      g.settled&&!g.resolved?{id:g.id+':waiting',voting:true,confirmed:true,confirmedCount:0,eligibleCount:0,remainingMs:Math.max(0,...g.votes.map(v=>v.deadline-now)),entries:[]}:
      g.resolved?{...(p.lootDelivery?.view(now)??{id:g.id,awarded:[],pending:[],lost:[],remainingMs:0}),notWon:g.notWon.get(p.id)??[]}:null;
    return {type:'combatState',version:p.combatVersion,character:p.character,state:view,lootView};
  }
}
