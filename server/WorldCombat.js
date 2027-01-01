import {randomUUID} from 'node:crypto';
import {TurnFight} from '../src/combat/CombatEngine.js';
import {combatStatsView} from '../src/combat/CombatStatsView.js';
import {publicHPPercent} from '../src/combat/CombatVisibility.js';
import {TURN_TIME_MS} from '../src/combat/TurnClock.js';
import PlayerStats from '../src/player/PlayerStats.js';
import MonsterData from '../src/monsters/MonsterData.js';
import {itemDefinition} from '../src/items/ItemCatalog.js';
import {LootDelivery,LootVote,rollLoot,LOOT_TIMEOUT_MS} from '../src/items/LootRules.js';
import {portalArrival,playerTouchesPortal} from '../src/world/PortalGeometry.js';

const STEP_MS=350;
const recoveryDuration=p=>60000*(p.character.level<=10?1:p.character.level<=25?2:3);
// Projekcja jest zależna od odbiorcy. Nigdy nie serializujemy całego
// aktora przeciwnika. Obecnie online obsługuje pojedynki PvE; przy grupach
// każdy odbiorca musi dostać własną projekcję według swojej drużyny i ID.
export function combatActorView(fight,id,viewerId){
  const a=fight.actor(id);
  const visual={nickname:a.nickname,name:a.name,level:a.level,
    texture:a.texture,frame:a.frame,tint:a.tint,facing:a.facing,
    ...(a.type&&a.type!=='normal'?{rank:a.type}:{})};
  if(fight.teamOf(viewerId)!==fight.teamOf(id))
    return {...visual,hpPercent:publicHPPercent(a.resources.hp)};
  const resources=Object.fromEntries(['hp','mana','energy'].filter(key=>a.resources[key])
    .map(key=>[key,{current:a.resources[key].current,max:a.resources[key].max}]));
  if(id===viewerId)return {...visual,profession:a.profession,resources,combatStats:combatStatsView(fight,id)};
  return {...visual,resources};
}

