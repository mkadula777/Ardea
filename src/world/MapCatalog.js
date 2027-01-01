import {normalizePvpZone} from './PvpZones.js';
// Pozycje są wyrażone w kafelkach świata, a nie w pikselach ekranu.
// Każda nowa lokacja dostaje tu niezależny identyfikator, współrzędne,
// połączenia i przypisania tilesetów. Rzeczywista wielkość pochodzi z Tiled.
export const MAP_CATALOG = Object.freeze({
  mapa001: {
    name:'Mapa 001', safe:true,pvpZone:'safe', x:0, y:0, width:40, height:40,
    tilesets:[['rpg marker las','tiles_las'],['choinki trawa','tiles_choinki']]
  },
  mapa002: {
    name:'Mapa 002', safe:false,pvpZone:'disputed', x:5, y:44, width:30, height:40,
    tilesets:[['choinki trawa','tiles_choinki'],['miasto','tiles_miasto']]
  }
});
export const MAP_LINKS = Object.freeze([
  {from:'mapa001',to:'mapa002',fromSide:'south',toSide:'north'}
]);

function getProperty(source, names) {
  const props=source?.properties;
  if(Array.isArray(props)){
    for(const name of names){
      const p=props.find(p=>p.name===name);
      if(p)return p.value;
    }
  }else if(props){
    for(const name of names)if(Object.hasOwn(props,name))return props[name];
  }
  return undefined;
}

export function mapInfo(key,source){
  const def=MAP_CATALOG[key]||{};
  const customName=getProperty(source,['nazwaMapy','mapName','nazwa']);
  const customSafe=getProperty(source,['bezpieczna','safeZone']);
  // Jawna właściwość Tiled pvpZone wygrywa; dawne safeZone nadal działa.
  const explicit=normalizePvpZone(getProperty(source,['pvpZone','strefaPvP']));
  const legacySafe=customSafe===true||customSafe==='true',legacyUnsafe=customSafe===false||customSafe==='false';
  const pvpZone=explicit??(legacySafe?'safe':legacyUnsafe?(def.pvpZone==='disputed'?'disputed':'open'):def.pvpZone??'safe');
  const safe=pvpZone==='safe';
  return {
    key, name:typeof customName==='string'&&customName.trim()?customName.trim():def.name||key,
    safe,pvpZone,
    x:def.x??0,y:def.y??0,
    width:source?.width>0?source.width:def.width??40,
    height:source?.height>0?source.height:def.height??40,
    tileWidth:source?.tileWidth||source?.tilewidth||32,
    tileHeight:source?.tileHeight||source?.tileheight||32
  };
}

export function attachTilesets(map,key){
  const pairs=MAP_CATALOG[key]?.tilesets||[];
  return pairs.map(([name,texture])=>map.addTilesetImage(name,texture)).filter(Boolean);
}

export function readMapSource(scene,key){
  return scene.currentMapKey===key&&scene.currentMap
    ?scene.currentMap
    :scene.cache?.tilemap?.get(key)?.data;
}

export function worldLocations(scene){
  const keys=new Set(Object.keys(MAP_CATALOG));
  if(scene.currentMapKey)keys.add(scene.currentMapKey);
  return [...keys].map(key=>mapInfo(key,readMapSource(scene,key)));
}

// Współrzędne znacznika przejścia, zgodne z bieżącą regułą mapy 1/2.
// Gdy mapa nie jest jeszcze wczytana, można nadpisać offset w MAP_LINKS.
export function portalOffset(source,side){
  const layer=(source?.objects||source?.layers||[]).find(l=>typeof l.name==='string'&&
    l.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()==='przejscia');
  const horizontal=side==='south'||side==='north';
  const tileSize=horizontal?(source?.tileWidth||source?.tilewidth||32)
    :(source?.tileHeight||source?.tileheight||32);
  const length=(horizontal?source?.width:source?.height)*tileSize;
  const depth=horizontal?(source?.height||0)*(source?.tileHeight||source?.tileheight||32)
    :(source?.width||0)*(source?.tileWidth||source?.tilewidth||32);
  if(!length||!layer)return .5;
  let candidates=(layer.objects||[]).filter(o=>o.width>0&&o.height>0);
  const coord=horizontal?'y':'x',size=horizontal?'height':'width';
  if(side==='south'||side==='east'){
    candidates=candidates.filter(o=>o[coord]+o[size]>=depth-64).sort((a,b)=>b[coord]-a[coord]);
  }else candidates=candidates.sort((a,b)=>a[coord]-b[coord]);
  const o=candidates[0];
  if(!o)return .5;
  const pos=horizontal?o.x+o.width/2:o.y+o.height/2;
  return Math.max(0,Math.min(1,pos/length));
}
