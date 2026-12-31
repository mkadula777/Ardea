import {MAP_LINKS,portalOffset,mapInfo} from './MapCatalog.js';

export function connectedMap(key){
  const link=MAP_LINKS.find(l=>l.from===key||l.to===key);
  return link?(link.from===key?link.to:link.from):null;
}

// Te same współrzędne drzwi i strefy kontaktu w Node.js i Phaserze.
export function portalRect(source,key){
  const link=MAP_LINKS.find(l=>l.from===key||l.to===key);if(!link)return null;
  const side=link.from===key?link.fromSide:link.toSide;
  const info=mapInfo(key,source);
  const w=source?.widthInPixels??info.width*info.tileWidth;
  const h=source?.heightInPixels??info.height*info.tileHeight;
  const center=portalOffset(source,side)*w;
  return {x:center-40,y:side==='south'?h-48:0,width:80,height:48};
}
export function portalZone(portal){
  return portal?{x:portal.x+8,y:portal.y+12,width:64,height:24}:null;
}
export function playerTouchesPortal(p,portal){
  const z=portalZone(portal);if(!z)return false;
  return p.x-10<z.x+z.width&&p.x+10>z.x&&p.y+8<z.y+z.height&&p.y+24>z.y;
}
export function portalArrival(portal,mapHeight,key){
  return portal?{x:portal.x+40,y:key==='mapa001'?mapHeight-96:80}:null;
}
