import {WorldRecovery} from './WorldRecovery.js';
import {worldDaylight,zoneState} from '../src/world/PvpZones.js';
import {pvpConsentView,updatePvpConsent,allowsPvp} from '../src/world/PvpConsent.js';
import {randomUUID} from 'node:crypto';
import {createCharacterState} from '../src/game/CharacterState.js';
import {DIRECTIONS, MAP_KEY, PLAYER_SPEED, INPUT_TIMEOUT_MS,TICK_MS} from '../src/multiplayer/Protocol.js';
import {connectedMap,playerTouchesPortal,portalArrival} from '../src/world/PortalGeometry.js';
import {WorldMonsters} from './WorldMonsters.js';
import {WorldCombat} from './WorldCombat.js';
import {WorldParty} from './WorldParty.js';
import {WorldGroupCombat} from './WorldGroupCombat.js';
import {WorldPvpCombat} from './WorldPvpCombat.js';
import {parseProgression,applyProgression} from '../src/multiplayer/ProgressionProtocol.js';
import PlayerStats from '../src/player/PlayerStats.js';
import InventorySystem from '../src/items/InventorySystem.js';
import {itemDefinition} from '../src/items/ItemCatalog.js';
import {parseInventoryCommand} from '../src/multiplayer/InventoryProtocol.js';

