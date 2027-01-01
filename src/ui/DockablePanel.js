// Pozycja w obrębie okna gry, niezależna od zoomu i rozdzielczości.
const clamp=(v,max)=>Math.max(0,Math.min(max,v));
export function dockPosition(map,w,h,anchor,state){
  const maxX=Math.max(0,map.width-w),maxY=Math.max(0,map.height-h);
  const a=anchor(map,w,h);
  return {x:map.x+clamp(state.pinned?a.x-map.x:state.rx*maxX,maxX),
    y:map.y+clamp(state.pinned?a.y-map.y:state.ry*maxY,maxY)};
}
export class DockablePanel{
  constructor({root,panel,handle,pin,key,getMap,anchor}){
    Object.assign(this,{root,panel,handle,pin,key,getMap,anchor});
    this.state={pinned:true,rx:0,ry:0};
    try{const s=JSON.parse(localStorage.getItem(key));if(typeof s?.pinned==='boolean'&&Number.isFinite(s.rx)&&Number.isFinite(s.ry))this.state={pinned:s.pinned,rx:clamp(s.rx,1),ry:clamp(s.ry,1)};}catch{}
    this.events=[];
    const on=(n,e,f)=>{n.addEventListener(e,f);this.events.push([n,e,f]);};
    on(pin,'click',()=>this.toggle());
    on(handle,'pointerdown',e=>{
      if(e.button!==0||this.state.pinned)return;
      e.preventDefault();e.stopPropagation();
      const p=this.layout();if(!p)return;
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:p.x,top:p.y};
      handle.setPointerCapture?.(e.pointerId);handle.style.cursor='grabbing';
    });
    on(handle,'pointermove',e=>{
      if(this.drag?.id!==e.pointerId)return;
      e.preventDefault();e.stopPropagation();
      const r=root.getBoundingClientRect?.(),sx=r?.width/(root.offsetWidth||r?.width)||1,sy=r?.height/(root.offsetHeight||r?.height)||1;
      this.moveTo(this.drag.left+(e.clientX-this.drag.x)/sx,this.drag.top+(e.clientY-this.drag.y)/sy);
    });
    const finish=e=>{if(this.drag?.id!==e.pointerId)return;this.drag=null;this.save();this.refresh();if(handle.hasPointerCapture?.(e.pointerId))handle.releasePointerCapture(e.pointerId);};
    for(const e of ['pointerup','pointercancel','lostpointercapture'])on(handle,e,finish);
    this.refresh();
  }
  save(){try{localStorage.setItem(this.key,JSON.stringify(this.state));}catch{}}
  refresh(){
    this.pin.title=this.state.pinned?'Odepnij i przesuń':'Przypnij do domyślnego miejsca';
    this.pin.setAttribute('aria-label',this.pin.title);this.pin.setAttribute('aria-pressed',String(this.state.pinned));
    this.pin.style.borderColor=this.state.pinned?'#e4be71':'#907857';
    this.pin.style.opacity=this.state.pinned?'1':'.65';
    this.handle.style.cursor=this.state.pinned?'default':'grab';this.handle.style.touchAction='none';this.handle.style.userSelect='none';
  }
  size(){return {w:this.panel.offsetWidth||parseFloat(this.panel.style.width)||230,h:this.panel.offsetHeight||100};}
  layout(){
    if(this.panel.style.display==='none')return;
    const m=this.getMap(),{w,h}=this.size(),p=dockPosition(m,w,h,this.anchor,this.state);
    this.panel.style.left=p.x+'px';this.panel.style.top=p.y+'px';return p;
  }
  moveTo(x,y){
    const m=this.getMap(),{w,h}=this.size(),mx=Math.max(0,m.width-w),my=Math.max(0,m.height-h);
    this.state.rx=mx?clamp(x-m.x,mx)/mx:0;this.state.ry=my?clamp(y-m.y,my)/my:0;this.layout();
  }
  toggle(){
    const pos=this.layout();this.state.pinned=!this.state.pinned;
    if(!this.state.pinned&&pos)this.moveTo(pos.x,pos.y);
    this.refresh();this.layout();this.save();
  }
  destroy(){for(const [n,e,f] of this.events)n.removeEventListener?.(e,f);this.drag=null;}
}
