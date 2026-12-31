export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const MARKER_COLORS=Object.freeze({
  self:'#e2bd4f',npc:'#7cc3e3',monster:'#d76c65',player:'#8ed19a'
});
export const SAFE_EXTRA_TILES=3;

export function fitRect(w,h,areaWidth,areaHeight,pad=0){
  if(!(w>0&&h>0&&areaWidth>2*pad&&areaHeight>2*pad))return {x:0,y:0,w:0,h:0};
  const s=Math.min((areaWidth-2*pad)/w,(areaHeight-2*pad)/h);
  return {x:(areaWidth-w*s)/2,y:(areaHeight-h*s)/2,w:w*s,h:h*s};
}

export function clipRect(rect,width,height){
  const x=clamp(rect.x,0,width), y=clamp(rect.y,0,height);
  const right=clamp(rect.x+rect.w,0,width),bottom=clamp(rect.y+rect.h,0,height);
  return {x,y,w:Math.max(0,right-x),h:Math.max(0,bottom-y)};
}

export function visibleWorld(camera,mapW,mapH){
  const zoomX=camera.zoomX||camera.zoom||1,zoomY=camera.zoomY||camera.zoom||1;
  const w=camera.width/zoomX,h=camera.height/zoomY;
  // U Phasera scrollX/Y to przesunięcie przed powiększeniem.
  const x=camera.scrollX+camera.width/2-w/2;
  const y=camera.scrollY+camera.height/2-h/2;
  return clipRect({x,y,w,h},mapW,mapH);
}

export function containsPoint(rect,p,padX=0,padY=padX){
  return p.x>=rect.x-padX&&p.x<=rect.x+rect.w+padX&&p.y>=rect.y-padY&&p.y<=rect.y+rect.h+padY;
}
function asList(v){
  if(v instanceof Map)return [...v.values()];
  return Array.isArray(v)?v:[];
}
export function actorPoint(actor){
  const o=actor?.obiekt||actor?.sprite||actor;
  if(!o||actor?.aktywny===false||actor?.active===false||o.active===false||o.visible===false||o.body?.enable===false)return null;
  const x=o.body?.center?.x??o.x,y=o.body?.center?.y??o.y;
  return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null;
}
export function mapMarkers(scene,info,view,mapW,mapH){
  const result=[];
  const onMap=p=>p&&p.x>=0&&p.x<=mapW&&p.y>=0&&p.y<=mapH;
  const add=(actor,kind,scope)=>{
    // Obiekt bez przypisanej lokacji nigdy nie wycieka na inną mapę.
    if(kind!=='self'&&(actor?.mapKey??actor?.obiekt?.mapKey??actor?.sprite?.mapKey)!==info.key)return;
    const p=actorPoint(actor);
    if(onMap(p)&&scope(p))result.push({...p,kind});
  };
  for(const npc of asList(scene.npcRegistry))add(npc,'npc',()=>true);
  const paddingX=info.safe?SAFE_EXTRA_TILES*info.tileWidth:0;
  const paddingY=info.safe?SAFE_EXTRA_TILES*info.tileHeight:0;
  for(const mob of asList(scene.potwory))add(mob,'monster',p=>containsPoint(view,p,paddingX,paddingY));
  for(const other of asList(scene.inniGracze))add(other,'player',p=>containsPoint(view,p));
  add(scene.player,'self',()=>true);
  return result;
}

export function mapToRect(p,rect,mapW,mapH){
  return {x:rect.x+p.x/mapW*rect.w,y:rect.y+p.y/mapH*rect.h};
}

export function worldBounds(locations){
  if(!locations.length)return {left:0,top:0,right:40,bottom:40,w:40,h:40};
  const left=Math.min(...locations.map(a=>a.x)),top=Math.min(...locations.map(a=>a.y));
  const right=Math.max(...locations.map(a=>a.x+a.width)),bottom=Math.max(...locations.map(a=>a.y+a.height));
  return {left,top,right,bottom,w:Math.max(1,right-left),h:Math.max(1,bottom-top)};
}
export function zoomLimits(bounds,w,h){
  const pad=Math.min(36,Math.max(8,Math.min(w,h)*.08));
  const fit=Math.max(.001,Math.min((w-2*pad)/bounds.w,(h-2*pad)/bounds.h));
  // Górny limit niezależny od liczby map. Nawet przy setce obszarów
  // można zbliżyć się do pojedynczej lokacji.
  return {fit,min:fit*.5,max:Math.max(fit,Math.min(26,Math.max(14,fit*4)))};
}
export function fitWorld(bounds,w,h){
  return {cx:(bounds.left+bounds.right)/2,cy:(bounds.top+bounds.bottom)/2,zoom:zoomLimits(bounds,w,h).fit};
}
export function projectWorld(p,view,w,h){
  return {x:(p.x-view.cx)*view.zoom+w/2,y:(p.y-view.cy)*view.zoom+h/2};
}
export function unprojectWorld(p,view,w,h){
  return {x:(p.x-w/2)/view.zoom+view.cx,y:(p.y-h/2)/view.zoom+view.cy};
}
export function zoomAt(view,factor,p,w,h,bounds){
  const before=unprojectWorld(p,view,w,h);
  const limits=zoomLimits(bounds,w,h);
  const zoom=clamp(view.zoom*factor,limits.min,limits.max);
  return {zoom,cx:before.x-(p.x-w/2)/zoom,cy:before.y-(p.y-h/2)/zoom};
}
export function panView(view,dx,dy){
  return {...view,cx:view.cx-dx/view.zoom,cy:view.cy-dy/view.zoom};
}
export function clampView(view,bounds,w,h){
  const halfW=w/2/view.zoom,halfH=h/2/view.zoom;
  return {...view,cx:clamp(view.cx,bounds.left-halfW,bounds.right+halfW),cy:clamp(view.cy,bounds.top-halfH,bounds.bottom+halfH)};
}
export function focusLocation(location,bounds,w,h){
  const limits=zoomLimits(bounds,w,h);
  const pad=Math.min(32,Math.min(w,h)*.12);
  return {cx:location.x+location.width/2,cy:location.y+location.height/2,
    zoom:clamp(Math.min((w-pad*2)/location.width,(h-pad*2)/location.height),limits.min,limits.max)};
}
export function edgePoint(location,side,offset=.5){
  const t=clamp(offset,0,1);
  if(side==='south')return {x:location.x+location.width*t,y:location.y+location.height};
  if(side==='north')return {x:location.x+location.width*t,y:location.y};
  if(side==='west')return {x:location.x,y:location.y+location.height*t};
  return {x:location.x+location.width,y:location.y+location.height*t};
}
