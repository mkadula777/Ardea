import PlayerStats from '../src/player/PlayerStats.js';
import {playerTouchesPortal} from '../src/world/PortalGeometry.js';
import {pvpRecoveryDuration} from '../src/world/PvpRules.js';

export const UNCONSCIOUS_MS=30000;
// Dotychczasowy czas PvE na niskich poziomach pozostaje bez zmian.
export const pveRecoveryDuration=level=>60000*(level<=10?1:level<=25?2:3);
export class WorldRecovery{
  constructor(world){this.world=world;}
  active(p){return p.recoveryUntil!=null;}
  unconscious(p,now=this.world.now){return this.active(p)&&p.unconsciousUntil!=null&&now<p.unconsciousUntil;}
  place(p){
    const map=[...this.world.maps.values()].find(m=>m.info.pvpZone==='safe')??this.world.map;
    const dest=map.clear(map.spawn.x,map.spawn.y)&&!playerTouchesPortal(map.spawn,map.portal)?map.spawn:
      map.nearest(map.spawn,q=>!playerTouchesPortal(q,map.portal));
    if(dest){this.world.stop(p);Object.assign(p,dest,{mapKey:map.key,direction:'down',positionVersion:p.positionVersion+1});}
  }
  begin(p,now,{pvp=false}={}){
    // Nie resetuj trwającej rekonwalescencji przy zamykaniu okna ani relogu.
    if(this.active(p))return false;
    const duration=(pvp?pvpRecoveryDuration:pveRecoveryDuration)(p.character.level),epoch=this.world.wallClock();
    p.recoveryUntil=now+duration;p.unconsciousUntil=now+UNCONSCIOUS_MS;
    p.recoveryUntilEpoch=epoch+duration;p.character.unconsciousUntilEpoch=epoch+UNCONSCIOUS_MS;
    if(pvp)p.character.pvpRecovery=true;
    this.place(p);this.world.combat.touch(p);this.world.groupCombat.dirty.set(p.id,p);return true;
  }
  resume(p,now){
    const epoch=this.world.wallClock();
    const until=p.recoveryUntilEpoch??(epoch+(p.character.pvpRecovery?pvpRecoveryDuration(p.character.level):pveRecoveryDuration(p.character.level)));
    const remaining=Math.max(0,until-epoch);
    const old=p.character.unconsciousUntilEpoch;
    const downUntil=Number.isFinite(old)?old:PlayerStats.isAlive(p.character)?epoch:Math.min(until,epoch+UNCONSCIOUS_MS);
    p.recoveryUntil=now+remaining;p.recoveryUntilEpoch=until;
    p.unconsciousUntil=PlayerStats.isAlive(p.character)&&downUntil<=epoch?null:now+Math.min(remaining,Math.max(0,downUntil-epoch));
    if(p.unconsciousUntil!=null&&p.unconsciousUntil>now||this.world.maps.get(p.mapKey)?.info.pvpZone!=='safe')this.place(p);
    this.tick(p,now);this.world.combat.touch(p);
  }
  tick(p,now){
    if(!this.active(p))return false;
    let changed=false;
    if(p.unconsciousUntil!=null&&now>=p.unconsciousUntil){
      PlayerStats.restoreResources(p.character);
      p.unconsciousUntil=null;delete p.character.unconsciousUntilEpoch;changed=true;
    }
    if(now>=p.recoveryUntil){
      p.recoveryUntil=null;p.recoveryUntilEpoch=null;p.unconsciousUntil=null;
      delete p.character.unconsciousUntilEpoch;delete p.character.pvpRecovery;
      changed=true;
    }
    if(changed){this.world.combat.touch(p);this.world.groupCombat.dirty.set(p.id,p);}
    return changed;
  }
  view(p,now=this.world.now){
    return this.active(p)?{remainingMs:Math.max(0,Math.round(p.recoveryUntil-now)),
      unconsciousMs:Math.max(0,Math.round((p.unconsciousUntil??now)-now))}:null;
  }
  blockPortal(p,map){
    if(!this.active(p)||!playerTouchesPortal(p,map.portal))return false;
    const dest=map.nearest(p,q=>!playerTouchesPortal(q,map.portal));
    this.world.stop(p);
    if(dest)Object.assign(p,dest,{positionVersion:p.positionVersion+1});
    return true;
  }
}
