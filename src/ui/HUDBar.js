import {SKIN} from './WindowSkin.js';
import {hudIcon} from './HUDIcons.js';
import {copyLocation,locationBox,minimapBox} from './HUDLocation.js';
export const HUD_TILES=Object.freeze([
  ['world','Mapa świata'],['mini','Minimapa'],['friends','Znajomi'],['clan','Klan'],
  ['skills','Umiejętności'],['party','Drużyna'],['quests','Zadania'],['settings','Ustawienia']
]);
export const HUD_TILE_SIZE=54, HUD_TILE_GAP=5;
const inputTarget=e=>['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)||e.target?.isContentEditable;
export function shortcutAction(e,{combat=false,finished=false,blocked=false}={}){
  if(e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||inputTarget(e)||blocked)return null;
  const key=e.key?.toLowerCase();
  if(combat)return key==='z'&&finished?'finish':key==='s'&&!finished?'auto':null;
  return key==='g'?'invite':null; // X zarezerwowany dla PvP, jeszcze bez akcji.
}
export default class HUDBar{
  constructor(s,root){
    this.scene=s;this.buttons=new Map();
    const el=this.el=document.createElement('nav');
    el.style.cssText='position:absolute;display:flex;flex-direction:column;gap:5px;width:54px;pointer-events:auto;z-index:5;';
    el.setAttribute('aria-label','Menu gry');
    for(const [key,label] of HUD_TILES){
      const b=document.createElement('button');b.type='button';b.title=key==='clan'?label+' (w przygotowaniu)':label;
      b.setAttribute('aria-label',b.title);b.style.cssText='box-sizing:border-box;width:54px;height:54px;flex:none;display:grid;place-items:center;background:rgba(48,39,30,.73);color:#e2c99a;border:1px solid #9a8159;border-radius:7px;box-shadow:0 2px 3px #0005;cursor:pointer;padding:0;position:relative;';
      b.append(hudIcon(key));b.addEventListener('mouseenter',()=>{b.style.background='rgba(70,53,36,.94)';});
      b.addEventListener('mouseleave',()=>{b.style.background='rgba(48,39,30,.73)';});
      b.addEventListener('click',()=>{this.act(key);if(!s.chatTyping)s.game.canvas.focus({preventScroll:true});});
      if(key==='clan'){b.disabled=true;b.style.opacity='.58';b.style.cursor='default';}
      if(!s.multiplayerMode&&['party','friends'].includes(key)){b.disabled=true;b.style.opacity='.58';b.title=label+' (online)';}
      this.buttons.set(key,b);el.append(b);
    }
    for(const ev of ['pointerdown','pointerup','mousedown','mouseup','click','wheel','contextmenu'])el.addEventListener(ev,e=>e.stopPropagation());
    root.append(el);
    this.location=document.createElement('div');
    this.location.style.cssText='position:absolute;display:flex;align-items:center;gap:10px;min-width:0;height:40px;box-sizing:border-box;padding:0 5px 0 12px;background:rgba(48,39,30,.88);color:#f3e7d0;font:600 16px Georgia,serif;pointer-events:auto;z-index:5;'+SKIN.panel+'';
    this.location.setAttribute('aria-label','Aktualna lokacja i współrzędne');
    this.locationName=document.createElement('span');this.locationName.style.cssText='white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;font:700 17px Georgia,serif;text-shadow:0 1px 2px #241b13;';
    this.locationCoords=document.createElement('span');this.locationCoords.style.cssText='white-space:nowrap;flex:none;color:#edd3a0;font:600 15px Arial,sans-serif;font-variant-numeric:tabular-nums;';
    this.copy=document.createElement('button');this.copy.type='button';this.copy.title='Kopiuj lokację i współrzędne';this.copy.setAttribute('aria-label',this.copy.title);
    this.copy.style.cssText='width:31px;height:30px;padding:3px;box-sizing:border-box;display:grid;place-items:center;flex:none;cursor:pointer;background:#514331;'+SKIN.button+'';
    const copyIcon=hudIcon('copy');copyIcon.style.width='21px';copyIcon.style.height='21px';this.copy.append(copyIcon);
    this.copy.addEventListener('click',async()=>{
      const text=this.locationData?.text;
      const copied=await copyLocation(text);if(!this.copy.isConnected)return;
      this.copy.title=copied?'Skopiowano: '+text:'Nie udało się skopiować';
      this.copy.style.borderColor=copied?'#97c786':'#d28478';clearTimeout(this.copyTimer);
      this.copyTimer=setTimeout(()=>{this.copy.title='Kopiuj lokację i współrzędne';this.copy.style.borderColor='#9a8159';},1600);
      if(!s.chatTyping)s.game.canvas.focus({preventScroll:true});
    });
    this.location.append(this.locationName,this.locationCoords,this.copy);
    for(const ev of ['pointerdown','pointerup','mousedown','mouseup','click','wheel','contextmenu'])this.location.addEventListener(ev,e=>e.stopPropagation());
    root.append(this.location);this.setLocation(s.locationInfo??{name:'Mapa',coords:'',text:'Mapa'});

    this.keyHandler=e=>{
      const blocked=s.chatTyping||s.authPanel?.isOpen||s.worldMapOpen||s.skillPanelOpen||s.ustawieniaOtwarte||s.dialogOpen||s.journalOpen||s.inventoryBusy||s.menuNPC;
      const action=shortcutAction(e,{combat:Boolean(s.combatPanel),finished:Boolean(s.combat?.result),blocked});
      if(!action)return;
      if(action==='invite'&&!s.multiplayerMode)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(action==='finish'){if(!s.lootPanel?.blocking)s.zakonczWalke();}
      else if(action==='auto'){if(!s.combatSelection)s.przelaczAutomatWalki();}
      else s.onlineScene?.inviteNearby();
    };
    window.addEventListener('keydown',this.keyHandler,true);
    s.events.once('shutdown',()=>this.destroy());
    this.update();
  }
  setLocation(info){
    if(!info||this.locationData?.text===info.text)return;
    this.locationData=info;this.locationName.textContent=info.name;this.locationCoords.textContent=info.coords;
    this.locationName.title=info.text;
  }
  act(key){
    const s=this.scene,p=s.onlineScene?.partyPanel;
    if(key==='party'||key==='friends'){p?.toggle(key);return;}
    if(key==='mini'){s.mapPanel?.setCollapsed(!s.mapPanel.collapsed);return;}
    p?.close();
    if(key==='world')s.mapPanel?.openWorld();
    if(key==='skills')s.skillPanel?.toggle();
    if(key==='quests')s.pokazDziennikZadan();
    if(key==='settings')s.pokazUstawieniaGrafiki();
  }
  update(){
    const s=this.scene,m=s.cameras.main;
    const show=!s.combatPanel&&!s.authPanel?.isOpen&&!s.worldMapOpen&&!s.skillPanelOpen&&!s.ustawieniaOtwarte&&!s.journalOpen&&!s.dialogOpen;
    this.el.style.display=show?'flex':'none';this.el.style.left=m.x+7+'px';this.el.style.top=m.y+8+'px';
    const miniWidth=s.mapPanel&&!s.mapPanel.collapsed&&s.mapPanel.dock?.state.pinned!==false?minimapBox(m,s.kameraPostaci?.zoom||1).width:0;
    const loc=locationBox(m,miniWidth);
    this.location.style.display=show?'flex':'none';this.location.style.left=loc.x+'px';this.location.style.top=loc.y+'px';this.location.style.maxWidth=loc.maxWidth+'px';
    const p=s.onlineScene?.partyPanel;
    const active={party:p?.kind==='party',friends:p?.kind==='friends',mini:!s.mapPanel?.collapsed};
    for(const [key,b] of this.buttons){
      const on=!!active[key];b.setAttribute('aria-pressed',String(on));b.style.borderColor=on?'#f0cb77':'#9a8159';
    }
    if(!show)p?.close();
  }
  destroy(){clearTimeout(this.copyTimer);window.removeEventListener('keydown',this.keyHandler,true);this.el.remove();this.location.remove();}
}
