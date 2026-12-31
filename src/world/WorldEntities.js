// Stałe identyfikatory oraz pozycje instancji świata (nie nazwy typów).
// Z tych danych korzysta zarówno obecny klient, jak i pierwsza mapa serwera.
export const MAP_001_ASSET='/maps/mapa1/mapka001-phaser.json';
export const PLAYER_SPAWN=Object.freeze({mapKey:'mapa001',x:400,y:300});
export const JAN_SPAWN=Object.freeze({id:'mapa001:jan:1',mapKey:'mapa001',x:500,y:300});
export const WOLF_SPAWN=Object.freeze({id:'mapa001:wilk:1',mapKey:'mapa001',x:650,y:400});
// Obiekty w pierwszym teście online są statyczne, z body z wersji lokalnej.
export const START_MAP_STATIC_OBSTACLES=Object.freeze([
  Object.freeze({x:JAN_SPAWN.x-8,y:JAN_SPAWN.y+14,width:16,height:8}),
  Object.freeze({x:WOLF_SPAWN.x-21,y:WOLF_SPAWN.y+8,width:42,height:14})
]);