export class WorldSession{
  constructor(mapOrMaps,options={}){
    this.maps=mapOrMaps instanceof Map?mapOrMaps:new Map([[MAP_KEY,mapOrMaps]]);
    this.map=this.maps.get(MAP_KEY);if(!this.map)throw new Error('Brak mapy startowej.');
    this.players=new Map();this.offlinePlayers=new Map();this.groundDrops=new Map();this.nextNumber=1;this.sequence=0;this.now=0;this.wallClock=options.wallClock??Date.now;this.zoneClock=options.zoneClock??this.wallClock;
    this.monsters=new WorldMonsters(this.maps);
    this.combat=new WorldCombat(this,options);
    this.party=new WorldParty(this);this.groupCombat=new WorldGroupCombat(this,this.combat,options.random??Math.random);
    this.pvpCombat=new WorldPvpCombat(this,this.combat,this.groupCombat.dirty,options.random??Math.random);
    this.recovery=new WorldRecovery(this);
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
    const retained=this.offlinePlayers.get(id);
    if(retained){
      this.offlinePlayers.delete(id);this.players.set(id,retained);this.combat.touch(retained);return retained;
    }
    this.now=Math.max(this.now,now);
    const mapKey=record&&this.maps.has(record.mapKey)?record.mapKey:MAP_KEY,map=this.maps.get(mapKey);
    const saved=record&&!record.isNew&&{x:record.x,y:record.y};
    const pos=saved&&map.clear(saved.x,saved.y)&&!playerTouchesPortal(saved,map.portal)?saved:
      saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)?map.nearest(saved,q=>!playerTouchesPortal(q,map.portal)):
      map.spawnPoint([...this.players.values()].filter(p=>p.mapKey===mapKey));
    if(!pos)throw new Error('Brak miejsca na postać.');
    const p={id,nickname,character,inventory,accountId:record?.accountId??null,
      recoveryUntilEpoch:record?.recoveryUntilEpoch??null,combat:null,combatVersion:0,lootDelivery:null,
      mapKey,...pos,direction:'down',moving:false,input:null,inputAt:0,
      route:[],targetMonster:null,positionVersion:0};
    this.players.set(id,p);
    this.combat.resumeLoot(p,this.now);
    if(p.recoveryUntilEpoch!=null||!PlayerStats.isAlive(character))this.recovery.resume(p,this.now);
    return p;
  }
  leave(id){
    const p=this.players.get(id);if(!p)return;
    const retained=Boolean(p.combat?.group||p.combat?.pvp);
    if(retained){this.offlinePlayers.set(id,p);if(p.combat.pvp)this.pvpCombat.disconnect(p);else this.groupCombat.disconnect(p);}
    else this.combat.disconnect(p);
    this.players.delete(id);this.party.disconnect(id,retained);
  }
  stop(p){p.input=null;p.route=[];p.targetMonster=null;p.moving=false;}
  canStartMonster(p,m){
    if(!m?.active||m.engagedBy||m.mapKey!==p.mapKey||p.combat||this.recovery.active(p)||p.lootDelivery?.pending.length||!PlayerStats.isAlive(p.character))return false;
    const map=this.maps.get(p.mapKey);
    return Math.hypot(p.x-m.x,p.y-m.y)<=76&&
      map.clearSight({x:p.x,y:p.y+16},{x:m.x,y:m.y+15});
  }
  tryStartCombat(p,m,now,quick=false){
    if(!this.canStartMonster(p,m))return false;
    const {allies,enemies}=this.groupCombat.membersFor(p,m);
    if(allies.length>1||enemies.length>1){
      if(!this.groupCombat.start(p,m,now,allies,enemies))return false;
      if(quick){
        const g=p.combat.group;
        this.groupCombat.command(p,{type:g.leader===p.id?'combatGroupAuto':'combatAuto',fightId:g.id,enabled:true},now);
      }
      return true;
    }
    if(!this.combat.start(p,m,now))return false;
    if(quick)this.combat.command(p,{type:'combatAuto',fightId:p.combat.id,enabled:true},now);
    return true;
  }
  // Reguły stref są sprawdzane przy inicjacji, nie przerywają trwającego PvP.
  mapZone(mapKey){
    const epoch=this.zoneClock(),second=Math.floor(epoch/1000);
    if(this.cachedDaylightSecond!==second){this.cachedDaylightSecond=second;this.cachedDaylight=worldDaylight(epoch);}
    return {mapKey,...zoneState(this.maps.get(mapKey)?.info.pvpZone,epoch,this.cachedDaylight)};
  }
  allowsPvpByZone(a,b){
    if(!a||!b||a.id===b.id||a.mapKey!==b.mapKey||!this.maps.has(a.mapKey))return false;
    return allowsPvp(this.mapZone(a.mapKey).mode,a.character,b.character,this.wallClock());
  }
  pvpConsentAction(id,enabled){
    const p=this.players.get(id),epoch=this.wallClock();
    if(!p||typeof enabled!=='boolean')return {ok:false,changed:false,message:'Nieprawidłowa zmiana zgody PvP.'};
    if(p.combat||p.lootDelivery?.pending.length||!PlayerStats.isAlive(p.character))return {ok:false,changed:false,consent:pvpConsentView(p.character,epoch),message:'Zgodę PvP możesz zmienić tylko poza walką.'};
    const changed=updatePvpConsent(p.character,enabled,epoch),consent=pvpConsentView(p.character,epoch);
    const message=consent.pending?'Wyłączenie zgody PvP za '+Math.ceil(consent.remainingMs/1000)+' s.':consent.enabled?'Zgoda PvP włączona.':'Zgoda PvP wyłączona.';
    return {ok:true,changed,consent,message};
  }
  // Poległy członek PvE zachowuje uprawnienia do wyniku i łupu, ale
  // po przebudzeniu może chodzić po osadzie, gdy jego grupa nadal walczy.
  waitingForGroup(p){const g=p.combat?.group;return Boolean(g?.fallen?.has(p.id)&&!g.settled&&!this.recovery.unconscious(p));}
  command(id,cmd,now){
    const p=this.players.get(id);if(!p||!cmd)return false;
    this.now=Math.max(this.now,now);
    now=this.now;
    if(cmd.type==='pvpConsent')return this.pvpConsentAction(id,cmd.enabled).ok;
    if(['partyInvite','partyRespond','partyKick','partyLeave','partyInviteNearby','partyPrivacy','friendAdd','friendAddByNick','friendRespond','friendRemove','enemyAdd','enemyAddByNick','enemyRemove'].includes(cmd.type))return this.party.command(p,cmd,now);
    if(['combatAttack','combatAuto','combatFinish','combatTarget','combatGroupAuto','lootVote','lootConfirm'].includes(cmd.type)){
      if(p.combat?.pvp)return this.pvpCombat.command(p,cmd,now);
      if(p.combat?.group)return this.groupCombat.command(p,cmd,now);
      return this.combat.command(p,cmd,now);
    }
    if(this.recovery.unconscious(p)||(p.combat&&!this.waitingForGroup(p))||p.lootDelivery?.pending.length){if(cmd.type==='stop'){this.stop(p);return true;}return false;}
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
        if(this.recovery.active(p)&&door&&cmd.x>=door.x&&cmd.x<=door.x+door.width&&cmd.y>=door.y&&cmd.y<=door.y+door.height)return false;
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
      case 'engagePlayer':return this.pvpCombat.start(p,this.players.get(cmd.targetId),now);
      case 'engageMonster':{
        if(this.recovery.active(p)||p.combat)return false;
        const m=this.monsters.get(cmd.id);
        if(!m?.active||m.engagedBy||m.mapKey!==p.mapKey||p.combat||this.recovery.active(p)||p.lootDelivery?.pending.length||!PlayerStats.isAlive(p.character))return false;
        if(this.tryStartCombat(p,m,now,cmd.mode==='quick'))return true;
        if(cmd.mode!==undefined)return false; // Jawne LPM/PPM wymagają sąsiedztwa.
        this.stop(p);p.route=map.route(p,m);
        if(!p.route.length)return false;
        p.targetMonster=m.id;return true;
      }
      default:return false;
    }
  }
  progressionAction(id,raw){
    const p=this.players.get(id),cmd=parseProgression(raw);
    const fail=(message,stale=false)=>({ok:false,message,stale});
    if(!p||!cmd)return fail('Nieprawidłowa operacja rozwoju.');
    if(cmd.version!==p.combatVersion)return fail('Postać się zmieniła. Spróbuj ponownie.',true);
    if(this.recovery.unconscious(p)||(p.combat&&!this.waitingForGroup(p))||p.lootDelivery?.pending.length||!PlayerStats.isAlive(p.character))return fail('Rozwijaj postać poza walką.');
    if(!applyProgression(p.character,cmd))return fail('Nie można wykonać tej operacji.');
    this.stop(p);this.combat.touch(p);return {ok:true,message:'Zapisano rozwój postaci.'};
  }
  inventoryCheckpoint(p){
    const character=structuredClone(p.character),version=p.combatVersion,delivery=p.lootDelivery;
    const deliveryFields=delivery?structuredClone({pending:delivery.pending,awarded:delivery.awarded,lost:delivery.lost}):null;
    const c=p.combat,logLength=c?.fight?.log.length,oldLoot=c?.loot?.map(e=>({...e}));
    const ground=new Map(this.groundDrops);
    return ()=>{
      for(const key of Object.keys(p.character))if(!Object.hasOwn(character,key))delete p.character[key];
      Object.assign(p.character,character);p.inventory=new InventorySystem(p.character);
      p.combatVersion=version;p.lootDelivery=delivery;
      if(delivery)Object.assign(delivery,deliveryFields);
      if(c?.fight){c.fight.log.length=logLength;c.loot=oldLoot;}
      this.groundDrops=ground;
    };
  }
  inventoryAction(id,raw,now=this.now){
    const p=this.players.get(id),cmd=parseInventoryCommand(raw);
    const fail=(message,stale=false)=>({ok:false,message,stale});
    if(!p||!cmd)return fail('Nieprawidłowa operacja ekwipunku.');
    this.now=Math.max(this.now,now);
    this.combat.processLoot(p,this.now);
    if(cmd.version!==p.combatVersion)return fail('Ekwipunek się zmienił. Spróbuj ponownie.',true);
    const resolving=Boolean(p.lootDelivery?.pending.length);
    const freeing=['destroy','drop','move','moveToPage'].includes(cmd.action);
    if(this.recovery.unconscious(p)&&!(resolving&&freeing)||((p.combat&&!this.waitingForGroup(p))||resolving)&&!(resolving&&freeing)||(!PlayerStats.isAlive(p.character)&&!(resolving&&freeing)))
      return fail('Przedmioty można zmieniać poza walką lub zwolnić miejsce na oczekujący łup.');
    this.stop(p);
    const inv=p.inventory;let result;
    switch(cmd.action){
      case 'destroy':result=inv.remove(cmd.page,cmd.index);break;
      case 'drop':{
        if([...this.groundDrops.values()].filter(e=>e.mapKey===p.mapKey).length>=128)
          return fail('Za dużo przedmiotów na ziemi.');
        result=inv.remove(cmd.page,cmd.index);
        if(result.ok){
          const id=randomUUID();
          this.groundDrops.set(id,{id,mapKey:p.mapKey,x:p.x,y:p.y+12,itemId:result.entry.id,
            quantity:result.entry.quantity,expiresAt:this.now+120000});
          result.message='Wyrzucono: '+itemDefinition(result.entry).name+'.';
        }
        break;
      }
      case 'pickup':{
        const entry=this.groundDrops.get(cmd.dropId);
        if(!entry||entry.expiresAt<=this.now||entry.mapKey!==p.mapKey||
          Math.hypot(entry.x-p.x,entry.y-p.y)>76||!this.maps.get(p.mapKey).clearSight({x:p.x,y:p.y+16},{x:entry.x,y:entry.y}))return fail('Podejdź do przedmiotu.');
        result=inv.add(entry.itemId,entry.quantity);
        if(result.ok){this.groundDrops.delete(entry.id);result.message='Podniesiono: '+itemDefinition(entry.itemId).name+'.';}
        break;
      }
      case 'activate':result=inv.activate(cmd.page,cmd.index);break;
      case 'move':result=inv.move(cmd.page,cmd.index,cmd.toPage,cmd.toIndex);break;
      case 'moveToPage':result=inv.moveToPage(cmd.page,cmd.index,cmd.toPage);break;
      case 'unequip':result=inv.unequip(cmd.key,cmd.toPage===undefined?null:{page:cmd.toPage,index:cmd.toIndex});break;
    }
    // Wspólny numer rewizji prywatnego stanu postaci obejmuje teraz również
    // ekwipunek; każda zmiana walki/łupu także unieważnia stary widok torby.
    if(result.ok){p.combatVersion++;this.combat.processLoot(p,this.now);}
    return result;
  }
  transition(p,map){
    if(this.recovery.blockPortal(p,map))return false;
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
    this.party.prune(now);
    for(const p of this.players.values())this.recovery.tick(p,now);
    this.groupCombat.tick(now);this.pvpCombat.tick(now);
    for(const [id,entry] of this.groundDrops)if(now>=entry.expiresAt)this.groundDrops.delete(id);
    for(const p of this.players.values()){
      const map=this.maps.get(p.mapKey);
      if(changed.has(p.mapKey)&&!map.clear(p.x,p.y)){
        // Jeżeli ktoś stał na spawnie, przesuń go do najbliższego wolnego punktu.
        const dest=map.nearest(p,q=>!playerTouchesPortal(q,map.portal));
        if(dest){this.stop(p);Object.assign(p,dest);p.positionVersion++;}
      }
      if(p.lootDelivery?.pending.length&&now>=p.lootDelivery.deadline)this.combat.processLoot(p,now);
      if(p.lootDelivery?.pending.length){this.stop(p);continue;}
      if(p.combat&&!p.combat.group&&!p.combat.pvp)this.combat.tick(p,now);
      if(this.recovery.unconscious(p)||(p.combat&&!this.waitingForGroup(p))){this.stop(p);continue;}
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
    return {type:'snapshot',seq:this.sequence,onlineCount:this.players.size,...(self?{partyState:this.party.view(id),mapZone:this.mapZone(self.mapKey),pvpConsent:pvpConsentView(self.character,this.wallClock()),recovery:this.recovery.view(self)}:{}),
      players:[...this.players.values()].filter(p=>!mapKey||p.mapKey===mapKey)
        .map(p=>{const {id,nickname,mapKey,x,y,direction,moving,positionVersion}=p;return {id,nickname,mapKey,x,y,direction,moving,positionVersion,busy:Boolean(p.combat||this.recovery.active(p)||p.lootDelivery?.pending.length),unconscious:this.recovery.unconscious(p)};}),
      monsters:this.monsters.snapshot(mapKey,this.now),
      groundDrops:[...this.groundDrops.values()].filter(e=>!mapKey||e.mapKey===mapKey).map(({expiresAt,...e})=>e)};
  }
}
