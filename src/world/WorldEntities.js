// Stałe identyfikatory oraz pozycje instancji świata (nie nazwy typów).
export const MAP_001_ASSET='/maps/mapa1/mapka001-phaser.json';
export const MAP_002_ASSET='/maps/mapa2/mapa2.tmj';
export const MAP_ASSETS=Object.freeze({mapa001:MAP_001_ASSET,mapa002:MAP_002_ASSET});
export const PLAYER_SPAWN=Object.freeze({mapKey:'mapa001',x:400,y:300});
export const JAN_SPAWN=Object.freeze({id:'mapa001:jan:1',mapKey:'mapa001',x:500,y:300});
export const WOLF_SPAWN=Object.freeze({id:'mapa001:wilk:1',mapKey:'mapa001',definitionId:'wilk',x:650,y:400});
export const MONSTER_SPAWNS=Object.freeze([WOLF_SPAWN]);
export const START_MAP_STATIC_OBSTACLES=Object.freeze([
  Object.freeze({x:JAN_SPAWN.x-8,y:JAN_SPAWN.y+14,width:16,height:8})
]);
// Body wilka: grafika 64x48, offset 11,32, rozmiar 42x14.
export const monsterBody=p=>({x:p.x-21,y:p.y+8,width:42,height:14});
