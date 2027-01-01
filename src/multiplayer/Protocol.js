// Wspólny kontrakt wiadomości. Klient przesyła intencje, nigdy własny stan.
import {parseInventoryCommand} from './InventoryProtocol.js';
export const PROTOCOL_VERSION=7;
export const CHAT_HISTORY_MS=10*60*1000;
export const CHAT_HISTORY_LIMIT=200;
export const SOCKET_PATH='/ardea-ws';
export const TICK_MS=50;
export const PLAYER_SPEED=180;
export const INPUT_TIMEOUT_MS=400;
export const MAP_KEY='mapa001';
export const DIRECTIONS=Object.freeze({
  up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]
});
export const isDirection=v=>typeof v==='string'&&Object.hasOwn(DIRECTIONS,v);
export function parseCommand(raw){
  let x;
  try{x=JSON.parse(raw);}catch{return null;}
  if(!x||typeof x!=='object'||Array.isArray(x))return null;
  switch(x.type){
    case 'move':return isDirection(x.direction)?{type:'move',direction:x.direction}:null;
    case 'go':return Number.isFinite(x.x)&&Number.isFinite(x.y)&&Math.abs(x.x)<=1e6&&Math.abs(x.y)<=1e6?{type:'go',x:x.x,y:x.y}:null;
    case 'stop':return {type:'stop'};
    case 'logout':return {type:'logout'};
    case 'inventory':return parseInventoryCommand(x);
    case 'engageMonster':return typeof x.id==='string'&&x.id.length>0&&x.id.length<=100?{type:'engageMonster',id:x.id}:null;
    case 'combatAttack':{
      if(typeof x.fightId!=='string'||x.fightId.length!==36||!Number.isSafeInteger(x.turn)||x.turn<0||
        (x.skillId!=null&&(typeof x.skillId!=='string'||x.skillId.length>64)))return null;
      return {type:'combatAttack',fightId:x.fightId,turn:x.turn,skillId:x.skillId??null};
    }
    case 'combatAuto':
      return typeof x.fightId==='string'&&x.fightId.length===36&&typeof x.enabled==='boolean'?{type:'combatAuto',fightId:x.fightId,enabled:x.enabled}:null;
    case 'combatFinish':
      return typeof x.fightId==='string'&&x.fightId.length===36?{type:'combatFinish',fightId:x.fightId}:null;
    case 'chat':{
      if(typeof x.body!=='string'||x.body.length>200||!['Ogólny','Lokalny'].includes(x.channel))return null;
      const body=x.body.trim();
      return body?{type:'chat',body,channel:x.channel}:null;
    }
    default:return null;
  }
}
