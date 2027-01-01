import {SKIN} from './WindowSkin.js';
import PlayerStats from '../player/PlayerStats.js';
import {ensureBuilds,remainingPoints,skillsFor,skillInfo,skillSummary,learnSkill,unlearnSkill,selectBuild,SKILL_MIN_LEVEL,SKILL_MAX_RANK} from '../skills/SkillSystem.js';

function node(tag,css='',text){
  const n=document.createElement(tag);n.style.cssText=css;if(text!=null)n.textContent=text;return n;
}
const buttonStyle='padding:7px 10px;background:var(--ardea-button);color:var(--ardea-text);font:inherit;cursor:pointer;'+SKIN.button;
function button(label,fn,disabled=false){
  const b=node('button',buttonStyle,label);b.type='button';b.disabled=disabled;
  if(disabled){b.style.opacity='.45';b.style.cursor='default';}
  b.addEventListener('click',fn);return b;
}

export default class SkillPanel{
  constructor(scene,root){
    this.scene=scene;this.root=root;this.category='active';
    scene.skillPanelOpen=false;
    this.layer=node('div','position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:auto;background:#0008;z-index:25;font:14px Arial,sans-serif;color:var(--ardea-text);');
    this.layer.setAttribute('role','dialog');this.layer.setAttribute('aria-modal','true');this.layer.setAttribute('aria-label','Umiejętności');
    this.panel=node('section','box-sizing:border-box;width:min(760px,calc(100% - 26px));max-height:calc(100% - 30px);display:flex;flex-direction:column;gap:8px;padding:12px;'+SKIN.surface+SKIN.window+'');
    this.layer.append(this.panel);root.append(this.layer);
    ['pointerdown','pointerup','mousedown','mouseup','click','wheel','contextmenu'].forEach(name=>
      this.layer.addEventListener(name,e=>e.stopPropagation()));
    this.layer.addEventListener('pointerdown',e=>{if(e.target===this.layer)this.close();});
    this.keyHandler=e=>{
      if(!scene.skillPanelOpen)return;
      if(e.type==='keydown'&&e.key==='Escape'){e.preventDefault();this.close();}
      if(e.type==='keydown'&&e.key==='Tab'){
        const controls=Array.from(this.panel.querySelectorAll('button:not(:disabled)'));
        if(controls.length){
          const i=controls.indexOf(document.activeElement);
          const next=i<0?(e.shiftKey?controls.length-1:0):(i+(e.shiftKey?-1:1)+controls.length)%controls.length;
          e.preventDefault();controls[next].focus();
        }
      }
      // Zostawiamy Enter/Spację przyciskom, blokujemy grę pod oknem.
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown',this.keyHandler,true);
    window.addEventListener('keyup',this.keyHandler,true);
    scene.events.once('shutdown',()=>this.destroy());
  }
  toggle(){if(this.scene.skillPanelOpen)this.close();else this.open();}
  open(){
    const s=this.scene;
    if(s.multiplayerMode&&!s.onlineScene?.selfId)return;
    if(s.partyPanelOpen)return;
    if(s.combatPanel||s.worldMapOpen||s.inventoryBusy||s.dialogOpen||s.journalOpen||s.ustawieniaOtwarte||s.menuNPC)return;
    s.chatPanel?.releaseTyping();
    s.zatrzymajRuch();s.celPotwora=null;s.oczekujeNaNPC=false;s.sterowanieReczne=false;
    s.player?.setVelocity(0,0);s.player?.anims.stop();s.input.keyboard?.resetKeys();
    s.skillPanelOpen=true;this.layer.style.display='flex';this.render();this.panel.querySelector('button')?.focus();
  }
  close(){
    if(!this.scene.skillPanelOpen)return;
    this.scene.skillPanelOpen=false;this.layer.style.display='none';
    this.scene.input.keyboard?.resetKeys();
    const canvas=this.scene.game.canvas;canvas.tabIndex=-1;canvas.focus({preventScroll:true});
  }
  destroy(){
    this.scene.skillPanelOpen=false;
    window.removeEventListener('keydown',this.keyHandler,true);
    window.removeEventListener('keyup',this.keyHandler,true);
    this.layer.remove();
  }
  render(){
    const s=this.scene,c=s.postacGracza,builds=ensureBuilds(c),index=c.activeSkillBuild,ranks=builds[index].ranks;
    const points=remainingPoints(c),oldScroll=this.list?.scrollTop??0;
    this.panel.replaceChildren();
    const top=node('div','display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:7px;'+SKIN.separator+'');
    top.append(node('strong','font:700 21px Georgia,serif;color:var(--ardea-accent);','Umiejętności'),button('Zamknij',()=>this.close()));
    const meta=node('div','display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;');
    meta.append(node('span','color:var(--ardea-muted);',PlayerStats.getProfessionName(c)+' · '+c.level+' lvl'),
      node('strong','color:var(--ardea-accent);','Punkty: '+points+' / '+(c.skillPoints??0)));
    const statRow=node('div','display:flex;gap:7px;align-items:center;flex-wrap:wrap;padding:6px;background:var(--ardea-inset);'+SKIN.inset+'');
    statRow.append(node('strong','','Punkty statystyk: '+(c.statPoints??0)));
    for(const [stat,label] of [['strength','Siła'],['dexterity','Zręczność'],['intelligence','Inteligencja']]){
      statRow.append(button(label+' +',()=>{
        if(s.combatPanel)return;
        if(s.multiplayerMode){s.onlineScene?.progressionAction('stat',{stat});return;}
        if(PlayerStats.spendStatPoint(c,stat)){s.odswiezPanelPostaci();this.render();}
      },!c.statPoints||Boolean(s.onlineScene?.progressionPending)));
    }
    const buildRow=node('div','display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;');
    builds.forEach((build,i)=>{
      const b=button(build.name,()=>{
        if(s.combatPanel)return;
        if(s.multiplayerMode){s.onlineScene?.progressionAction('build',{index:i});return;}
        selectBuild(c,i);PlayerStats.updateResources(c);s.odswiezPanelPostaci();this.render();
      });
      b.setAttribute('aria-pressed',String(i===index));
      if(i===index){b.style.background='var(--ardea-active)';b.style.fontWeight='700';}
      buildRow.append(b);
    });
    const categoryRow=node('div','display:flex;gap:4px;');
    for(const [id,title] of [['active','Aktywne'],['passive','Pasywne']]){
      const b=button(title,()=>{this.category=id;this.list.scrollTop=0;this.render();});
      if(id===this.category)b.style.background='var(--ardea-active)';
      b.setAttribute('aria-pressed',String(id===this.category));categoryRow.append(b);
    }
    const note=node('div','font-size:12px;color:var(--ardea-muted);line-height:1.35;',
      c.level<SKILL_MIN_LEVEL?'Drzewko odblokuje się na 15 lvl.':'Każdy zestaw posiada osobną pulę. Zmiana zestawu nie odnawia HP ani zasobów.');
    this.list=node('div','display:flex;flex-direction:column;gap:5px;min-height:0;overflow:auto;scrollbar-color:var(--ardea-active) var(--ardea-inset);');
    const unlocked=c.level>=SKILL_MIN_LEVEL;
    const testMode=Boolean(s.skillTestLevel);
    for(const def of skillsFor(c.profession).filter(x=>x.group===this.category)){
      const rank=ranks[def.id]??0;
      const preview=skillInfo(c,def.id,Math.max(1,rank));
      const row=node('div','display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;background:var(--ardea-inset);'+SKIN.inset+'');
      const info=node('div','display:flex;flex:1;min-width:0;flex-direction:column;gap:3px;');
      const head=node('strong','font-size:14px;color:var(--ardea-accent);',def.name);
      const desc=node('span','font-size:12px;line-height:1.3;color:var(--ardea-muted);',def.description);
      const summary=node('span','font-size:12px;font-weight:600;',skillSummary(preview)+(rank===0?' (ranga 1)':''));
      info.append(head,desc,summary);
      const controls=node('div','display:flex;align-items:center;gap:4px;flex-shrink:0;');
      controls.append(node('strong','min-width:44px;text-align:right;',rank+'/'+SKILL_MAX_RANK));
      const add=button('+',()=>{
        if(s.combatPanel)return;
        if(s.multiplayerMode){s.onlineScene?.progressionAction('learn',{skillId:def.id,index});return;}
        if(!learnSkill(c,def.id,index))return;
        PlayerStats.updateResources(c);s.odswiezPanelPostaci();this.render();
      },!unlocked||points<=0||rank>=SKILL_MAX_RANK||Boolean(s.onlineScene?.progressionPending));
      add.title='Rozwiń: '+def.name;add.setAttribute('aria-label',add.title);
      controls.append(add);
      // Zwrot pojedynczego punktu dostępny WYŁĄCZNIE podczas trybu testowego.
      if(testMode)controls.append(button('−',()=>{
        if(s.combatPanel||!unlearnSkill(c,def.id,index))return;
        PlayerStats.updateResources(c);s.odswiezPanelPostaci();this.render();
      },rank===0));
      row.append(info,controls);this.list.append(row);
    }
    this.panel.append(top,meta,statRow,buildRow,categoryRow,note,this.list);
    this.list.scrollTop=oldScroll;
  }
}
