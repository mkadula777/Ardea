import {randomUUID} from 'node:crypto';
import {TurnFight} from '../src/combat/CombatEngine.js';
import {TURN_TIME_MS} from '../src/combat/TurnClock.js';
import PlayerStats from '../src/player/PlayerStats.js';
import MonsterData from '../src/monsters/MonsterData.js';
import {itemDefinition} from '../src/items/ItemCatalog.js';
import {portalArrival,playerTouchesPortal} from '../src/world/PortalGeometry.js';

const STEP_MS=350;
const recoveryDuration=p=>60000*(p.character.level<=10?1:p.character.level<=25?2:3);
const actorView=a=>({nickname:a.nickname,name:a.name,profession:a.profession,level:a.level,
  texture:a.texture,frame:a.frame,tint:a.tint,facing:a.facing,resources:a.resources});

// Tylko ten moduł uruchamia silnik pojedynku online i przyznaje nagrody.
export class WorldCombat{
  constructor(world,{random=Math.random}={}){this.world=world;this.random=random;}
  touch(p){p.combatVersion++;}
  start(p,m,now){
    if(p.combat||!m?.active||m.engagedBy||!PlayerStats.isAlive(p.character)||!this.world.canStartMonster(p,m))return false;
    const enemy=MonsterData.createMonster(m.definitionId);
    const fight=new TurnFight(p.character,enemy,this.random);
    this.world.stop(p);
    m.engagedBy=p.id;
    p.combat={id:randomUUID(),phase:'fight',monsterId:m.id,fight,readyAt:now,deadline:now+TURN_TIME_MS,reward:0,loot:[],settled:false};
    this.touch(p);return true;
  }
  release(p,c){
    const m=this.world.monsters.get(c.monsterId);
    if(m?.engagedBy!==p.id)return;
    m.engagedBy=null;
    if(m.active)m.hp=m.maxHp;
  }
  // Format wpisu w tabeli łupów: {id, quantity, chance} (szansa 0–100).
  // Nie dodajemy wilkowi wymyślonych przedmiotów: jego tabela jest pusta.
  loot(p,c){
    for(const entry of c.fight.actor('monster').loot??[]){
      const def=itemDefinition({id:entry.id});
      if(!def||!Number.isSafeInteger(entry.quantity)||entry.quantity<1||
        !Number.isFinite(entry.chance)||entry.chance<=0||entry.chance>100)continue;
      if(this.random()*100>=entry.chance)continue;
      const result=p.inventory.add(entry.id,entry.quantity);
      if(result.ok){
        c.loot.push({id:entry.id,quantity:entry.quantity});
        c.fight.system('Łup: '+def.name+' ×'+entry.quantity+'.');
      }else c.fight.system('Brak miejsca w torbie: '+def.name+'.');
    }
  }
  settle(p,c,now){
    if(!c.fight.result||c.settled)return;
    c.settled=true;c.fight.auto=false;
    const m=this.world.monsters.get(c.monsterId);
    if(c.fight.result==='win'&&m?.engagedBy===p.id&&this.world.monsters.defeat(m.id,now)){
      c.reward=c.fight.actor('monster').experience;
      PlayerStats.addExperience(p.character,c.reward);
      c.fight.system('Zwycięstwo! +'+c.reward+' EXP');
      this.loot(p,c);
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
        return this.step(p,c,now,false,cmd.skillId??null);
      case 'combatAuto':
        if(f.result||typeof cmd.enabled!=='boolean')return false;
        if(f.auto!==cmd.enabled){f.auto=cmd.enabled;this.touch(p);}
        return true;
      case 'combatFinish':
        if(!f.result||!c.settled)return false;
        PlayerStats.restoreCombatResources(p.character);
        if(f.result==='loss'){
          this.placeRecovery(p);
          c.phase='recovery';
          if(now>=c.recoveryUntil)this.completeRecovery(p);
        }else p.combat=null;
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
    if(f.auto)this.step(p,c,now,true);
    else if(now>=c.readyAt){
      if(f.turn!=='player'||f.isStunned(f.turn))this.step(p,c,now,true);
      else if(now>=c.deadline)this.step(p,c,now,false);
    }
  }
  disconnect(p){
    if(p.combat)this.release(p,p.combat);
    p.combat=null;
  }
  packet(p,now){
    const c=p.combat;
    const packet={type:'combatState',version:p.combatVersion,character:p.character,state:null};
    if(!c)return packet;
    if(c.phase==='recovery'){
      packet.state={id:c.id,phase:c.phase,remainingMs:Math.max(0,c.recoveryUntil-now)};return packet;
    }
    const f=c.fight,ids=f.tieOrder;
    packet.state={id:c.id,phase:c.phase,turn:f.turn,turns:f.turns,auto:f.auto,result:f.result,
      reward:c.reward,loot:c.loot,readyInMs:Math.max(0,c.readyAt-now),deadlineInMs:Math.max(0,c.deadline-now),
      actors:Object.fromEntries(ids.map(id=>[id,actorView(f.actor(id))])),
      formations:{player:f.formation('player'),monster:f.formation('monster')},
      modes:Object.fromEntries(ids.map(id=>[id,f.mode(id)])),
      approaches:f.approaches,usedRecovery:f.usedRecovery,
      stunned:Object.fromEntries(ids.map(id=>[id,f.isStunned(id)])),
      playerTarget:f.getTarget('player'),playerProvoker:f.provoker('player'),
      playerCanReach:f.canReach('player',f.getTarget('player')),
      skills:f.available.player,
      skillReasons:Object.fromEntries(Object.keys(f.available.player).map(id=>[id,f.skillReason('player',id)])),
      log:f.log
    };
    return packet;
  }
}
