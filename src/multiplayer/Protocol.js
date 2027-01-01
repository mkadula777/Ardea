// Wspólny kontrakt wiadomości. Klient przesyła intencje, nigdy własny stan.
import {parseInventoryCommand} from './InventoryProtocol.js';
import {parseProgression} from './ProgressionProtocol.js';
import {normalizeNickname} from './AuthProtocol.js';
export const PROTOCOL_VERSION=15;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const actorId=v=>typeof v==='string'&&/^(player|monster)(:[2-6])?$/.test(v);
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
    case 'progression':return parseProgression(x);
    case 'partyInvite':
    case 'friendAdd':
    case 'friendRemove':
    case 'enemyAdd':
    case 'enemyRemove':
    case 'partyKick':return uuid(x.targetId)?{type:x.type,targetId:x.targetId}:null;
    case 'friendAddByNick':case 'enemyAddByNick':{
      const nickname=normalizeNickname(x.nickname);return nickname?{type:x.type,nickname}:null;
    }
    case 'partyInviteNearby':return {type:x.type};
    case 'pvpConsent':return typeof x.enabled==='boolean'?{type:x.type,enabled:x.enabled}:null;
    case 'partyPrivacy':return ['all','friends','none'].includes(x.mode)?{type:x.type,mode:x.mode}:null;
    case 'partyLeave':return {type:x.type};
    case 'friendRespond':
    case 'partyRespond':return uuid(x.token)&&typeof x.accept==='boolean'?{type:x.type,token:x.token,accept:x.accept}:null;
    case 'combatTarget':return uuid(x.fightId)&&actorId(x.targetId)?{type:x.type,fightId:x.fightId,targetId:x.targetId}:null;
    case 'combatGroupAuto':return uuid(x.fightId)?{type:x.type,fightId:x.fightId}:null;
    case 'lootVote':return uuid(x.fightId)&&Number.isInteger(x.round)&&x.round>=0&&x.round<6&&Number.isSafeInteger(x.index)&&x.index>=0&&x.index<256&&typeof x.wants==='boolean'?{type:x.type,fightId:x.fightId,round:x.round,index:x.index,wants:x.wants}:null;
    case 'lootConfirm':return uuid(x.fightId)&&Number.isInteger(x.round)&&x.round>=0&&x.round<6?{type:x.type,fightId:x.fightId,round:x.round}:null;
    case 'engagePlayer':return uuid(x.targetId)?{type:'engagePlayer',targetId:x.targetId}:null;
    case 'engageMonster':return typeof x.id==='string'&&x.id.length>0&&x.id.length<=100&&(x.mode===undefined||['manual','quick'].includes(x.mode))?{type:'engageMonster',id:x.id,...(x.mode===undefined?{}:{mode:x.mode})}:null;
    case 'combatAttack':{
      if(typeof x.fightId!=='string'||x.fightId.length!==36||!Number.isSafeInteger(x.turn)||x.turn<0||
        (x.skillId!=null&&(typeof x.skillId!=='string'||x.skillId.length>64)))return null;
      if(x.targetIds!==undefined&&(!Array.isArray(x.targetIds)||x.targetIds.length>6||!x.targetIds.every(actorId)||new Set(x.targetIds).size!==x.targetIds.length))return null;
      return {type:'combatAttack',fightId:x.fightId,turn:x.turn,skillId:x.skillId??null,...(x.targetIds===undefined?{}:{targetIds:x.targetIds})};
    }
    case 'combatAuto':
      return typeof x.fightId==='string'&&x.fightId.length===36&&typeof x.enabled==='boolean'?{type:'combatAuto',fightId:x.fightId,enabled:x.enabled}:null;
    case 'combatFinish':
      return typeof x.fightId==='string'&&x.fightId.length===36?{type:'combatFinish',fightId:x.fightId}:null;
    case 'chat':{
      if(typeof x.body!=='string'||x.body.length>200||!['Ogólny','Lokalny','Grupa','Prywatny'].includes(x.channel))return null;
      const body=x.body.trim();
      return body&&(x.channel!=='Prywatny'||uuid(x.targetId))?{type:'chat',body,channel:x.channel,...(x.channel==='Prywatny'?{targetId:x.targetId}:{})}:null;
    }
    default:return null;
  }
}
