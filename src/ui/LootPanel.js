import {itemDefinition,RARITIES,STAT_LABELS,statValue,PROFESSION_NAMES,WEAPON_CATEGORIES} from '../items/ItemCatalog.js';
import {LootDelivery,LootVote,LOOT_TIMEOUT_MS,highestRarity,rollLoot} from '../items/LootRules.js';
import {monsterRank} from '../monsters/MonsterRanks.js';

const KEY='ardea.loot.autoClose.v1';
export function readLootAutoClose(){try{return localStorage.getItem(KEY)==='1';}catch{return false;}}
export function saveLootAutoClose(value){try{localStorage.setItem(KEY,value?'1':'0');}catch{}}
export function autoCloseLoot(view,enabled){
  return Boolean(enabled&&view?.awarded?.length&&!view.pending?.length&&!view.lost?.length&&
    !view.notWon?.length&&!view.voting&&['common','unique'].includes(highestRarity(view.awarded)));
}
const node=(tag,style='',text)=>{const el=document.createElement(tag);el.style.cssText=style;if(text!=null)el.textContent=text;return el;};
const button=(text,action)=>{
  const el=node('button','font:700 12px Arial;color:#f5e9d1;background:#624c36;border:1px solid #b89a6b;border-radius:5px;padding:8px 13px;box-shadow:inset 0 1px 0 #ffffff1a;cursor:pointer;',text);
  el.type='button';el.addEventListener('click',action);return el;
};
// U legendy stonowane złoto obejmuje cały panel, także listę przedmiotów.
// Ciemne warianty kolorów nazw zapewniają kontrast na złotym tle.
export const LOOT_SURFACES=Object.freeze({
  common:{background:'#352a20',action:'#624c36',border:'#9c8058'},
  unique:{background:'linear-gradient(155deg, #2e5134 0%, #223c28 100%)',action:'#355b39',border:RARITIES.unique.border},
  epic:{background:'linear-gradient(155deg, #4e345f 0%, #382645 100%)',action:'#5a3b6d',border:RARITIES.epic.border},
  legendary:{background:'linear-gradient(145deg, #c99e56 0%, #bc8e43 32%, #ad7d32 67%, #be9147 100%)',action:'linear-gradient(150deg,#d9b469,#c29242)',border:'#e8c568'}
});
// Epik animuje obwódkę; legenda dodatkowo delikatnie rozjaśnia cały panel.
// Oba efekty są płynne, bez zmiany rozmiaru lub położenia.
const EPIC_SOFT='0 0 12px 3px #ba91dc70,0 0 30px 7px #ba91dc40,0 6px 20px #000b';
const EPIC_BRIGHT='0 0 16px 4px #ba91dc95,0 0 35px 9px #ba91dc53,0 6px 20px #000b';
const GOLD_FRAME='inset 0 0 0 3px #372b16,inset 0 0 0 4px #d4ae55';
const GOLD_SOFT=GOLD_FRAME+',0 0 13px 3px #f4d37885,0 0 32px 8px #f4d34d48,0 6px 20px #000b';
const GOLD_BRIGHT=GOLD_FRAME+',0 0 19px 5px #ffe29ab5,0 0 42px 10px #f4d34d65,0 6px 20px #000b';
const GOLD_OPEN=GOLD_FRAME+',0 0 23px 6px #ffe5aabb,0 0 46px 12px #f4d34d70,0 6px 20px #000b';
const EFFECTS_CSS=`
@keyframes ardea-loot-epic-pulse{0%,100%{box-shadow:${EPIC_SOFT}}50%{box-shadow:${EPIC_BRIGHT}}}
@keyframes ardea-loot-gold-opening{0%{box-shadow:${GOLD_SOFT};filter:brightness(1)}40%{box-shadow:${GOLD_OPEN};filter:brightness(1.14)}100%{box-shadow:${GOLD_SOFT};filter:brightness(1)}}
@keyframes ardea-loot-gold-pulse{0%,100%{box-shadow:${GOLD_SOFT};filter:brightness(1)}50%{box-shadow:${GOLD_BRIGHT};filter:brightness(1.12)}}
@media (prefers-reduced-motion: reduce){.ardea-loot-dialog{animation:none!important}}
`;
export function lootWindowRarity(view){
  // Podczas głosowania pokazujemy stawkę. Po rozstrzygnięciu ranga okna
  // wynika z łupu gracza (także oczekującego), nie z cudzej wygranej.
  return highestRarity(view?.voting?view.entries:[...(view?.awarded??[]),...(view?.pending??[])]);
}
const VOTE_STYLES=Object.freeze({
  yes:{label:'✓ CHCĘ',background:'#3b693c',borderColor:'#99c18b',color:'#f0f9e9'},
  no:{label:'✕ NIE CHCĘ',background:'#843c37',borderColor:'#d69285',color:'#fff0ea'}
});
function voteControl(wants,action=null,selected=false){
  const palette=VOTE_STYLES[wants?'yes':'no'];
  const element=action?button(palette.label,action):node('strong','',palette.label);
  Object.assign(element.style,{background:palette.background,border:'1px solid '+palette.borderColor,
    color:palette.color,font:'700 11px Arial, sans-serif',padding:'6px 9px',borderRadius:'5px',
    whiteSpace:'nowrap',textAlign:'center',display:'block',boxSizing:'border-box'});
  if(action){
    element.setAttribute('aria-pressed',String(selected));
    if(selected){
      element.style.boxShadow='inset 0 0 0 1px #fff1bd,0 0 5px #fff1bd65';
      element.style.borderColor='#fff1bd';
      element.style.fontWeight='bold';
    }
    element.title=selected?'Kliknij ponownie, aby cofnąć decyzję':'Wybierz';
  }else element.setAttribute('role','status');
  return element;
}
const itemInfo=e=>{
  const d=itemDefinition(e);
  if(!d)return '';
  return [d.name,RARITIES[d.rarity].name,d.type,'Wymagany poziom: '+d.level,
    ...(d.professions?['Profesja: '+d.professions.map(p=>PROFESSION_NAMES[p]??p).join(', ')]:[]),
    ...(d.heal?['Przywraca '+d.heal+' HP']:[]),
    ...(d.weaponCategory?['Kategoria: '+WEAPON_CATEGORIES[d.weaponCategory]]:[]),
    ...Object.entries(d.bonuses).map(([k,v])=>(STAT_LABELS[k]??k)+': '+statValue(k,v)),
    ...(d.description?[d.description]:[]),'Wartość: '+d.value+' złota'].join('\n');
};
export const TEST_LOOT_IDS=Object.freeze({common:'hide_boots',unique:'wood_shield',epic:'wood_pendant',legendary:'wood_charm'});
export function sampleLoot(mode){
  return (mode==='all'?Object.values(TEST_LOOT_IDS):TEST_LOOT_IDS[mode]?[TEST_LOOT_IDS[mode]]:[]).map(id=>({id,quantity:1}));
}