// Tylko ten moduł uruchamia silnik pojedynku online i przyznaje nagrody.
export class WorldCombat{
  constructor(world,{random=Math.random}={}){this.world=world;this.random=random;}
  touch(p){p.combatVersion++;}
  start(p,m,now){
    if(p.combat||p.lootDelivery?.pending.length||!m?.active||m.engagedBy||!PlayerStats.isAlive(p.character)||!this.world.canStartMonster(p,m))return false;
    const enemy=MonsterData.createMonster(m.definitionId);
    const fight=new TurnFight(p.character,enemy,this.random);
    this.world.stop(p);p.lootDelivery=null;
    m.engagedBy=p.id;
    p.combat={id:randomUUID(),phase:'fight',monsterId:m.id,fight,readyAt:now,deadline:now+TURN_TIME_MS,reward:0,loot:[],settled:false,missed:0};
    this.touch(p);return true;
  }
  release(p,c){
    const m=this.world.monsters.get(c.monsterId);
    if(m?.engagedBy!==p.id)return;
    m.engagedBy=null;
    if(m.active)m.hp=m.maxHp;
  }
  // Losowanie tabeli i przyznanie to dwie niezależne operacje. Dla PvE
  // solo jeden uprawniony gracz. W przyszłości wynik LootVote dostarcza
  // identyczne wpisy do dostawy każdego zwycięzcy indywidualnie.
  loot(p,c,now){
    const enemy=c.fight.actor('monster');
    const rolled=rollLoot(enemy.loot,1,this.random);
    const entries=new LootVote(rolled,[p.id],enemy.type,now,this.random).entries
      .filter(e=>e.winner===p.id).map(({id,quantity})=>({id,quantity}));
    if(!entries.length)return;
    const delivery=p.lootDelivery=new LootDelivery(c.id,entries,now+LOOT_TIMEOUT_MS);
    p.lootExpiresEpoch=this.world.wallClock()+LOOT_TIMEOUT_MS;
    this.processLoot(p,now);
    if(delivery.pending.length)c.fight.system('Brak miejsca w torbach. Masz 20 s na zwolnienie miejsca.');
  }
  processLoot(p,now){
    const d=p.lootDelivery;
    if(!d?.pending.length)return false;
    const result=d.process(p.inventory,now),c=p.combat;
    if(c?.fight){
      c.loot=d.awarded;
      for(const e of result.awarded)c.fight.system('Zdobyto: '+itemDefinition(e).name+
        (e.quantity>1?' ×'+e.quantity:''),{effect:'loot',itemId:e.id,quantity:e.quantity});
      for(const e of result.lost)c.fight.system('Łup przepadł: '+itemDefinition(e).name+'.');
    }
    // Zapis w JSON postaci w tej samej transakcji co ekwipunek i EXP.
    // Logowanie/restart nie przedłuża dwudziestu sekund.
    if(d.pending.length)p.character.pendingLoot={id:d.id,entries:d.pending,awarded:d.awarded,
      lost:d.lost,expiresAt:p.lootExpiresEpoch};
    else delete p.character.pendingLoot;
    if(result.changed)this.touch(p);
    return result.changed;
  }
  resumeLoot(p,now){
    const saved=p.character.pendingLoot;
    if(!saved||!Array.isArray(saved.entries)||!Number.isFinite(saved.expiresAt))return;
    p.lootExpiresEpoch=saved.expiresAt;
    p.lootDelivery=new LootDelivery(saved.id,saved.entries,now+Math.max(0,saved.expiresAt-this.world.wallClock()),
      saved.awarded??[],saved.lost??[]);
    this.processLoot(p,now);
  }
  settle(p,c,now){
    if(!c.fight.result||c.settled)return;
    c.settled=true;c.fight.auto=false;
    const m=this.world.monsters.get(c.monsterId);
    if(c.fight.result==='win'&&m?.engagedBy===p.id&&this.world.monsters.defeat(m.id,now)){
      c.reward=c.fight.actor('monster').experience;
      PlayerStats.addExperience(p.character,c.reward);
      c.fight.system('Zwycięstwo! +'+c.reward+' EXP');
      this.loot(p,c,now);
    }else if(c.fight.result==='loss'){
      c.fight.system('Porażka — odrodzenie w bazie.');
      c.recoveryUntil=now+recoveryDuration(p);
      p.recoveryUntilEpoch=this.world.wallClock()+recoveryDuration(p);
    }
    this.release(p,c);
  }
  step(p,c,now,automatic,skillId=null){
    const f=c.fight;if(f.result)return false;
    const side=f.turn;
    if(!(automatic?f.autoAttack(side):f.attack(side,skillId)))return false;
    const m=this.world.monsters.get(c.monsterId);
    if(m?.engagedBy===p.id)m.hp=f.actor('monster').resources.hp.current;
    c.readyAt=now+STEP_MS;c.deadline=c.readyAt+TURN_TIME_MS;
    this.settle(p,c,now);this.touch(p);return true;
  }
  command(p,cmd,now){
    const c=p.combat;
    if(!c||cmd.fightId!==c.id||c.phase!=='fight')return false;
    const f=c.fight;
    switch(cmd.type){
      case 'combatAttack':
        if(f.result||f.auto||f.turn!=='player'||f.isStunned('player')||cmd.turn!==f.turns||
          now<c.readyAt||now>=c.deadline)return false;
        if(cmd.targetIds!==undefined)return false;
        if(!this.step(p,c,now,false,cmd.skillId??null))return false;
        c.missed=0;return true;
      case 'combatAuto':
        if(f.result||typeof cmd.enabled!=='boolean')return false;
        if(f.auto!==cmd.enabled){f.auto=cmd.enabled;if(!f.auto)c.missed=0;this.touch(p);}
        return true;
      case 'combatFinish':
        if(!f.result||!c.settled||p.lootDelivery?.pending.length)return false;
        PlayerStats.restoreCombatResources(p.character);
        if(f.result==='loss'){
          this.placeRecovery(p);
          c.phase='recovery';
          if(now>=c.recoveryUntil)this.completeRecovery(p);
        }else {p.combat=null;p.lootDelivery=null;}
        this.touch(p);return true;
      default:return false;
    }
  }
  placeRecovery(p){
    const key=this.world.maps.has('mapa002')?'mapa002':p.mapKey,map=this.world.maps.get(key);
    const origin=key==='mapa002'?(portalArrival(map.portal,map.height,key)??map.spawn):map.spawn;
    const dest=map.clear(origin.x,origin.y)&&!playerTouchesPortal(origin,map.portal)?origin:
      map.nearest(origin,q=>!playerTouchesPortal(q,map.portal));
    if(dest){this.world.stop(p);Object.assign(p,dest,{mapKey:key,direction:'down',positionVersion:p.positionVersion+1});}
  }
  completeRecovery(p){
    PlayerStats.restoreResources(p.character);p.recoveryUntilEpoch=null;p.combat=null;
  }
  resumeRecovery(p,now){
    const wallNow=this.world.wallClock();
    const until=p.recoveryUntilEpoch??(wallNow+recoveryDuration(p));
    p.recoveryUntilEpoch=until;this.placeRecovery(p);
    if(until<=wallNow){this.completeRecovery(p);this.touch(p);return;}
    p.combat={id:randomUUID(),phase:'recovery',recoveryUntil:now+(until-wallNow)};
    this.touch(p);
  }
  tick(p,now){
    const c=p.combat;if(!c)return;
    if(c.phase==='recovery'){
      if(now>=c.recoveryUntil){this.completeRecovery(p);this.touch(p);}
      return;
    }
    const f=c.fight;
    if(f.result)return;
    if(f.auto){
      const started=performance.now();
      for(let i=0;i<128&&!f.result&&performance.now()-started<6;i++)if(!this.step(p,c,now,true))break;
    }
    else if(now>=c.readyAt){
      if(f.turn!=='player'||f.isStunned(f.turn))this.step(p,c,now,true);
      else if(now>=c.deadline){
        c.missed=(c.missed??0)+1;
        if(c.missed>=3){f.auto=true;f.system('Włączono autowalkę po 3 pominiętych turach.');}
        this.step(p,c,now,false);
      }
    }
  }
  disconnect(p){
    if(p.combat)this.release(p,p.combat);
    p.combat=null;
  }
  packet(p,now){
    const c=p.combat;
    if(c?.group)return this.world.groupCombat.packet(p,now);
    const packet={type:'combatState',version:p.combatVersion,character:p.character,state:null,lootView:p.lootDelivery?.view(now)??null};
    if(!c)return packet;
    if(c.phase==='recovery'){
      packet.state={id:c.id,phase:c.phase,remainingMs:Math.max(0,Math.round(c.recoveryUntil-now))};return packet;
    }
    const f=c.fight,ids=f.tieOrder;
    packet.state={id:c.id,phase:c.phase,turnTimeMs:TURN_TIME_MS,turn:f.turn,turns:f.turns,auto:f.auto,result:f.result,
      reward:c.reward,loot:c.loot,readyInMs:Math.max(0,c.readyAt-now),deadlineInMs:Math.max(0,c.deadline-now),
      actors:Object.fromEntries(ids.map(id=>[id,combatActorView(f,id,'player')])),
      formations:{player:f.formation('player'),monster:f.formation('monster')},
      modes:Object.fromEntries(ids.map(id=>[id,f.mode(id)])),
      approaches:f.approaches,usedRecovery:f.usedRecovery,
      stunned:Object.fromEntries(ids.map(id=>[id,f.isStunned(id)])),
      playerTarget:f.getTarget('player'),playerProvoker:f.provoker('player'),
      playerCanReach:f.canReach('player',f.getTarget('player')),
      playerReachableTargets:f.enemies('player').filter(id=>f.canReach('player',id)),
      playerSkillPlans:Object.fromEntries(Object.keys(f.available.player).map(id=>[id,f.targetPlan('player',id)])),
      skills:f.available.player,
      skillReasons:Object.fromEntries(Object.keys(f.available.player).map(id=>[id,f.skillReason('player',id)])),
      log:f.log
    };
    return packet;
  }
}
