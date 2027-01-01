import {PROFESSIONS} from '../player/PlayerStats.js';

export function normalizeLogin(value){
  if(typeof value!=='string')return null;
  const name=value.trim().toLowerCase();
  return /^[a-z0-9_]{3,24}$/.test(name)?name:null;
}
export function normalizeNickname(value){
  if(typeof value!=='string')return null;
  const name=value.normalize('NFC').trim().replace(/ +/g,' ');
  return name.length>=3&&name.length<=24&&/^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*$/u.test(name)?name:null;
}
export const nicknameKey=name=>name.normalize('NFC').toLocaleLowerCase('pl-PL');
export function parseAuth(raw){
  let x;try{x=JSON.parse(raw);}catch{return null;}
  if(!x||typeof x!=='object'||Array.isArray(x)||!['login','register'].includes(x.type))return null;
  const login=normalizeLogin(x.login);
  if(!login||typeof x.password!=='string'||x.password.length<8||x.password.length>128)return null;
  if(x.type==='login')return {type:'login',login,password:x.password};
  const nickname=normalizeNickname(x.nickname);
  if(!nickname||typeof x.profession!=='string'||!Object.hasOwn(PROFESSIONS,x.profession))return null;
  return {type:'register',login,password:x.password,nickname,profession:x.profession};
}