// DOM leży nad areną, ale nie zasłania ani nie blokuje bocznych toreb.
// Nie daje klientowi żadnej władzy nad nagrodą w trybie online.
export default class LootPanel{
  constructor(scene,root){
    this.scene=scene;this.root=root;this.data=null;this.dismissed=null;this.signature='';this.lastFree=null;
    this.autoClose=readLootAutoClose();this.localDelivery=null;this.localVote=null;this.serial=0;
    this.el=node('section','box-sizing:border-box;position:absolute;display:none;pointer-events:auto;z-index:9;transform:translate(-50%,-50%);background:#352a20;color:#f4e7d2;border:2px solid #9c8058;border-radius:10px;padding:14px;font:13px Arial,sans-serif;');
    this.el.setAttribute('aria-label','Łupy');this.el.setAttribute('role','dialog');
    for(const ev of ['pointerdown','pointerup','pointermove','mousedown','mouseup','click','dblclick','contextmenu','wheel'])this.el.addEventListener(ev,e=>e.stopPropagation());
    this.el.className='ardea-loot-dialog';
    this.effectsStyle=node('style','',EFFECTS_CSS);
    root.append(this.effectsStyle,this.el);
    scene.events.once('shutdown',()=>{this.el.remove();this.effectsStyle.remove();});
  }
  get blocking(){return Boolean(this.data?.pending?.length||this.data?.voting);}
  setAutoClose(value){this.autoClose=Boolean(value);saveLootAutoClose(this.autoClose);}
  updateGeometry(){
    const s=this.scene,map=s.cameras.main,p=s.combatPanel;
    // Środek pola bitwy (bez logu), a po zamknięciu walki środek mapy.
    const a=p?.arena??{x:0,y:0,width:map.width,height:map.height};
    const w=Math.min(340,Math.max(156,a.width-28));
    Object.assign(this.el.style,{left:(map.x+a.x+a.width/2)+'px',top:(map.y+a.y+a.height/2)+'px',
      width:w+'px',maxHeight:Math.max(120,a.height-20)+'px',overflowY:'auto'});
  }
  setView(view){
    if(!view||!(view.awarded?.length||view.pending?.length||view.lost?.length||view.notWon?.length||view.voting)){
      this.data=null;this.signature='';this.hide();return;
    }
    const now=performance.now(),same=this.data?.id===view.id;
    const deadline=now+Math.max(0,view.remainingMs??0);
    this.deadline=same&&this.blocking&&Boolean(this.data?.voting)===Boolean(view.voting)&&this.deadline?Math.min(this.deadline,deadline):deadline;
    const signature=JSON.stringify({...view,remainingMs:0});
    this.data=view;
    if(this.dismissed===view.id&&!this.blocking)return;
    if(signature===this.signature)return;
    this.signature=signature;this.render();
    this.closeAt=autoCloseLoot(view,this.autoClose)?now+850:null;
  }
  hide(){
    this.el.style.display='none';this.el.style.animation='none';this.visualKey=null;this.closeAt=null;
  }
  dismiss(){
    if(this.blocking)return;
    this.dismissed=this.data?.id;this.hide();
    this.scene.game?.canvas?.focus?.({preventScroll:true});
  }
  row(entry,state,controls=null,gold=false){
    const d=itemDefinition(entry);if(!d)return null;
    const rank=RARITIES[d.rarity],r=node('div','display:flex;align-items:center;gap:8px;padding:7px 5px;border-bottom:1px solid '+(gold?'#76501b55':'rgba(246,229,207,.17)')+';');
    const icon=node('img','box-sizing:border-box;width:32px;height:32px;flex:none;image-rendering:pixelated;background:'+rank.bg+';border:1px solid '+rank.border+';border-radius:2px;');
    icon.src=d.asset;icon.alt='';icon.draggable=false;
    const desc=node('div','display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;');
    const nameColor=gold?({common:'#211e19',unique:'#0b200d',epic:'#2d103b',legendary:'#271800'}[d.rarity]):d.rarity==='legendary'?'#ffe6a4':rank.text;
    desc.append(node('strong','color:'+nameColor+';overflow-wrap:anywhere;',d.name+(entry.quantity>1?' ×'+entry.quantity:'')),
      node('span','font-size:11px;color:'+(gold?'#231509':'#e5d8c6')+';',rank.name+(state?' · '+state:'')));
    r.title=itemInfo(entry);r.tabIndex=0;
    r.append(icon,desc);
    if(controls)r.append(controls);
    return r;
  }
  render(){
    const v=this.data;
    const rarity=lootWindowRarity(v),rank=RARITIES[rarity],glow=rarity!=='common'?rank.border:null;
    const surface=LOOT_SURFACES[rarity],gold=rarity==='legendary';
    const detailColor=gold?'#231509':'#e5d8c6';
    this.el.style.background=surface.background;
    this.el.style.borderColor=surface.border;
    this.el.style.boxShadow=rarity==='legendary'?GOLD_SOFT:rarity==='epic'?EPIC_SOFT:glow?'0 0 12px 3px '+glow+'88,0 0 32px 9px '+glow+'4a,0 6px 20px #000b':'inset 0 0 0 2px #251d16,inset 0 0 0 3px #746047,0 5px 16px #0009';
    // Nie restartuj animacji przy zmianie głosu ani odświeżaniu licznika.
    const visualKey=v.id+':'+rarity;
    if(this.visualKey!==visualKey){
      this.visualKey=visualKey;
      this.el.style.animation='none';void this.el.offsetWidth;
      this.el.style.animation=rarity==='legendary'?'ardea-loot-gold-opening 700ms ease-out 1,ardea-loot-gold-pulse 3.2s ease-in-out 700ms infinite':rarity==='epic'?'ardea-loot-epic-pulse 3.8s ease-in-out infinite':'none';
    }
    const headingStyle='margin:0 0 7px;text-align:center;letter-spacing:1px;font:700 20px Georgia;color:'+(gold?'#231509;':'#f5deb3;');
    this.el.replaceChildren(node('h3',headingStyle+(gold?'padding-bottom:7px;border-bottom:1px solid #80571d88;text-shadow:0 1px 0 #fff0ae80;':''),v.voting?'PODZIAŁ ŁUPÓW':'ŁUPY'));
    const list=node('div','margin:2px 0 9px;');
    const append=(entry,status,controls)=>{const r=this.row(entry,status,controls,gold);if(r)list.append(r);};
    for(const e of v.awarded??[])append(e,'Zdobyto');
    for(const e of v.pending??[])append(e,'Czeka na miejsce');
    for(const e of v.lost??[])append(e,'Przepadł');
    for(const e of v.notWon??[])append(e,'Inny uczestnik');
    if(v.voting)for(const e of v.entries??[]){
      const actions=node('div','display:flex;flex-direction:column;gap:4px;flex:none;');
      if(v.confirmed)actions.append(voteControl(e.choice!==false));
      else actions.append(voteControl(true,()=>this.vote(e.index,true),e.choice===true),
        voteControl(false,()=>this.vote(e.index,false),e.choice===false));
      append(e,'Głosowanie',actions);
    }
    this.el.append(list);
    this.timer=node('div','margin:6px 0;text-align:center;line-height:1.4;font-weight:700;color:'+(gold?'#231509':'#ffe0a7')+';');
    this.el.append(this.timer);
    if(v.pending?.length)this.el.append(node('div','font-size:12px;line-height:1.35;color:'+(gold?'#231509':'#f2dec5')+';text-align:center;','Kliknij przedmiot w torbie i wybierz Zniszcz lub Wyrzuć. Po czasie łup przepada.'));
    else if(v.voting){
      const progress=(v.confirmedCount??0)+'/'+(v.eligibleCount??0);
      if(v.confirmed)this.el.append(node('div','font-size:12px;color:'+(gold?'#231509':'#f5deb3')+';text-align:center;','Oczekiwanie na pozostałych graczy ('+progress+')'));
      else{
        this.el.append(node('div','font-size:12px;color:'+detailColor+';text-align:center;','Brak odpowiedzi oznacza CHCĘ.'));
        const footer=node('div','display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:8px;');
        const confirm=button('ZATWIERDŹ WYBÓR',()=>this.confirmVote());
        confirm.style.background=surface.action;confirm.style.borderColor=gold?'#80571d':surface.border;
        if(gold)confirm.style.color='#231509';
        footer.append(confirm,node('span','font-size:11px;color:'+detailColor+';','Zatwierdzono: '+progress));
        this.el.append(footer);
      }
    }
    else{
      const footer=node('div','display:flex;justify-content:center;');
      const close=button('ZAMKNIJ',()=>this.dismiss());
      close.style.background=surface.action;close.style.borderColor=gold?'#80571d':surface.border;
      if(gold)close.style.color='#231509';
      footer.append(close);this.el.append(footer);
    }
    this.el.style.display='block';this.updateGeometry();this.updateTimer();
  }
  updateTimer(){
    if(!this.timer||!this.blocking)return;
    const left=Math.max(0,Math.ceil((this.deadline-performance.now())/1000));
    const text=(this.data.pending?.length?'Brak miejsca w torbach · ':'Pozostało: ')+left+' s';
    if(this.timer.textContent!==text)this.timer.textContent=text;
  }
  checkCapacity(){
    const free=this.scene.inventorySystem?.freeSlots?.();
    if(!Number.isInteger(free)||free===this.lastFree)return;
    const previous=this.lastFree;this.lastFree=free;
    if(this.scene.multiplayerMode&&!this.scene.onlineScene?.selfId){this.lastFree=null;return;}
    if(free<=3&&(previous===null||free<previous)){
      const message=free===0?'Brak miejsca w torbach!':'Kończy się miejsce w torbach — wolne sloty: '+free+'.';
      this.scene.chatPanel?.addMessage('System',message,'System');
      this.scene.itemPanel?.status({ok:false,message});
    }
  }
  // Lokalny tryb demonstracyjny używa tej samej logiki, lecz nie wysyła
  // nic do serwera i nie zmienia produkcyjnej tabeli łupów.
  startLocal(fight,{sample=[],rank='normal',participants=['player']}={}){
    const entries=sample.length?sample:rollLoot(fight?.actor('monster')?.loot,participants.length);
    if(!entries.length)return;
    this.localFight=fight;this.localId='local-loot-'+(++this.serial);this.localNotWon=[];
    if(monsterRank(rank).vote&&participants.length>1){
      this.localVote=new LootVote(entries,participants,rank,performance.now());
      // Symulowani towarzysze odpowiadają na zmianę: chcę / nie chcę.
      for(const e of this.localVote.entries)participants.slice(1).forEach((id,i)=>this.localVote.vote(id,e.index,i%2===0,performance.now()));
      participants.slice(1).forEach(id=>this.localVote.confirm(id,performance.now()));
      this.syncLocalVote();
    }else{
      // Przy zwykłych potworach przydział automatyczny, również grupowy.
      const assigned=new LootVote(entries,participants,'normal',performance.now()).entries;
      this.localNotWon=[];
      this.beginLocalDelivery(assigned.filter(e=>e.winner==='player').map(({id,quantity})=>({id,quantity})));
    }
  }
  vote(index,wants){
    if(this.localVote){this.localVote.vote('player',index,wants,performance.now());this.syncLocalVote();}
    else if(this.scene.multiplayerMode)this.scene.onlineScene?.voteLoot(index,wants);
  }
  confirmVote(){
    if(this.localVote){this.localVote.confirm('player',performance.now());this.syncLocalVote();}
    else if(this.scene.multiplayerMode)this.scene.onlineScene?.confirmLoot();
  }
  syncLocalVote(){
    const v=this.localVote,now=performance.now();if(!v)return;
    if(v.resolve(now)){
      this.localVote=null;
      this.localNotWon=v.entries.filter(e=>e.winner!=='player').map(({id,quantity})=>({id,quantity}));
      this.beginLocalDelivery(v.entries.filter(e=>e.winner==='player').map(({id,quantity})=>({id,quantity})));
    }else this.setView({id:this.localId,voting:true,...v.view('player',now)});
  }
  beginLocalDelivery(entries){
    this.localDelivery=new LootDelivery(this.localId,entries,performance.now()+LOOT_TIMEOUT_MS);
    this.syncLocalDelivery();
    if(this.localDelivery?.pending.length)this.localFight?.system('Brak miejsca w torbach. Masz 20 s na zwolnienie miejsca.');
  }
  syncLocalDelivery(){
    const d=this.localDelivery;if(!d)return;
    const r=d.process(this.scene.inventorySystem,performance.now());
    for(const e of r.awarded)this.localFight?.system('Zdobyto: '+itemDefinition(e).name,{effect:'loot',itemId:e.id,quantity:e.quantity});
    for(const e of r.lost)this.localFight?.system('Łup przepadł: '+itemDefinition(e).name+'.');
    this.setView({...d.view(performance.now()),notWon:this.localNotWon});
    if(r.changed){
      this.scene.odswiezPanelPostaci();
      if(this.localFight===this.scene.combat)this.scene.combatPanel?.renderFight(this.localFight,this.scene.combatReward);
    }
    if(!d.pending.length){
      this.localDelivery=null;
      if(!r.changed&&this.localFight===this.scene.combat&&this.localFight)this.scene.combatPanel?.renderFight(this.localFight,this.scene.combatReward);
    }
  }
  update(){
    this.checkCapacity();if(this.el.style.display!=='none')this.updateGeometry();
    if(this.localVote)this.syncLocalVote();
    if(this.localDelivery)this.syncLocalDelivery();
    if(this.closeAt&&performance.now()>=this.closeAt)this.dismiss();
    this.updateTimer();
  }
}
