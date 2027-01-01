import {randomUUID} from 'node:crypto';
import {createCharacterState} from '../src/game/CharacterState.js';
import {DIRECTIONS, MAP_KEY, PLAYER_SPEED, INPUT_TIMEOUT_MS,TICK_MS} from '../src/multiplayer/Protocol.js';
import {connectedMap,playerTouchesPortal,portalArrival} from '../src/world/PortalGeometry.js';
import {WorldMonsters} from './WorldMonsters.js';
import {WorldCombat} from './WorldCombat.js';
import PlayerStats from '../src/player/PlayerStats.js';
import InventorySystem from '../src/items/InventorySystem.js';

export class WorldSession{
  constructor(mapOrMaps,options={}){
    this.maps=mapOrMaps instanceof Map?mapOrMaps:new Map([[MAP_KEY,mapOrMaps]]);
    this.map=this.maps.get(MAP_KEY);if(!this.map)throw new Error('Brak mapy startowej.');
    this.players=new Map();this.nextNumber=1;this.sequence=0;this.now=0;this.wallClock=options.wallClock??Date.now;
    this.monsters=new WorldMonsters(this.maps);
    this.combat=new WorldCombat(this,options);
  }
  join(record=null,now=this.now){
    // Świat samodzielny w testach może utworzyć postać techniczną; serwer
    // sieciowy dołącza gracza wyłącznie z uwierzytelnionym rekordem konta.
    let id,nickname,character,inventory;
    if(record){
      character=record.character;id=character.id;nickname=character.nickname;
      inventory=new InventorySystem(character);
    }else{
      id=randomUUID();nickname='Gracz '+this.nextNumber++;
      ({character,inventory}=createCharacterState({id,nickname}));
    }
    if(this.players.has(id))throw new Error('Postać jest już online.');
    this.now=Math.max(this.now,now);
    const mapKey=record&&this.maps.has(record.mapKey)?record.mapKey:MAP_KEY,map=this.maps.get(mapKey);
    const saved=record&&!record.isNew&&{x:record.x,y:record.y};
    const pos=saved&&map.clear(saved.x,saved.y)&&!playerTouchesPortal(saved,map.portal)?saved:
      saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)?map.nearest(saved,q=>!playerTouchesPortal(q,map.portal)):
      map.spawnPoint([...this.players.values()].filter(p=>p.mapKey===mapKey));
    if(!pos)throw new Error('Brak miejsca na postać.');
    const p={id,nickname,character,inventory,accountId:record?.accountId??null,
      recoveryUntilEpoch:record?.recoveryUntilEpoch??null,combat:null,combatVersion:0,
      mapKey,...pos,direction:'down',moving:false,input:null,inputAt:0,
      route:[],targetMonster:null,positionVersion:0};
    this.players.set(id,p);
    if(p.recoveryUntilEpoch!=null||!PlayerStats.isAlive(character))this.combat.resumeRecovery(p,this.now);
    return p;
  }
  leave(id){const p=this.players.get(id);if(p)this.combat.disconnect(p);this.players.delete(id);}
  stop(p){p.input=null;p.route=[];p.targetMonster=null;p.moving=false;}
  canStartMonster(p,m){
    if(!m?.active||m.engagedBy||m.mapKey!==p.mapKey||p.combat||!PlayerStats.isAlive(p.character))return false;
    const map=this.maps.get(p.mapKey);
    return Math.hypot(p.x-m.x,p.y-m.y)<=76&&
      map.clearSight({x:p.x,y:p.y+16},{x:m.x,y:m.y+15});
  }
  tryStartCombat(p,m,now){
    return this.combat.start(p,m,now);
  }
  command(id,cmd,now){
    const p=this.players.get(id);if(!p||!cmd)return false;
    this.now=Math.max(this.now,now);
    now=this.now;
    if(['combatAttack','combatAuto','combatFinish'].includes(cmd.type))return this.combat.command(p,cmd,now);
    if(p.combat){if(cmd.type==='stop'){this.stop(p);return true;}return false;}
    if(!PlayerStats.isAlive(p.character))return false;
    const map=this.maps.get(p.mapKey);
    switch(cmd.type){
      case 'move':
        if(!Object.hasOwn(DIRECTIONS,cmd.direction))return false;
        this.stop(p);p.input=cmd.direction;p.inputAt=now;return true;
      case 'go':
        if(!Number.isFinite(cmd.x)||!Number.isFinite(cmd.y))return false;
        this.stop(p);
        const door=map.portal;
        if(door&&this.maps.has(connectedMap(p.mapKey))&&cmd.x>=door.x&&cmd.x<=door.x+door.width&&cmd.y>=door.y&&cmd.y<=door.y+door.height){
          const north=p.mapKey!=='mapa001';
          p.route=map.route(p,{x:door.x+40,y:north?24:map.height-32});
          // Górny portal: środek siatki y=28 może tylko dotykać strefy.
          // Domykamy 4 piksele rzeczywistym ruchem, a nie teleportacją.
          const q=p.route.at(-1)??p;
          const entry={x:q.x,y:24};
          if(north&&q.y<=32&&playerTouchesPortal(entry,door)&&!playerTouchesPortal(q,door)&&
            map.axisClear(q.x,q.y,entry.x,entry.y))p.route.push(entry);
        }else p.route=map.route(p,cmd);
        return true;
      case 'stop':this.stop(p);return true;
      case 'engageMonster':{
        const m=this.monsters.get(cmd.id);
        if(!m?.active||m.engagedBy||m.mapKey!==p.mapKey||p.combat||!PlayerStats.isAlive(p.character))return false;
        if(this.tryStartCombat(p,m,now))return true;
        this.stop(p);p.route=map.route(p,m);
        if(!p.route.length)return false;
        p.targetMonster=m.id;return true;
      }
      default:return false;
    }
  }
  transition(p,map){
    const key=connectedMap(p.mapKey),next=this.maps.get(key);
    if(!next||!playerTouchesPortal(p,map.portal))return false;
    const arrival=portalArrival(next.portal,next.height,key);if(!arrival)return false;
    const dest=next.clear(arrival.x,arrival.y)&&!playerTouchesPortal(arrival,next.portal)?arrival:
      next.nearest(arrival,q=>!playerTouchesPortal(q,next.portal));
    if(!dest)return false;
    this.stop(p);Object.assign(p,dest,{mapKey:key,direction:key===MAP_KEY?'up':'down',positionVersion:p.positionVersion+1});
    return true;
  }
  tick(now){
    this.now=Math.max(this.now,now);now=this.now;
    // Respawn nie zależy od liczby graczy ani obecności na mapie.
    const changed=this.monsters.tick(now);
    for(const p of this.players.values()){
      const map=this.maps.get(p.mapKey);
      if(changed.has(p.mapKey)&&!map.clear(p.x,p.y)){
        // Jeżeli ktoś stał na spawnie, przesuń go do najbliższego wolnego punktu.
        const dest=map.nearest(p,q=>!playerTouchesPortal(q,map.portal));
        if(dest){this.stop(p);Object.assign(p,dest);p.positionVersion++;}
      }
      if(p.combat){this.combat.tick(p,now);this.stop(p);continue;}
      let dx=0,dy=0,limit=PLAYER_SPEED*TICK_MS/1000;
      if(p.input&&now-p.inputAt>=INPUT_TIMEOUT_MS)p.input=null;
      if(p.targetMonster){
        const m=this.monsters.get(p.targetMonster);
        if(!m?.active||m.engagedBy||m.mapKey!==p.mapKey)this.stop(p);
        else if(this.tryStartCombat(p,m,now))continue;
      }
      if(p.input)[dx,dy]=DIRECTIONS[p.input];
      else if(p.route.length){
        while(p.route.length&&p.route[0].x===p.x&&p.route[0].y===p.y)p.route.shift();
        const q=p.route[0];
        if(q){
          dx=Math.sign(q.x-p.x);dy=Math.sign(q.y-p.y);
          if(dx&&dy){this.stop(p);dx=0;dy=0;}
          else limit=Math.min(limit,Math.abs(q.x-p.x)+Math.abs(q.y-p.y));
        }
      }
      const before={x:p.x,y:p.y};
      if(dx||dy){
        p.direction=dx>0?'right':dx<0?'left':dy>0?'down':'up';
        Object.assign(p,map.advance(p,dx,dy,limit));
        if(p.route.length&&p.x===p.route[0].x&&p.y===p.route[0].y)p.route.shift();
        else if(p.route.length&&p.x===before.x&&p.y===before.y)p.route=[];
      }
      p.moving=p.x!==before.x||p.y!==before.y;
      if(this.transition(p,map))continue;
      if(p.targetMonster){
        const m=this.monsters.get(p.targetMonster);
        if(!this.tryStartCombat(p,m,now)&&!p.route.length)p.targetMonster=null;
      }
    }
    this.sequence++;
  }
  snapshot(id=null){
    const self=id?this.players.get(id):null,mapKey=self?.mapKey;
    return {type:'snapshot',seq:this.sequence,onlineCount:this.players.size,
      players:[...this.players.values()].filter(p=>!mapKey||p.mapKey===mapKey)
        .map(({id,nickname,mapKey,x,y,direction,moving,positionVersion})=>({id,nickname,mapKey,x,y,direction,moving,positionVersion})),
      monsters:this.monsters.snapshot(mapKey,this.now)};
  }
}
