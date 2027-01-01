import PlayerStats from '../player/PlayerStats.js';
import {learnSkill,selectBuild,SKILL_DEFS} from '../skills/SkillSystem.js';

export function parseProgression(x){
  if(!x||x.type!=='progression'||!Number.isSafeInteger(x.version)||x.version<0||
    !Number.isSafeInteger(x.requestId)||x.requestId<1)return null;
  const base={type:'progression',version:x.version,requestId:x.requestId,action:x.action};
  if(x.action==='stat'&&['strength','dexterity','intelligence'].includes(x.stat))return {...base,stat:x.stat};
  if(x.action==='build'&&Number.isInteger(x.index)&&x.index>=0&&x.index<3)return {...base,index:x.index};
  if(x.action==='learn'&&typeof x.skillId==='string'&&Object.hasOwn(SKILL_DEFS,x.skillId)&&Number.isInteger(x.index)&&x.index>=0&&x.index<3)
    return {...base,skillId:x.skillId,index:x.index};
  return null;
}
export function applyProgression(c,cmd){
  switch(cmd.action){
    case 'stat':return PlayerStats.spendStatPoint(c,cmd.stat,1);
    case 'build':if(!selectBuild(c,cmd.index))return false;break;
    case 'learn':if(!learnSkill(c,cmd.skillId,cmd.index))return false;break;
    default:return false;
  }
  PlayerStats.updateResources(c);return true;
}
