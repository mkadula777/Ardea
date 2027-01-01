import MonsterData from '../src/monsters/MonsterData.js';
import {publicHPPercent} from '../src/combat/CombatVisibility.js';
import {MONSTER_SPAWNS,monsterBody} from '../src/world/WorldEntities.js';

export class WorldMonsters{
  constructor(maps){
    this.maps=maps;this.instances=new Map();
    for(const spawn of MONSTER_SPAWNS){
      const map=maps.get(spawn.mapKey);if(!map)continue;
      const stats=MonsterData.createMonster(spawn.definitionId);
      // Jeżeli edytowana mapa zasłoniła spawn, znajdź najbliższe wolne miejsce.
      const pos=map.rectClear(monsterBody(spawn))?{x:spawn.x,y:spawn.y}:
        map.nearest(spawn,p=>map.rectClear(monsterBody(p)));
      if(!pos)throw new Error('Brak wolnego miejsca na spawn: '+spawn.id);
      this.instances.set(spawn.id,{...spawn,...pos,name:stats.name,level:stats.level,
        texture:stats.texture,rank:stats.type??'normal',grouped:Boolean(spawn.groupId),hp:stats.resources.hp.current,maxHp:stats.resources.hp.max,
        respawnMs:stats.respawnSeconds*1000,active:true,respawnAt:null,engagedBy:null});
    }
    for(const key of maps.keys())this.refreshCollisions(key);
  }
  get(id){return this.instances.get(id);}
  refreshCollisions(key){
    const map=this.maps.get(key);if(!map)return;
    map.setDynamicObstacles([...this.instances.values()].filter(m=>m.active&&m.mapKey===key).map(monsterBody));
  }
  defeat(id,now){
    const m=this.get(id);if(!m?.active)return false;
    m.active=false;m.hp=0;m.respawnAt=now+m.respawnMs;
    this.refreshCollisions(m.mapKey);return true;
  }
  tick(now){
    const changed=new Set();
    for(const m of this.instances.values()){
      if(m.active||m.respawnAt==null||now<m.respawnAt)continue;
      m.active=true;m.hp=m.maxHp;m.respawnAt=null;changed.add(m.mapKey);
    }
    for(const key of changed)this.refreshCollisions(key);
    return changed;
  }
  snapshot(mapKey,now){
    return [...this.instances.values()].filter(m=>!mapKey||m.mapKey===mapKey).map(m=>({
      id:m.id,definitionId:m.definitionId,mapKey:m.mapKey,x:m.x,y:m.y,name:m.name,level:m.level,texture:m.texture,
      rank:m.rank,grouped:m.grouped,active:m.active,engaged:Boolean(m.engagedBy),hpPercent:publicHPPercent({current:m.hp,max:m.maxHp}),respawnInMs:m.active?0:Math.min(m.respawnMs,Math.max(0,Math.ceil(m.respawnAt-now)))
    }));
  }
}
