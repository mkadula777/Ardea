import { Theme, LAYOUT } from './Theme.js';
import { QuickUseClick, quickUsable } from './QuickUseClick.js';
import { RARITIES, itemDefinition, STAT_LABELS, statValue, SLOT_NAMES, PROFESSION_NAMES, requirementError, WEAPON_CATEGORIES, MAIN_WEAPON_SLOT, SUPPORT_SLOT } from '../items/ItemCatalog.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const node=(tag,style='',text)=>{const n=document.createElement(tag);n.style.cssText=style;if(text!=null)n.textContent=text;return n;};
const STOP=['pointerdown','pointerup','pointermove','mousedown','mouseup','click','dblclick','contextmenu','wheel'];
const stop=n=>STOP.forEach(k=>n.addEventListener(k,e=>e.stopPropagation()));
const menuButton=(title,fn)=>{
  const b=node('button','display:block;width:100%;text-align:left;padding:7px 10px;font:inherit;color:var(--ardea-text);background:var(--ardea-button);border:1px solid var(--ardea-border);border-radius:2px;cursor:pointer;',title);
  b.type='button';b.addEventListener('click',e=>{e.preventDefault();fn();});return b;
};
const absolute='position:absolute;box-sizing:border-box;';
const inRect=(p,r)=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;

// Tło karty jest spójne z motywem UI, ale ma dyskretny odcień rangi.
// Przedmioty pospolite zachowują dokładnie oryginalne tło.
export function tooltipBackground(rarity,base=Theme.palette.inset){
  if(rarity==='common'||!RARITIES[rarity])return base;
  const target=RARITIES[rarity].bg;
  const mix=(a,b)=>Math.round(a*.52+b*.48).toString(16).padStart(2,'0');
  return '#'+[1,3,5].map(i=>mix(parseInt(base.slice(i,i+2),16),parseInt(target.slice(i,i+2),16))).join('');
}


// Współrzędne hitboxów wynikają z tej samej kamery, której używa Phaser
// dla wyposażenia. Nakładka HTML nie zmienia rozmiaru panelu ani kafelków.
export function slotRect(slot,camera){
  const z=camera.zoom||1;
  return {x:(camera.x??0)+(slot.x-slot.width/2)*z,y:(camera.y??0)+(slot.y-slot.height/2)*z,w:slot.width*z,h:slot.height*z};
}
export function equipmentRect(camera){
  const z=camera.zoom||1;
  return {x:(camera.x??0)+8*z,y:(camera.y??0)+(111+LAYOUT.mapNameRow)*z,w:130*z,h:168*z};
}
export function localPoint(clientX,clientY,rect,width,height){
  return {x:(clientX-rect.left)*width/(rect.width||1),y:(clientY-rect.top)*height/(rect.height||1)};
}

