import {SKIN} from './WindowSkin.js';
import {DockablePanel} from './DockablePanel.js';
import {hudIcon} from './HUDIcons.js';
import { Theme } from './Theme.js';
import { minimapBox } from './HUDLocation.js';
import { MAP_LINKS, mapInfo, attachTilesets, readMapSource, worldLocations, portalOffset } from '../world/MapCatalog.js';
import { MARKER_COLORS, actorPoint, fitRect, visibleWorld, mapMarkers, mapToRect, clamp,
  worldBounds, zoomLimits, fitWorld, projectWorld, unprojectWorld, zoomAt, panView, clampView,
  focusLocation, edgePoint } from '../world/MapGeometry.js';
import { buildThumbnail } from '../world/MapThumbnail.js';

const STORAGE='ardea.minimapa.zwinieta.v1';
const MAX_PREVIEWS=48;
const buttonStyle='background:var(--ardea-button);color:var(--ardea-text);'+SKIN.button+'cursor:pointer;font:inherit;padding:5px 7px;white-space:nowrap;box-sizing:border-box;min-width:0;';
const el=(tag,style='',text)=>{const a=document.createElement(tag);if(style)a.style.cssText=style;if(text!=null)a.textContent=text;return a;};
const button=(text,action,title=text)=>{
  const b=el('button',buttonStyle,text);b.type='button';b.title=title;b.setAttribute('aria-label',title);
  b.addEventListener('click',e=>{e.preventDefault();action();});return b;
};
const stopEvents=node=>{
  for(const name of ['pointerdown','pointerup','pointermove','mousedown','mouseup','click','dblclick','wheel']){
    node.addEventListener(name,e=>e.stopPropagation());
  }
};

