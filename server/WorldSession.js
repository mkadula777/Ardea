import {randomUUID} from 'node:crypto';
import {createCharacterState} from '../src/game/CharacterState.js';
import {DIRECTIONS, MAP_KEY, PLAYER_SPEED, INPUT_TIMEOUT_MS,TICK_MS} from '../src/multiplayer/Protocol.js';

export class WorldSession{
  constructor(map){
    this.map=map;this.players=new Map();this.nextNumber=1;this.sequence=0;
  }
  join(){
    const id=randomUUID(),nickname='Gracz '+this.nextNumber++;
    const {character}=createCharacterState({id,nickname});
    const p={id,nickname,character,mapKey:MAP_KEY,...this.map.spawnPoint([...this.players.values()]),direction:'down',moving:false,input:null,inputAt:0,route:[]};
    this.players.set(id,p);return p;
  }
  leave(id){this.players.delete(id);}
  command(id,cmd,now){
    const p=this.players.get(id);if(!p||!cmd)return false;
    switch(cmd.type){
      case 'move':
        if(!Object.hasOwn(DIRECTIONS,cmd.direction))return false;
        p.route=[];p.input=cmd.direction;p.inputAt=now;return true;
      case 'go':
        if(!Number.isFinite(cmd.x)||!Number.isFinite(cmd.y))return false;
        p.input=null;
        p.route=this.map.route(p,cmd);return true;
      case 'stop':p.input=null;p.route=[];p.moving=false;return true;
      default:return false;
    }
  }
  tick(now){
    const step=PLAYER_SPEED*TICK_MS/1000;
    for(const p of this.players.values()){
      let dx=0,dy=0,limit=step;
      if(p.input&&now-p.inputAt>=INPUT_TIMEOUT_MS)p.input=null;
      if(p.input)[dx,dy]=DIRECTIONS[p.input];
      else if(p.route.length){
        // Usuwamy już osiągnięte punkty.
        while(p.route.length&&p.route[0].x===p.x&&p.route[0].y===p.y)p.route.shift();
        const q=p.route[0];
        if(q){
          dx=Math.sign(q.x-p.x);dy=Math.sign(q.y-p.y);
          if(dx&&dy){p.route=[];dx=0;dy=0;}
          else limit=Math.min(step,Math.abs(q.x-p.x)+Math.abs(q.y-p.y));
        }
      }
      const before={x:p.x,y:p.y};
      if(dx||dy){
        p.direction=dx>0?'right':dx<0?'left':dy>0?'down':'up';
        const q=this.map.advance(p,dx,dy,limit);
        Object.assign(p,q);
        if(p.route.length&&p.x===p.route[0].x&&p.y===p.route[0].y)p.route.shift();
        else if(p.route.length&&p.x===before.x&&p.y===before.y)p.route=[];
      }
      p.moving=p.x!==before.x||p.y!==before.y;
    }
    this.sequence++;
  }
  snapshot(){
    return {type:'snapshot',seq:this.sequence,players:[...this.players.values()].map(({id,nickname,mapKey,x,y,direction,moving})=>({id,nickname,mapKey,x,y,direction,moving}))};
  }
}