export default class ItemPanel{
  constructor(scene,root){
    this.scene=scene;this.root=root;this.model=scene.inventorySystem;
    this.targets=[];this.drag=null;this.activeMenu=null;this.hover=null;this.statusUntil=0;this.blocked=false;this.signature='';
    this.quickClick=new QuickUseClick();
    scene.inventoryBusy=false;
    this.layer=node('div',absolute+'inset:0;pointer-events:none;z-index:4;font:12px Arial,sans-serif;color:var(--ardea-text);');
    this.layer.setAttribute('aria-label','Obsługa przedmiotów');
    root.append(this.layer);

    this.equipOutline=node('div',absolute+'display:none;border:2px dashed #d9c187;background:#d9c18714;pointer-events:none;border-radius:4px;z-index:1;');
    this.layer.append(this.equipOutline);
    for(const p of scene.polaEkwipunku)this.addTarget(p,{kind:'bag',page:p.strona,index:p.indeks});
    for(const p of scene.polaWyposazenia)this.addTarget(p,{kind:'equipment',key:p.key});
    // Gdy menu jest otwarte, pierwsze kliknięcie poza nim tylko je zamyka.
    this.shield=node('div',absolute+'inset:0;display:none;pointer-events:auto;z-index:5;');
    this.shield.addEventListener('pointerdown',e=>{e.preventDefault();this.closeMenu();this.focusGame();});stop(this.shield);
    this.layer.append(this.shield);
    this.menu=node('div',absolute+'display:none;pointer-events:auto;z-index:6;min-width:132px;padding:4px;gap:4px;flex-direction:column;background:var(--ardea-panel);border:1px solid var(--ardea-border);border-radius:3px;box-shadow:0 4px 12px #0007;');
    stop(this.menu);this.layer.append(this.menu);
    this.tooltip=node('div',absolute+'display:none;pointer-events:none;z-index:4;line-height:1.35;padding:9px;overflow:hidden;background:var(--ardea-inset);color:var(--ardea-text);border:1px solid var(--ardea-border);border-radius:3px;box-shadow:0 4px 14px #0009;');
    this.tooltip.setAttribute('role','tooltip');this.layer.append(this.tooltip);
    this.ghost=node('div',absolute+'display:none;pointer-events:none;z-index:7;border:1px solid var(--ardea-border);border-radius:2px;box-shadow:0 2px 6px #0007;');
    this.ghostImage=node('img','width:100%;height:100%;display:block;image-rendering:pixelated;pointer-events:none;');this.ghostImage.draggable=false;
    this.ghost.append(this.ghostImage);this.layer.append(this.ghost);
    this.toast=node('div',absolute+'display:none;pointer-events:none;z-index:8;line-height:1.35;padding:7px 9px;background:var(--ardea-panel);border:1px solid var(--ardea-border);border-radius:3px;box-shadow:0 3px 8px #0005;text-align:center;');
    this.toast.setAttribute('role','status');this.layer.append(this.toast);

    this.keyHandler=e=>{
      if(e.key==='Escape'&&(this.drag||this.activeMenu||this.quickClick.pending)){
        e.preventDefault();e.stopImmediatePropagation();this.cancelInteraction();this.focusGame();
      }
    };
    this.blurHandler=()=>this.cancelInteraction();
    this.outsideHandler=e=>{
      const p=this.quickClick.pending;
      if(p&&e.target!==p.target.button)this.cancelQuickClick();
    };
    window.addEventListener('pointerdown',this.outsideHandler,true);
    window.addEventListener('keydown',this.keyHandler,true);
    window.addEventListener('blur',this.blurHandler);
    scene.events.once('shutdown',()=>this.destroy());
    this.sync();this.refresh();
  }
  get size(){return this.scene.scale?.gameSize??{width:LAYOUT.width,height:LAYOUT.height};}
  point(e){const {width,height}=this.size;return localPoint(e.clientX,e.clientY,this.root.getBoundingClientRect(),width,height);}
  entry(t){return t.kind==='bag'?this.model.at(t.page,t.index):this.model.equipment[t.key];}
  addTarget(pole,ref){
    const t={...ref,pole};
    const b=node('button',absolute+'padding:0;margin:0;border:0;background:transparent;outline:0;cursor:default;pointer-events:auto;touch-action:none;user-select:none;z-index:2;');
    b.type='button';b.tabIndex=-1;b.setAttribute('aria-label','Slot przedmiotu');
    b.addEventListener('pointerenter',e=>{if(!this.drag&&!this.activeMenu)this.showTooltip(t,e);});
    b.addEventListener('pointerleave',()=>{if(this.hover===t)this.hideTooltip();});
    b.addEventListener('pointerdown',e=>this.onDown(t,e));
    b.addEventListener('pointermove',e=>this.onMove(e));
    b.addEventListener('pointerup',e=>this.onUp(e));
    b.addEventListener('pointercancel',()=>this.cancelInteraction());
    b.addEventListener('lostpointercapture',()=>{if(this.drag?.target===t)this.cancelInteraction();});
    b.addEventListener('contextmenu',e=>e.preventDefault());
    stop(b);t.button=b;this.targets.push(t);this.layer.append(b);
  }
  canShow(){const s=this.scene;return !s.skillPanelOpen&&!s.worldMapOpen&&!s.dialogOpen&&!s.ustawieniaOtwarte&&!s.journalOpen&&!s.menuNPC;}
  freeingLoot(){return Boolean(this.scene.lootPanel?.data?.pending?.length);}
  canAct(){
    const s=this.scene;
    return this.canShow()&&(!s.combatPanel||this.freeingLoot())&&!s.chatTyping&&(this.freeingLoot()||s.postacGracza.resources.hp.current>0)&&
      (!s.multiplayerMode||s.onlineScene?.canInventoryAct());
  }
  denied(){
    return this.scene.multiplayerMode&&this.scene.onlineScene?.inventoryPending?
      'Poczekaj na potwierdzenie serwera.':'Przedmioty można zmieniać i używać poza walką.';
  }
  perform(action,fields){
    if(this.freeingLoot()&&!['destroy','drop','move','moveToPage'].includes(action))return;
    if(this.scene.multiplayerMode){
      if(this.scene.onlineScene?.inventoryAction(action,fields))this.status({ok:true,message:'Zapisywanie…'});
      else this.status({ok:false,message:'Operacja niedostępna. Poczekaj na serwer.'});
      return;
    }
    let result;
    switch(action){
      case 'destroy':result=this.model.remove(fields.page,fields.index);break;
      case 'drop':{
        result=this.model.remove(fields.page,fields.index);
        if(result.ok)this.scene.dropLocalItem?.(result.entry);
        break;
      }
      case 'activate':result=this.model.activate(fields.page,fields.index);break;
      case 'move':result=this.model.move(fields.page,fields.index,fields.toPage,fields.toIndex);break;
      case 'moveToPage':result=this.model.moveToPage(fields.page,fields.index,fields.toPage);break;
      case 'unequip':result=this.model.unequip(fields.key,fields.toPage===undefined?null:{page:fields.toPage,index:fields.toIndex});break;
      default:return;
    }
    this.apply(result);
  }
  focusGame(){const c=this.scene.game.canvas;c.tabIndex=-1;c.focus({preventScroll:true});}
  stopMovement(){
    const s=this.scene;
    s.zatrzymajRuch();s.celPotwora=null;s.oczekujeNaNPC=false;s.sterowanieReczne=false;
    s.player?.setVelocity(0,0);s.player?.anims.stop();s.input.keyboard?.resetKeys();
    s.inventoryBusy=true;
    if(s.multiplayerMode)s.onlineScene?.stop(true);
  }
  sync(){
    const camera=this.scene.kameraPostaci;
    if(!camera)return;
    const show=this.canShow(),key=[camera.x,camera.y,camera.zoom,camera.width,camera.height,this.size.width,this.size.height,this.scene.aktywnaStronaEkwipunku,show].join(':');
    if(key===this.signature)return;
    if(this.signature&&(this.drag||this.activeMenu||this.quickClick.pending))this.cancelInteraction();
    this.signature=key;
    this.layer.style.display=show?'block':'none';
    this.hideTooltip();
    for(const t of this.targets){
      const r=slotRect(t.pole.slot,camera);t.rect=r;
      const visible=t.kind==='equipment'||t.page===this.scene.aktywnaStronaEkwipunku;
      Object.assign(t.button.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px',display:visible?'block':'none'});
    }
    const r=equipmentRect(camera);
    Object.assign(this.equipOutline.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'});
    const map=this.scene.cameras.main;
    this.toast.style.left=(map.x+8)+'px';this.toast.style.top='8px';
    this.toast.style.maxWidth=Math.max(80,Math.min(295,map.width-16))+'px';
  }
  refresh(){
    this.sync();
    for(const target of this.targets){
      const e=this.entry(target),d=itemDefinition(e);
      const main=itemDefinition(this.model.equipment[MAIN_WEAPON_SLOT]);
      const emptyHint=target.key===SUPPORT_SLOT?
        (main?.weaponCategory==='twoHanded'?'Zablokowany (broń 2H)':main?.weaponCategory==='ranged'?'Amunicja – pusty slot':'Wyposażenie pomocnicze – puste'):
        SLOT_NAMES[target.key]+' – pusty';
      const label=d?d.name+(e.quantity>1?' ×'+e.quantity:'')+' – '+RARITIES[d.rarity].name:
        target.kind==='equipment'?emptyHint:'Puste miejsce';
      target.button.setAttribute('aria-label',label);
      target.button.style.cursor=d?'pointer':'default';
    }
    if(this.hover)this.hideTooltip();
  }
  update(time){
    this.sync();
    if(!this.canAct()&&(this.activeMenu||this.drag||this.quickClick.pending))this.cancelInteraction();
    if(!this.drag&&this.quickClick.pending){
      const pending=this.quickClick.pending;
      if(!this.quickClick.matches(pending.target,this.entry(pending.target)))this.cancelQuickClick();
      else{
        const ready=this.quickClick.take(performance.now());
        if(ready)this.openMenu(ready.target,ready.point);
      }
    }
    if(this.statusUntil&&time>=this.statusUntil){this.toast.style.display='none';this.statusUntil=0;}
  }
  status(result){
    if(!result.message)return;
    this.toast.textContent=result.message;
    this.toast.style.color=result.ok?'var(--ardea-text)':'var(--ardea-damage)';
    this.toast.style.display='block';
    this.statusUntil=(this.scene.time?.now??0)+2200;
  }
  position(panel,p,gap=9){
    const {width,height}=this.size;
    const w=panel.offsetWidth||parseFloat(panel.style.width)||160,h=panel.offsetHeight||100;
    let x=p.x+gap,y=p.y+gap;
    if(x+w>width-4)x=p.x-w-gap;
    if(y+h>height-4)y=p.y-h-gap;
    panel.style.left=clamp(x,4,Math.max(4,width-w-4))+'px';
    panel.style.top=clamp(y,4,Math.max(4,height-h-4))+'px';
  }
  hideTooltip(){this.hover=null;if(this.tooltip)this.tooltip.style.display='none';}
  showTooltip(t,e){
    if(!this.canShow()||this.drag||this.activeMenu)return;
    const entry=this.entry(t),d=itemDefinition(entry);
    if(!d)return;
    const rank=RARITIES[d.rarity],light=Theme.id==='parchment',color=light?rank.lightText:rank.text;
    this.hover=t;
    this.tooltip.replaceChildren();
    const palette=Theme.palette;
    // Rama w kolorze interfejsu odcina kartę od świata, a cienka
    // wewnętrzna obwódka nadal zachowuje kolor rangi.
    this.tooltip.style.border='2px solid '+palette.border;
    this.tooltip.style.boxShadow='0 0 0 1px '+palette.frame+', inset 0 0 0 1px '+rank.border+', 0 4px 14px #0009';
    this.tooltip.style.background=tooltipBackground(d.rarity);
    // Na jasnym pergaminie nasycone tło wymaga odrobinę ciemniejszych
    // napisów. Zmiana dotyczy tylko tej karty, nie całego motywu.
    const contrast={
      '--ardea-text':'#252128','--ardea-muted':'#28252b',
      '--ardea-positive':'#11290f','--ardea-damage':'#541d1c','--ardea-gold':'#38210c'
    };
    for(const [key,value] of Object.entries(contrast)){
      if(light&&d.rarity!=='common')this.tooltip.style.setProperty?.(key,value);
      else this.tooltip.style.removeProperty?.(key);
    }
    this.tooltip.style.width=Math.min(244,this.size.width-10)+'px';
    this.tooltip.style.maxHeight=Math.max(100,this.size.height-10)+'px';
    this.tooltip.style.fontSize=Math.max(11,12*(this.scene.kameraPostaci.zoom||1))+'px';
    // Nazwa i ranga zajmują pełną szerokość karty, niezależnie od ikonki.
    const header=node('div','text-align:center;padding:1px 0 7px;border-bottom:1px solid var(--ardea-slotBorder);');
    header.append(
      node('strong','display:block;font-size:15px;line-height:1.25;overflow-wrap:anywhere;color:'+color+';',d.name),
      node('div','margin-top:3px;font-size:11px;line-height:1.25;font-weight:700;letter-spacing:.35px;color:'+color+';',rank.name.toLocaleUpperCase('pl-PL'))
    );
    const typeRow=node('div','display:flex;align-items:center;gap:7px;margin:6px 0 5px;text-align:left;');
    const icon=node('img','display:block;width:28px;height:28px;flex:none;box-sizing:border-box;image-rendering:pixelated;border:1px solid '+rank.border+';background:'+rank.bg+';');icon.src=d.asset;icon.alt='';icon.draggable=false;
    typeRow.append(icon,node('div','min-width:0;overflow-wrap:anywhere;color:var(--ardea-muted);','Typ: '+d.type));
    this.tooltip.append(header,typeRow);
    if(d.heal)this.tooltip.append(node('div','margin-top:8px;font-weight:bold;color:var(--ardea-positive);','Przywraca '+d.heal+' HP'));
    for(const [key,value] of Object.entries(d.bonuses)){
      if(!value)continue;
      const row=node('div','display:flex;justify-content:space-between;align-items:baseline;gap:7px;margin-top:3px;');
      row.append(node('span','min-width:0;',STAT_LABELS[key]??key),node('strong','white-space:nowrap;color:var(--ardea-positive);',statValue(key,value)));
      this.tooltip.append(row);
    }
    if(d.weaponCategory)this.tooltip.append(node('div','margin-top:5px;color:var(--ardea-muted);','Kategoria: '+WEAPON_CATEGORIES[d.weaponCategory]));
    if(d.weaponCategory==='twoHanded')this.tooltip.append(node('div','color:var(--ardea-muted);','Blokuje wyposażenie pomocnicze.'));
    if(d.weaponCategory==='ranged')this.tooltip.append(node('div','color:var(--ardea-muted);','Slot pomocniczy przeznaczony na amunicję.'));
    if(d.description){
      // Dyskretny ornament w kolorze motywu, tylko nad opisem fabularnym.
      const ornament=node('div','display:flex;align-items:center;justify-content:center;gap:4px;height:7px;margin:9px 0 5px;opacity:.85;');
      ornament.setAttribute('aria-hidden','true');
      const curl='display:block;width:26px;height:5px;border-top:1px solid var(--ardea-border);border-radius:65% 55% 0 0;';
      ornament.append(
        node('span',curl+'transform:rotate(8deg);'),
        node('span','display:block;width:5px;height:5px;border:1px solid var(--ardea-border);transform:rotate(45deg);box-sizing:border-box;'),
        node('span',curl+'transform:rotate(-8deg);')
      );
      this.tooltip.append(ornament,node('div','font-style:italic;color:var(--ardea-muted);',d.description));
    }
    const req=node('div','margin-top:8px;padding-top:6px;border-top:1px solid var(--ardea-slotBorder);');
    const c=this.scene.postacGracza,levelColor=c.level<d.level?'var(--ardea-damage)':'var(--ardea-text)';
    req.append(node('div','color:'+levelColor+';','Wymagany poziom: '+d.level));
    if(d.professions){
      const good=d.professions.includes(c.profession);
      req.append(node('div','color:'+(good?'var(--ardea-text)':'var(--ardea-damage)')+';','Profesja: '+d.professions.map(x=>PROFESSION_NAMES[x]??x).join(', ')));
    }
    const footer=node('div','display:flex;justify-content:space-between;gap:4px;color:var(--ardea-gold);margin-top:6px;');
    footer.append(node('span','','Wartość: '+d.value+' złota'),node('span','',entry.quantity>1?'Sztuk: '+entry.quantity:''));
    req.append(footer);this.tooltip.append(req);
    this.tooltip.style.display='block';
    this.position(this.tooltip,this.point(e));
  }
  openMenu(t,p){
    const entry=this.entry(t),d=itemDefinition(entry);if(!d)return;
    this.hideTooltip();this.activeMenu=t;this.scene.inventoryBusy=true;
    this.menu.replaceChildren();
    this.menu.append(node('div','font-weight:600;max-width:170px;padding:4px 5px;color:var(--ardea-text);',d.name));
    const action=t.kind==='equipment'?'Zdejmij':d.heal?'Użyj':'Załóż';
    const b=menuButton(action,()=>{
      if(!this.canAct()){this.cancelInteraction();this.status({ok:false,message:this.denied()});return;}
      if(t.kind==='equipment')this.perform('unequip',{key:t.key});
      else this.perform('activate',{page:t.page,index:t.index});
      this.closeMenu();this.focusGame();
    });
    if(!this.freeingLoot())this.menu.append(b);
    if(t.kind==='bag')this.menu.append(menuButton('Przenieś do torby '+(2-t.page),()=>{
      if(this.canAct())this.perform('moveToPage',{page:t.page,index:t.index,toPage:1-t.page});
      this.closeMenu();this.focusGame();
    }));
    if(t.kind==='bag'){
      const remove=(action)=>()=>{
        if(!this.canAct()||!this.entry(t)){this.closeMenu();return;}
        // Zniszczenie wymaga drugiego świadomego kliknięcia; przy wyrzuceniu
        // także informujemy, że cały stos trafi na mapę.
        this.menu.replaceChildren(node('div','padding:5px;max-width:180px;',action==='destroy'?
          'Zniszczyć cały stos bezpowrotnie?':'Wyrzucić cały stos na mapę?'));
        this.menu.append(menuButton('Potwierdź',()=>{
          if(this.canAct())this.perform(action,{page:t.page,index:t.index});
          this.closeMenu();this.focusGame();
        }),menuButton('Anuluj',()=>{this.closeMenu();this.focusGame();}));
      };
      this.menu.append(menuButton('Wyrzuć na mapę',remove('drop')),menuButton('Zniszcz',remove('destroy')));
    }
    this.menu.append(menuButton('Anuluj',()=>{this.closeMenu();this.focusGame();}));
    this.shield.style.display='block';this.menu.style.display='flex';this.layer.style.zIndex='11';
    this.position(this.menu,p,5);
  }
  cancelQuickClick(){this.quickClick.clear();if(!this.drag&&!this.activeMenu)this.scene.inventoryBusy=false;}
  closeMenu(){this.activeMenu=null;this.menu.style.display='none';this.shield.style.display='none';this.layer.style.zIndex='4';if(!this.drag)this.scene.inventoryBusy=false;}
  onDown(t,e){
    if(e.button!==0||this.drag||!this.canShow())return;
    e.preventDefault();
    if(this.quickClick.pending&&!this.quickClick.matches(t,this.entry(t)))this.cancelQuickClick();
    if(this.scene.chatTyping)this.scene.chatPanel?.releaseTyping();
    if(!this.entry(t)){this.focusGame();return;}
    this.hideTooltip();
    if(!this.canAct()){this.status({ok:false,message:this.denied()});return;}
    this.stopMovement();
    this.drag={target:t,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    t.button.setPointerCapture?.(e.pointerId);
  }
  onMove(e){
    const d=this.drag;if(!d||d.id!==e.pointerId)return;
    const entry=this.entry(d.target),def=itemDefinition(entry);
    if(!def){this.cancelInteraction();return;}
    if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>5){
      d.moved=true;
      this.cancelQuickClick();
      this.ghostImage.src=def.asset;
      const z=this.scene.kameraPostaci.zoom||1,w=32*z;
      Object.assign(this.ghost.style,{width:w+'px',height:w+'px',background:RARITIES[def.rarity].bg,borderColor:RARITIES[def.rarity].border,display:'block'});
      if(d.target.kind==='bag')this.equipOutline.style.display='block';
    }
    if(d.moved){
      const p=this.point(e),r=equipmentRect(this.scene.kameraPostaci);
      this.ghost.style.left=(p.x-16*(this.scene.kameraPostaci.zoom||1))+'px';
      this.ghost.style.top=(p.y-16*(this.scene.kameraPostaci.zoom||1))+'px';
      this.equipOutline.style.background=inRect(p,r)?'#d9c18735':'#d9c18714';
    }
  }
  onUp(e){
    const d=this.drag;if(!d||d.id!==e.pointerId)return;
    const p=this.point(e);this.drag=null;
    this.ghost.style.display='none';this.equipOutline.style.display='none';
    if(d.target.button.hasPointerCapture?.(d.id))d.target.button.releasePointerCapture(d.id);
    if(!this.canAct()){this.cancelQuickClick();this.scene.inventoryBusy=false;return;}
    if(!d.moved){
      const entry=this.entry(d.target);
      if(!this.freeingLoot()&&quickUsable(d.target,itemDefinition(entry))){
        if(this.quickClick.click(d.target,entry,p,performance.now())==='use'){
          this.scene.inventoryBusy=false;
          this.perform('activate',{page:d.target.page,index:d.target.index});
          this.focusGame();
        }
      }else{
        this.cancelQuickClick();this.openMenu(d.target,p);
        if(!this.activeMenu)this.scene.inventoryBusy=false;
      }
      return;
    }
    this.scene.inventoryBusy=false;
    const dest=this.targets.find(t=>t.kind==='bag'&&t.page===this.scene.aktywnaStronaEkwipunku&&inRect(p,t.rect));
    const slot=d.target;
    if(slot.kind==='bag'){
      if(inRect(p,equipmentRect(this.scene.kameraPostaci))){
        this.perform('activate',{page:slot.page,index:slot.index});
      }else if(dest){
        this.perform('move',{page:slot.page,index:slot.index,toPage:dest.page,toIndex:dest.index});
      }else{
        const tab=this.scene.przyciskiZakladekEkwipunku.findIndex(o=>inRect(p,slotRect(o.tlo,this.scene.kameraPostaci)));
        if(tab>=0)this.perform('moveToPage',{page:slot.page,index:slot.index,toPage:tab});
      }
    }else if(dest)this.perform('unequip',{key:slot.key,toPage:dest.page,toIndex:dest.index});
    this.focusGame();
  }
  apply(result){
    if(result.ok)this.scene.odswiezPanelPostaci();
    this.status(result);
  }
  cancelInteraction(){
    const d=this.drag;this.drag=null;
    this.quickClick.clear();
    if(d&&d.target.button.hasPointerCapture?.(d.id))d.target.button.releasePointerCapture(d.id);
    this.ghost.style.display='none';this.equipOutline.style.display='none';this.closeMenu();this.hideTooltip();
    this.scene.inventoryBusy=false;
  }
  destroy(){
    this.cancelInteraction();window.removeEventListener('keydown',this.keyHandler,true);
    window.removeEventListener('blur',this.blurHandler);window.removeEventListener('pointerdown',this.outsideHandler,true);this.layer.remove();
  }
}