// Nakładka HTML jest częścią tej samej skalowanej warstwy co czat.
// Nie tworzy dodatkowej kamery i nie ingeruje w nawigację ani kolizje.
export default class MapPanel {
  constructor(scene,root){
    this.scene=scene;this.root=root;this.previews=new Map();
    this.locations=[];this.bounds=worldBounds([]);this.view=null;
    this.worldSize={w:0,h:0,dpr:1};
    this.currentMap=null;this.lastMiniDraw=-Infinity;
    try{this.collapsed=localStorage.getItem(STORAGE)!=='0';}catch{this.collapsed=false;}
    scene.worldMapOpen=false;

    this.mini=el('section','position:absolute;z-index:1;box-sizing:border-box;display:flex;flex-direction:column;gap:0;pointer-events:auto;color:var(--ardea-text);'+SKIN.surface+SKIN.panel+'font:12px Arial,sans-serif;overflow:hidden;');
    this.mini.setAttribute('aria-label','Minimapa lokacji');
    const miniHeader=el('div','display:flex;align-items:center;gap:3px;padding:3px;box-sizing:border-box;');
    this.toggleMini=button('',()=>this.setCollapsed(!this.collapsed),'Zwiń lub rozwiń minimapę');
    const miniTitle=el('strong','flex:1;text-align:center;padding:5px 0;','Minimapa');
    const pin=button('',()=>{},'Przypnij minimapę');const icon=hudIcon('pin');icon.style.width='15px';icon.style.height='15px';pin.append(icon);pin.style.padding='4px';
    miniHeader.append(miniTitle,pin,this.toggleMini);
    this.miniBody=el('div','padding:0 4px 4px;box-sizing:border-box;');
    this.miniCanvas=el('canvas','display:block;width:100%;aspect-ratio:1/1;height:auto;background:var(--ardea-inset);border:1px solid var(--ardea-slotBorder);border-radius:4px;box-sizing:border-box;');
    this.miniCanvas.width=320;this.miniCanvas.height=320;
    this.miniCanvas.setAttribute('aria-label','Podgląd bieżącej mapy i znaczników');
    const legend=el('div','display:flex;flex-wrap:wrap;justify-content:space-between;gap:3px 5px;margin:4px 0 0;line-height:1.15;font-size:10px;');
    for(const [key,name] of [['self','Ty'],['npc','NPC'],['monster','Potwory'],['player','Gracze']]){
      const item=el('span','display:inline-flex;align-items:center;gap:3px;white-space:nowrap;');
      const dot=el('span','width:7px;height:7px;border-radius:50%;background:'+MARKER_COLORS[key]+';display:inline-block;flex:none;');
      item.append(dot,document.createTextNode(name));legend.append(item);
    }
    this.miniBody.append(this.miniCanvas,legend);
    this.mini.append(miniHeader,this.miniBody);root.append(this.mini);
    this.dock=new DockablePanel({root,panel:this.mini,handle:miniTitle,pin,key:'ardea.ui.dock.minimap.v1',getMap:()=>scene.cameras.main,anchor:(m,w)=>({x:m.x+m.width-w,y:m.y})});
    stopEvents(this.mini);
    this.mini.addEventListener('wheel',e=>e.preventDefault(),{passive:false});
    this.applyCollapsed();

    this.world=el('section','position:absolute;z-index:1;box-sizing:border-box;display:none;flex-direction:column;overflow:hidden;pointer-events:auto;font:13px Arial,sans-serif;color:var(--ardea-text);background:var(--ardea-inset);'+SKIN.window+'');
    this.world.setAttribute('aria-label','Mapa świata');
    const header=el('div','flex:none;display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:34px;padding:5px 8px;box-sizing:border-box;border-bottom:1px solid var(--ardea-border);background:var(--ardea-panel);');
    const title=el('strong','font: bold 16px Georgia,serif;color:var(--ardea-accent);','MAPA ŚWIATA');
    const close=button('Zamknij ×',()=>this.closeWorld(),'Zamknij mapę świata (M lub Esc)');
    header.append(title,close);
    this.tools=el('div','flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:5px 8px;box-sizing:border-box;background:var(--ardea-surface);border-bottom:1px solid var(--ardea-slotBorder);');
    this.zoomOut=button('−',()=>this.changeZoom(1/1.35),'Oddal mapę świata');
    this.zoomLabel=el('span','min-width:40px;text-align:center;white-space:nowrap;','100%');
    this.zoomIn=button('+',()=>this.changeZoom(1.35),'Przybliż mapę świata');
    const all=button('Całość',()=>this.fitAll(),'Pokaż cały świat');
    const here=button('Moja lokacja',()=>this.focusMap(this.scene.currentMapKey),'Znajdź aktualną lokację');
    this.locator=el('select','max-width:100%;min-width:0;flex:0 1 175px;box-sizing:border-box;'+buttonStyle);
    this.locator.setAttribute('aria-label','Znajdź lokację');
    this.locator.addEventListener('change',()=>{if(this.locator.value)this.focusMap(this.locator.value);this.locator.value='';});
    this.tools.append(this.zoomOut,this.zoomLabel,this.zoomIn,all,here,this.locator);
    this.stage=el('div','position:relative;min-width:0;min-height:0;flex:1;overflow:hidden;');
    this.worldCanvas=el('canvas','position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:none;');
    this.worldCanvas.setAttribute('aria-label','Atlas połączonych lokacji. Przeciągnij, aby przesunąć; kółko myszy przybliża i oddala.');
    this.stage.append(this.worldCanvas);
    this.caption=el('div','flex:none;line-height:1.25;font-size:11px;padding:5px 8px;box-sizing:border-box;color:var(--ardea-muted);background:var(--ardea-panel);border-top:1px solid var(--ardea-slotBorder);');
    this.world.append(header,this.tools,this.stage,this.caption);
    root.append(this.world);stopEvents(this.world);

    this.worldCanvas.addEventListener('wheel',e=>{
      e.preventDefault();e.stopPropagation();
      if(!this.view)return;
      const p=this.localPoint(e),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?150:1);
      const factor=Math.exp(clamp(-delta*.0018,-1.2,1.2));
      this.changeZoom(factor,p);
    },{passive:false});
    this.worldCanvas.addEventListener('pointerdown',e=>{
      if(e.button!==0||!this.view)return;
      e.preventDefault();this.drag={id:e.pointerId,p:this.localPoint(e)};
      this.worldCanvas.setPointerCapture?.(e.pointerId);
      this.worldCanvas.style.cursor='grabbing';
    });
    this.worldCanvas.addEventListener('pointermove',e=>{
      if(!this.drag||e.pointerId!==this.drag.id||!this.view)return;
      const next=this.localPoint(e);
      this.view=clampView(panView(this.view,next.x-this.drag.p.x,next.y-this.drag.p.y),this.bounds,this.worldSize.w,this.worldSize.h);
      this.drag.p=next;this.drawWorld();
    });
    const endDrag=e=>{
      if(!this.drag||e.pointerId!==this.drag.id)return;
      this.drag=null;this.worldCanvas.style.cursor='grab';
      if(this.worldCanvas.hasPointerCapture?.(e.pointerId))this.worldCanvas.releasePointerCapture(e.pointerId);
    };
    this.worldCanvas.addEventListener('pointerup',endDrag);
    this.worldCanvas.addEventListener('pointercancel',endDrag);
    this.worldCanvas.addEventListener('lostpointercapture',endDrag);
    this.worldCanvas.addEventListener('dblclick',e=>{
      if(!this.view)return;
      const p=unprojectWorld(this.localPoint(e),this.view,this.worldSize.w,this.worldSize.h);
      const target=this.locations.find(m=>p.x>=m.x&&p.x<=m.x+m.width&&p.y>=m.y&&p.y<=m.y+m.height);
      if(target)this.focusMap(target.key);
    });
    this.keyHandler=e=>{
      if(e.isComposing||e.repeat||e.ctrlKey||e.altKey||e.metaKey||(scene.chatTyping||scene.skillPanelOpen))return;
      const tag=e.target?.tagName;
      if(['INPUT','TEXTAREA'].includes(tag))return;
      if(e.key==='Escape'&&scene.worldMapOpen){
        e.preventDefault();e.stopImmediatePropagation();this.closeWorld();return;
      }
      if(e.key.toLowerCase()==='m'&&tag!=='SELECT'){
        if(scene.worldMapOpen){e.preventDefault();e.stopImmediatePropagation();this.closeWorld();}
        else if(this.canShowMap()){e.preventDefault();e.stopImmediatePropagation();this.openWorld();}
      }
    };
    window.addEventListener('keydown',this.keyHandler,true);
    scene.events.once('shutdown',()=>this.destroy());
    this.onMapChanged();
    this.sync();
  }
  canShowMap(){
    const s=this.scene;
    return !s.skillPanelOpen&&!s.combatPanel&&!s.dialogOpen&&!s.journalOpen&&!s.ustawieniaOtwarte&&!s.menuNPC;
  }
  applyCollapsed(){
    this.toggleMini.textContent=this.collapsed?'+':'−';
    this.toggleMini.setAttribute('aria-expanded',String(!this.collapsed));
    this.miniBody.style.display=this.collapsed?'none':'block';
  }
  setCollapsed(value){
    this.collapsed=Boolean(value);this.applyCollapsed();this.sync();
    try{localStorage.setItem(STORAGE,this.collapsed?'1':'0');}catch{}
    if(!this.collapsed)this.drawMini();
    this.focusGame();
  }
  focusGame(){
    const canvas=this.scene.game.canvas;
    canvas.tabIndex=-1;canvas.focus({preventScroll:true});
  }
  onMapChanged(){
    this.currentMap=this.scene.currentMap;
    this.info=mapInfo(this.scene.currentMapKey,this.currentMap);
    this.lastMiniDraw=-Infinity;
    // Nie buforujemy braku zasobu z wcześniejszej wizyty.
    if(this.previews.get(this.info.key)===null)this.previews.delete(this.info.key);
    this.scene.aktualizujNazweMapy?.(this.info.name);
    if(this.scene.worldMapOpen){this.reloadLocations();this.drawWorld();}
    if(!this.collapsed&&this.canShowMap())this.drawMini();
  }
  preview(key){
    if(this.previews.has(key)){
      const image=this.previews.get(key);
      this.previews.delete(key);this.previews.set(key,image);
      return image;
    }
    const s=this.scene;
    let map=key===s.currentMapKey?s.currentMap:null;
    let temporary=false;
    // Niewczytane mapy są tylko obrysami w atlasie. Nie tworzymy
    // dodatkowych warstw, NPC ani fizyki na potrzeby podglądu.
    if(!map&&!s.cache?.tilemap?.exists(key))return null;
    try{
      if(!map){map=s.make.tilemap({key,insertNull:true});temporary=true;attachTilesets(map,key);}
      const thumb=map?buildThumbnail(map):null;
      this.rememberPreview(key,thumb);
      return thumb;
    }catch(error){
      console.warn('[Ardea] Nie można narysować podglądu mapy:',key,error);
      this.rememberPreview(key,null);return null;
    }finally{
      if(temporary)map?.destroy();
    }
  }
  rememberPreview(key,thumb){
    this.previews.set(key,thumb);
    while(this.previews.size>MAX_PREVIEWS){
      const oldest=this.previews.keys().next().value;
      if(oldest===this.scene.currentMapKey){
        const current=this.previews.get(oldest);
        this.previews.delete(oldest);this.previews.set(oldest,current);
      }else this.previews.delete(oldest);
    }
  }
  sync(){
    const map=this.scene.cameras.main;
    const uiScale=this.scene.kameraPostaci?.zoom||1;
    const miniGeometry=minimapBox(map,uiScale),miniW=miniGeometry.width;
    const key=[map.x,map.y,map.width,map.height,miniW,uiScale].join(':');
    if(key!==this.geometryKey){
      this.geometryKey=key;
      this.mini.style.width=miniW+'px';
      this.mini.style.fontSize=Math.max(10,Math.round(12*uiScale))+'px';
      this.world.style.left=map.x+'px';this.world.style.top=map.y+'px';
      this.world.style.width=map.width+'px';this.world.style.height=map.height+'px';
      if(this.scene.worldMapOpen)this.layoutWorldCanvas();
    }
    const showMini=!this.collapsed&&!this.scene.worldMapOpen&&this.canShowMap();
    const display=showMini?'flex':'none';
    if(this.mini.style.display!==display){
      this.mini.style.display=display;this.lastMiniDraw=-Infinity;
    }
    if(showMini)this.dock.layout();
  }
  update(time){
    if(this.scene.currentMap!==this.currentMap||this.info?.key!==this.scene.currentMapKey)this.onMapChanged();
    // Inne okna mają pierwszeństwo, np. walka wymuszona przez przyszły serwer.
    if(this.scene.worldMapOpen&&!this.canShowMap())this.closeWorld();
    this.sync();
    if(this.scene.worldMapOpen||this.collapsed||!this.canShowMap())return;
    if(time-this.lastMiniDraw<95)return;
    this.lastMiniDraw=time;this.drawMini();
  }
  drawMini(){
    const map=this.scene.currentMap;
    if(!map||!this.info||this.collapsed)return;
    const mapW=map.widthInPixels,mapH=map.heightInPixels;
    if(!(mapW>0&&mapH>0))return;
    const c=this.miniCanvas,ctx=c.getContext('2d');
    if(!ctx)return;
    ctx.clearRect(0,0,c.width,c.height);
    ctx.fillStyle=Theme.palette.inset;ctx.fillRect(0,0,c.width,c.height);
    const r=fitRect(mapW,mapH,c.width,c.height,1), thumb=this.preview(this.info.key);
    if(thumb)ctx.drawImage(thumb,r.x,r.y,r.w,r.h);
    else{ctx.fillStyle='#455a42';ctx.fillRect(r.x,r.y,r.w,r.h);}
    ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();
    const view=visibleWorld(this.scene.cameras.main,mapW,mapH);
    const pos=mapToRect(view,r,mapW,mapH),bw=view.w/mapW*r.w,bh=view.h/mapH*r.h;
    ctx.strokeStyle='#151a1580';ctx.lineWidth=5;ctx.strokeRect(pos.x,pos.y,bw,bh);
    ctx.strokeStyle='#efe5c9';ctx.lineWidth=2.5;ctx.strokeRect(pos.x,pos.y,bw,bh);
    for(const m of mapMarkers(this.scene,this.info,view,mapW,mapH)){
      const p=mapToRect(m,r,mapW,mapH),radius=m.kind==='self'?6:4.7;
      const x=clamp(p.x,r.x+radius,r.x+r.w-radius),y=clamp(p.y,r.y+radius,r.y+r.h-radius);
      ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
      ctx.fillStyle=MARKER_COLORS[m.kind];ctx.fill();
      ctx.strokeStyle='#171916';ctx.lineWidth=1.8;ctx.stroke();
    }
    ctx.restore();
  }
  reloadLocations(){
    this.locations=worldLocations(this.scene);this.bounds=worldBounds(this.locations);
    this.links=MAP_LINKS.map(link=>({
      ...link,
      fromOffset:link.fromOffset??portalOffset(readMapSource(this.scene,link.from),link.fromSide),
      toOffset:link.toOffset??portalOffset(readMapSource(this.scene,link.to),link.toSide)
    }));
    this.locator.replaceChildren();
    const blank=el('option','','Znajdź lokację…');blank.value='';this.locator.append(blank);
    for(const m of [...this.locations].sort((a,b)=>a.name.localeCompare(b.name,'pl'))){
      const o=el('option','',m.name);o.value=m.key;this.locator.append(o);
    }
    this.locator.value='';
    this.caption.textContent='Aktualna lokacja: '+this.info.name+'  •  Kółko myszy: zoom  •  Przeciągnij: przesuwanie';
  }
  openWorld(){
    if(!this.canShowMap()||this.scene.worldMapOpen||(this.scene.chatTyping||this.scene.skillPanelOpen))return;
    const s=this.scene;
    s.zatrzymajRuch();s.celPotwora=null;s.sterowanieReczne=false;
    s.player?.setVelocity(0,0);s.player?.anims.stop();s.input.keyboard?.resetKeys();
    s.worldMapOpen=true;this.world.style.display='flex';
    this.reloadLocations();this.sync();this.layoutWorldCanvas();
    this.focusGame();
  }
  closeWorld(){
    if(!this.scene.worldMapOpen)return;
    this.scene.worldMapOpen=false;
    this.world.style.display='none';this.drag=null;this.worldCanvas.style.cursor='grab';
    this.scene.input.keyboard?.resetKeys();
    this.sync();this.focusGame();
  }
  layoutWorldCanvas(){
    if(!this.scene.worldMapOpen)return;
    const w=this.stage.clientWidth,h=this.stage.clientHeight;
    if(w<1||h<1)return;
    const dpr=Math.min(2,Math.max(1,2048/Math.max(w,h)));
    if(this.worldSize.w!==w||this.worldSize.h!==h||this.worldSize.dpr!==dpr){
      this.worldSize={w,h,dpr};
      this.worldCanvas.width=Math.round(w*dpr);this.worldCanvas.height=Math.round(h*dpr);
    }
    if(!this.view)this.view=fitWorld(this.bounds,w,h);
    else{
      const lim=zoomLimits(this.bounds,w,h);
      this.view=clampView({...this.view,zoom:clamp(this.view.zoom,lim.min,lim.max)},this.bounds,w,h);
    }
    this.drawWorld();
  }
  localPoint(e){
    const r=this.worldCanvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)*this.worldSize.w/(r.width||1),y:(e.clientY-r.top)*this.worldSize.h/(r.height||1)};
  }
  changeZoom(factor,p={x:this.worldSize.w/2,y:this.worldSize.h/2}){
    if(!this.view)return;
    const {w,h}=this.worldSize;
    this.view=clampView(zoomAt(this.view,factor,p,w,h,this.bounds),this.bounds,w,h);
    this.drawWorld();
  }
  fitAll(){
    const {w,h}=this.worldSize;
    if(w&&h){this.view=fitWorld(this.bounds,w,h);this.drawWorld();}
  }
  focusMap(key){
    const m=this.locations.find(m=>m.key===key),{w,h}=this.worldSize;
    if(m&&w&&h){this.view=focusLocation(m,this.bounds,w,h);this.drawWorld();}
  }
  drawWorld(){
    if(!this.scene.worldMapOpen||!this.view)return;
    const {w,h,dpr}=this.worldSize,ctx=this.worldCanvas.getContext('2d');
    if(!w||!h||!ctx)return;
    const palette=Theme.palette,v=this.view,project=p=>projectWorld(p,v,w,h);
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    ctx.fillStyle=palette.inset;ctx.fillRect(0,0,w,h);
    const byKey=new Map(this.locations.map(m=>[m.key,m]));
    // Cienkie drogi pokazują tylko zarejestrowane, realne połączenia.
    ctx.strokeStyle=palette.border;ctx.lineWidth=3;ctx.lineCap='round';
    for(const l of this.links||[]){
      const a=byKey.get(l.from),b=byKey.get(l.to);
      if(!a||!b)continue;
      const p=project(edgePoint(a,l.fromSide,l.fromOffset)),q=project(edgePoint(b,l.toSide,l.toOffset));
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
    }
    for(const m of this.locations){
      const p=project(m),rw=m.width*v.zoom,rh=m.height*v.zoom;
      if(p.x+rw<0||p.y+rh<0||p.x>w||p.y>h)continue;
      const current=m.key===this.scene.currentMapKey;
      ctx.fillStyle=palette.surface;ctx.fillRect(p.x,p.y,rw,rh);
      // Przy wielu mapach i dużym oddaleniu nie tworzymy setek miniaturek.
      // Dane geometrii są od razu; grafika jest buforowana dopiero w zasięgu wzroku.
      const thumb=Math.min(rw,rh)>=80?this.preview(m.key):null;
      if(thumb)ctx.drawImage(thumb,p.x,p.y,rw,rh);
      ctx.strokeStyle=current?palette.exp:palette.border;ctx.lineWidth=current?3:1.3;
      ctx.strokeRect(p.x,p.y,rw,rh);
      ctx.save();ctx.beginPath();ctx.rect(p.x,p.y,rw,rh);ctx.clip();
      if(rw>=50&&rh>=20){
        const font=Math.min(14,Math.max(10,rw/9));
        ctx.font='600 '+font+'px Arial,sans-serif';ctx.textBaseline='top';
        let label=m.name;
        while(label.length>3&&ctx.measureText(label).width>rw-12)label=label.slice(0,-2)+'…';
        const labelW=ctx.measureText(label).width+10;
        ctx.fillStyle=palette.inset;ctx.fillRect(p.x+3,p.y+3,labelW,font+8);
        ctx.fillStyle=palette.text;ctx.fillText(label,p.x+8,p.y+7);
      }
      if(current){
        const a=actorPoint(this.scene.player);
        const point=a?project({x:m.x+a.x/m.tileWidth,y:m.y+a.y/m.tileHeight})
          :project({x:m.x+m.width/2,y:m.y+m.height/2});
        const rad=Math.max(.5,Math.min(5,rw/3,rh/3));
        const x=clamp(point.x,p.x+rad,p.x+rw-rad),y=clamp(point.y,p.y+rad,p.y+rh-rad);
        ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fillStyle=MARKER_COLORS.self;ctx.fill();
        ctx.strokeStyle='#1b1b16';ctx.lineWidth=1.5;ctx.stroke();
        if(rw>=90&&rh>=60){
          const msg='Tutaj jesteś';ctx.font='12px Arial,sans-serif';ctx.textBaseline='top';
          const tw=ctx.measureText(msg).width+10;
          const tx=clamp(x-tw/2,p.x+2,p.x+rw-tw-2);
          const ty=clamp(y+10,p.y+2,p.y+rh-21);
          ctx.fillStyle=palette.inset;ctx.fillRect(tx,ty,tw,19);
          ctx.fillStyle=palette.accent;ctx.fillText(msg,tx+5,ty+3);
        }
      }
      ctx.restore();
    }
    const lim=zoomLimits(this.bounds,w,h);
    this.zoomLabel.textContent=Math.round(v.zoom/lim.fit*100)+'%';
    this.zoomOut.disabled=v.zoom<=lim.min*1.001;
    this.zoomIn.disabled=v.zoom>=lim.max*.999;
  }
  destroy(){
    window.removeEventListener('keydown',this.keyHandler,true);
    this.dock.destroy();this.scene.worldMapOpen=false;this.previews.clear();this.mini.remove();this.world.remove();
  }
}
