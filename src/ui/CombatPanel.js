import {roundedBox} from './WindowSkin.js';
import { monsterRank } from '../monsters/MonsterRanks.js';
import { Theme } from './Theme.js';
import { combatLogLines } from './CombatLog.js';
import { skillsFor, SKILL_MIN_LEVEL, resourceFor } from '../skills/SkillSystem.js';
import { arenaLayout } from './ArenaLayout.js';
import { combatBackgroundCrop } from './CombatBackgrounds.js';
import { combatLayout } from './CombatLayout.js';
import { skillAvailability, toggleCombatSkill, combatAttackChoice } from './CombatSelection.js';
import { combatStatsView, combatStatsLines } from '../combat/CombatStatsView.js';
import { publicHPPercent } from '../combat/CombatVisibility.js';
import { combatTargetState } from './CombatTargets.js';
import { AuraTextureCache, createFighterAura } from './FighterAura.js';
import { secondsLeft } from '../combat/TurnClock.js';
// Interfejs pojedynku: osobna kamera areny i przewijana historia.
export function resourceBarState(profession,resources){
  const key=resourceFor(profession);
  const max=Math.max(0,resources?.[key]?.max??0);
  const current=Math.min(max,Math.max(0,resources?.[key]?.current??0));
  const fraction=max>0?current/max:0;
  return {key,fraction,text:(key==='mana'?'Mana':'Energia')+': '+current+'/'+max+' · '+Math.round(fraction*100)+'%'};
}
// Tylko własne i sojusznicze HP można wyświetlić w pełnych liczbach.
export function healthBarState(hp,mode='full'){
  if(mode==='public'){
    const percent=publicHPPercent(hp);
    return {fraction:percent/100,text:percent+'%',detail:'HP: '+percent+'%'};
  }
  const fraction=Math.max(0,Math.min(1,hp.current/Math.max(1,hp.max)));
  const percent=Math.round(fraction*100)+'%';
  return {fraction,text:mode==='full'?percent+' · '+hp.current+'/'+hp.max:percent,
    detail:hp.current+'/'+hp.max+' HP · '+percent};
}
const LOG_PAGE_SIZE=16, LOG_PAGE_OVERLAP=4;
const RESOURCE_COLORS={
  mana:{background:0x142b40,fill:0x489edb,border:0x52758e},
  energy:{background:0x3d2c19,fill:0xd99432,border:0x937044}
};
export default class CombatPanel {
  constructor(scene,selectedSkill=null) {
    this.scene = scene;
    this.selectedSkill=selectedSkill;
    this.hoveredSkill=null;
    this.elements = [];
    this.logElements = [];
    this.entries = 0; // koniec aktualnie wyświetlanej strony (exclusive)
    this.logStart=0;
    this.logCount=0;
    this.logHistory=[];
    this.logY = 4;
    this.scroll = 0;
    this.previousCameras = [...scene.cameras.cameras];
    const existing = [...scene.children.list];
    // Lewy panel pozostaje dostępny (statystyki i torby).
    this.lockedInputs = existing.filter(o => o.input?.enabled && !scene.elementyPaneluPostaci?.includes(o));
    this.lockedInputs.forEach(o => { o.input.enabled = false; });
    const map = scene.cameras.main;
    this.w = map.width;
    this.h = map.height;
    this.fighters=new Map();
    this.auraTextures=new AuraTextureCache(scene);
    const fight=scene.combat;
    this.grouped=Boolean(fight&&fight.teams.player.length+fight.teams.monster.length>2);
    this.largeBattle=Boolean(fight&&Math.max(fight.teams.player.length,fight.teams.monster.length)>=5);
    const skillDefs=skillsFor(scene.postacGracza?.profession).filter(x=>x.group==='active');
    this.layout=combatLayout(this.w,this.h,{grouped:this.grouped,largeBattle:this.largeBattle,skillCount:skillDefs.length,groupAuto:Boolean(fight?.canGroupAuto)});
    const {compact,logW,logX,logTop,logH,controlW,controlX,ax,aw,arena}=this.layout;
    Object.assign(this,{compact,logW,logX,controlW,controlX,ax,aw,arena,cx:ax+aw/2,rightWidth:0});
    this.logTrackTop=compact?logTop+38:49;
    this.logTrackH=compact?logH-48:this.h-98;
    scene.chatPanel?.setCombat(true);
    this.camera = scene.cameras.add(map.x, map.y, this.w, this.h);
    this.camera.setScroll(0, 0).setZoom(1);
    this.camera.ignore(existing);

    this.rect(this.w/2, this.h/2, this.w, this.h, 0x251d16);
    const lx=this.logX+this.logW/2;
    this.rect(lx,logTop+logH/2,this.logW-(compact?0:6),logH,0x191714,0x9b805b,2,7);
    this.rect(lx,logTop+(compact?15:20),this.logW-16,compact?28:36,0x4c3928);
    const logTitle=this.text(lx,logTop+(compact?15:20),'PRZEBIEG WALKI',compact?13:17,'#f2d5a1',true).setOrigin(.5);
    this.logCaption=compact?logTitle:this.text(lx,this.h-17,'Kółko myszy: historia',11,'#b8a78e').setOrigin(.5);
    const railX=this.logX+this.logW-9;
    this.rect(railX,this.logTrackTop+this.logTrackH/2,4,this.logTrackH,0x443b32);
    this.thumb=this.rect(railX,this.logTrackTop,4,34,0xb69b77).setOrigin(.5,0);
    this.heading=this.text(this.cx,compact?18:24,fight?.pvp?'WALKA PvP':'WALKA',compact?17:23,'#f4d8a1',true).setOrigin(.5);
    const arenaH=arena.height,arenaY=arena.y+arenaH/2;
    this.rect(this.cx,arenaY,this.aw,arenaH,0x2d2925,0x967858,2);
    // Opcjonalne tło przypisane do mapy; bez tekstury zostaje neutralna arena.
    const props = scene.currentMap?.properties;
    const backgroundKey = (Array.isArray(props) ? props.find(p => p.name === 'combatBackground')?.value : undefined)
      || scene.combatBackgrounds?.[scene.currentMapKey];
    if (backgroundKey && scene.textures.exists(backgroundKey)) {
      const field=this.add(scene.add.image(this.cx,arenaY,backgroundKey));
      const crop=combatBackgroundCrop(field.width,field.height,this.aw-4,arenaH-4);
      field.setScale(crop.scale).setCrop(crop.x,crop.y,crop.width,crop.height);
      // Subtelne przyciemnienie pozostawia trawę i drzewa czytelne,
      // a jasne nicki i paski HP nie zlewają się z tłem.
      this.rect(this.cx,arenaY,this.aw-4,arenaH-4,0x101810).setAlpha(.07);
    } else {
      if(this.grouped){
        // Jednolite, spokojne tło grupy – nie wchodzimy w kolizję ze sprite'ami.
        this.rect(this.cx,arenaY,this.aw-4,2,0x64513c);
      }else{
        this.rect(this.cx,arena.y+arenaH*.76,this.aw-4,arenaH*.46,0x38332b);
        this.rect(this.cx,arena.y+arenaH*.53,this.aw-4,2,0x64513c);
      }
    }
    if(fight){
      const classic=Boolean(import.meta.env?.DEV&&typeof location!=='undefined'&&new URLSearchParams(location.search).get('arenaClassic')==='1');
      for(const slot of arenaLayout(fight,this.arena,{compact,classic})){
        const actor=fight.actor(slot.id);
        const fighter=this.createFighter(slot,actor);
        this.fighters.set(slot.id,fighter);
      }
    }
    this.hoveredFighter=null;
    this.fighterTooltip=this.text(0,0,'',12,'#f3f5f7',true)
      .setOrigin(.5,0).setBackgroundColor('#161c22').setPadding(7,4)
      .setWordWrapWidth(Math.max(100,Math.min(240,this.aw-22)),true)
      .setDepth(20000).setVisible(false);
    // Stała, niska sekcja sterowania: akcje po lewej, zasób i kafelki po prawej.
    const {controlTop,controlH,status,resource,skillHeading,buttons,tiles}=this.layout;
    this.rect(controlX,controlTop+controlH/2,controlW,controlH,0x30271e,0x967858,2,7);
    this.statusBG=this.rect(status.x,status.y,status.w,status.h,0x405636,0x9b805b,1,4);
    this.status=this.text(status.x,status.y,'',14,'#fff0cc',true).setOrigin(.5).setStroke('#161616',2);
    this.resourceBar=this.createResourceBar(resource.x,resource.y,resource.w,resource.h,scene.postacGracza?.profession);
    this.skillTitle=this.text(skillHeading.x,skillHeading.y,'UMIEJĘTNOŚCI',11,'#f4d8a1',true).setOrigin(.5);
    this.skillTitleDefault='UMIEJĘTNOŚCI';
    this.skillButtons=skillDefs.map((def,i)=>{
      const {x,y,w,h}=tiles[i];
      const bg=this.rect(x,y,w,h,0x211c17,0x7d6953,2,5);
      bg.setInteractive({useHandCursor:true});
      const title=this.text(x,y-7,def.short,12,'#fff6dd',true).setOrigin(.5);
      if(title.width>w-6)title.setScale((w-6)/title.width);
      const cost=this.text(x,y+8,'—',10,'#f4e3bf').setOrigin(.5);
      const item={def,bg,title,cost};
      bg.on('pointerdown',(p,lx,ly,event)=>{
        event.stopPropagation();
        if(p.leftButtonDown())this.chooseSkill(def.id);
      });
      bg.on('pointerover',()=>{this.hoveredSkill=item;this.refreshSkillTooltip(scene.combat);});
      bg.on('pointerout',()=>{
        if(this.hoveredSkill===item){this.hoveredSkill=null;this.refreshSkillTooltip(scene.combat);}
      });
      return item;
    });
    this.skillTooltip=this.text(0,0,'',12,'#fff3d9',true).setOrigin(.5,1)
      .setBackgroundColor('#192028').setPadding(8,5)
      .setWordWrapWidth(Math.max(100,Math.min(250,this.aw-24)),true).setDepth(20001).setVisible(false);
    this.attack=this.button(buttons.attack,'ATAKUJ',()=>this.pressAttack(),'attack');
    this.auto=this.button(buttons.auto,'SZYBKA WALKA',()=>scene.przelaczAutomatWalki(),'auto');
    if(buttons.groupAuto){
      this.groupAuto=this.button(buttons.groupAuto,'AUTO DRUŻYNY',()=>scene.onlineScene?.groupAuto(),'auto');
      this.labelButton(this.groupAuto,'AUTO DRUŻYNY');
    }

    this.logCamera=scene.cameras.add(map.x+this.logX+10,map.y+(compact?logTop+36:48),this.logW-27,compact?logH-44:this.h-82);
    this.logCamera.setScroll(0,0).setZoom(1);
    this.logCamera.ignore([...scene.children.list]);
    this.wheelHandler = (pointer, objects, dx, dy) => {
      const c = this.logCamera;
      if(pointer.x >= c.x && pointer.x <= c.x+c.width && pointer.y >= c.y && pointer.y <= c.y+c.height) {
        this.scrollHistory(dy);
      }
    };
    scene.input.on('wheel', this.wheelHandler);
  }

  chooseSkill(id){
    const scene=this.scene;
    if(!scene.combat||scene.combatSelection)return;
    const next=toggleCombatSkill(scene.combat,this.selectedSkill,id);
    if(next===this.selectedSkill)return;
    this.selectedSkill=next;
    this.renderFight(scene.combat,scene.combatReward??0);
  }
  pressAttack(){
    const scene=this.scene,fight=scene.combat;
    if(fight?.result){scene.zakonczWalke();return;}
    const choice=combatAttackChoice(fight,this.selectedSkill);
    if(choice.enabled&&!scene.combatSelection)scene.atakGracza(choice.skillId);
  }
  setSkillHeading(value){
    this.skillTitle.setScale(1).setText(value);
    if(this.skillTitle.width>this.layout.skillW-4)this.skillTitle.setScale((this.layout.skillW-4)/this.skillTitle.width);
  }
  refreshSkillTooltip(fight){
    const b=this.hoveredSkill,tip=this.skillTooltip;
    if(!tip)return;
    if(!b||!fight||this.recovering){tip.setVisible(false);return;}
    const state=skillAvailability(fight,b.def.id);
    const hint=!fight.result&&!fight.auto&&!this.scene.combatSelection&&this.selectedSkill===b.def.id?'\nKliknij, aby odznaczyć.':'';
    const value=b.def.name+(state.reason?'\n'+state.reason:'')+hint;
    if(tip.text!==value)tip.setText(value);
    const x=Math.max(this.ax+tip.width/2+5,Math.min(this.ax+this.aw-tip.width/2-5,b.bg.x));
    // W układzie pionowym historia ma oddzielną kamerę nad sterowaniem.
    // Podpowiedź nie może wejść pod nią, więc zostaje przy kafelku.
    const y=this.compact?Math.max(this.layout.controlTop+tip.height+1,b.bg.y-b.bg.height/2-4):this.layout.controlTop-5;
    tip.setPosition(x,y).setVisible(true);
  }
  refreshSkillButtons(fight,done){
    const selection=this.scene.combatSelection;
    this.skillTitleDefault=fight.actor('player').level<SKILL_MIN_LEVEL?'UMIEJĘTNOŚCI OD 15 LVL':'UMIEJĘTNOŚCI';
    const selected=fight.getSkill('player',selection?.skillId??this.selectedSkill);
    this.setSkillHeading(!done&&selected?selected.name:this.skillTitleDefault);
    for(const b of this.skillButtons){
      const {skill,learned,selectable}=skillAvailability(fight,b.def.id);
      const enabled=selectable&&!selection;
      const chosen=!done&&(selection?.skillId??this.selectedSkill)===b.def.id;
      // Własne, stałe barwy semantyczne – motyw nie wycisza złotego wyboru.
      b.bg.setFillStyle(enabled?(chosen?0x526540:0x374b40):learned?0x30383a:0x252a2c);
      b.bg.setStrokeStyle(chosen?2:1,chosen?0xe8c46b:enabled?0x90b986:0x666d6b);
      b.title.setAlpha(enabled?1:learned?.66:.43);
      b.cost.setAlpha(enabled?1:learned?.65:.43);
      b.cost.setText(skill?(skill.kind==='recover'?(fight.usedRecovery.player?'Użyto':'1×'):skill.cost+(skill.resource==='mana'?' M':' E')):'—');
      // Również nieaktywne kafelki udostępniają tooltip, a zaznaczony
      // można odznaczyć bez wydawania tury.
      b.bg.input.enabled=!done;
      b.bg.input.cursor=!selection&&(enabled||(chosen&&!fight.auto))?'pointer':'default';
    }
    this.refreshSkillTooltip(fight);
  }
  add(obj) {
    this.elements.push(obj);
    this.scene.przeniesDoKamery(obj, this.camera);
    return obj;
  }
  rect(x,y,w,h,color,stroke,weight=1,radius=0) {
    const o=this.add(radius?roundedBox(this.scene,x,y,w,h,color,1,radius):this.scene.add.rectangle(x,y,w,h,color));
    if(stroke != null) o.setStrokeStyle(weight,stroke);
    return Theme.track(o);
  }
  text(x,y,value,size,color,bold=false) {
    return Theme.track(this.add(this.scene.add.text(x,y,value,{
      fontFamily:'Georgia, serif',fontSize:size+'px',color,fontStyle:bold?'bold':'normal'
    })));
  }
  fitSprite(image, maxW, maxH) {
    const scale = Math.min(maxW/image.width,maxH/image.height);
    image.setScale(scale);
  }
  // Każdy sprite ma własną strefę kliknięcia, imię i HP. Cała jednostka
  // (w tym obwódka i strefa kliku) porusza się wspólnie podczas podejścia.
  createFighter(slot,actor) {
    const isEnemy=slot.team==='monster';
    const texture=actor.texture&&this.scene.textures.exists(actor.texture)?actor.texture:(isEnemy?'wilk':'hero');
    // Testowe i rzeczywiste postacie zachowują stronę oraz kierunek drużyny.
    const frame=texture==='hero'?(isEnemy?4:8):actor.frame;
    const visualW=Math.min(texture==='hero'?32:64,slot.visualW);
    const visualH=slot.visualH;
    const image=this.add(this.scene.add.image(slot.spriteX,slot.feetY,texture,frame).setOrigin(.5,1));
    this.fitSprite(image,visualW,visualH);
    if(actor.tint!=null)image.setTint(actor.tint);
    if(texture!=='hero'&&actor.facing){
      image.setFlipX(actor.facing!==(isEnemy?'left':'right'));
    }
    const aura=createFighterAura(this.scene,image,o=>this.add(o),this.auraTextures);
    const nickname=String(actor.nickname??actor.name??(isEnemy?'Przeciwnik':'Sojusznik'));
    const fullName=nickname+' · '+actor.level+' lvl';
    const nameColor=isEnemy?'#dde1e6':'#b2dea3';
    const levelSuffix=slot.wideFormation?' · '+actor.level:'';
    const name=this.text(slot.x,slot.nameY,slot.grouped?nickname+levelSuffix:fullName,slot.nameSize,nameColor,true)
      .setOrigin(.5).setStroke('#17202a',2);
    const nameW=slot.grouped?slot.cellW-8:slot.hitW-4;
    if(name.width>nameW){
      if(slot.grouped){
        // Nie zmniejszamy długich nicków do mikroskopijnego tekstu.
        const letters=Array.from(nickname);
        while(letters.length&&name.width>nameW){letters.pop();name.setText(letters.join('')+'…'+levelSuffix);}
      }else name.setScale(nameW/name.width);
    }
    const rank=isEnemy?monsterRank(actor.rank??actor.type):monsterRank('normal');
    const rankLabel=rank.name?this.text(slot.x,slot.rankY??slot.nameY+13,rank.name,slot.grouped?10:12,rank.color,true).setOrigin(.5).setStroke('#17202a',2):null;
    const level=slot.grouped&&!slot.wideFormation?this.text(slot.x,slot.levelY,actor.level+' lvl',slot.levelSize,nameColor)
      .setOrigin(.5).setStroke('#17202a',2):null;
    // HP pionowe jest ZA plecami: po lewej u sojusznika, po prawej
    // u wroga, z odstępem 3 px od rzeczywistej krawędzi sprite'a.
    // Wysokość dopasowana do rzeczywistej sylwetki, bez zmiany pola kliku.
    const actualW=Math.min(visualW,image.displayWidth??visualW);
    const actualH=Math.min(visualH,image.displayHeight??visualH);
    const hpX=slot.hpMode==='vertical'?slot.spriteX+slot.hpSide*(actualW/2+slot.hpW/2+3):slot.hpX;
    const hp=this.hp(slot.hpMode==='vertical'?{...slot,hpX,hpLabelX:hpX,
      hpY:slot.feetY-actualH/2,hpH:Math.max(7,actualH-2)}:slot);
    hp.public=isEnemy;
    const hit=this.add(this.scene.add.rectangle(slot.x,(slot.hitTop+slot.hitBottom)/2,
      slot.hitW,slot.hitBottom-slot.hitTop,0xffffff,0));
    // Obie strony (także polegli) mają podgląd HP, niezależnie od tego,
    // czy w danym momencie można ich wybrać jako cel.
    hit.setInteractive({useHandCursor:true});
    const parts=[...aura.objects,image,name,level,rankLabel,hp.bg,hp.fill,hp.label,hit].filter(Boolean)
      .map(obj=>({obj,dx:obj.x-slot.x,dy:obj.y-slot.y}));
    const fighter={id:slot.id,slot,aura,image,name,level,rankLabel,hp,hit,parts,isEnemy,fullName,nameColor,
      originalVisual:{texture,frame,tint:actor.tint??null,width:actualW,height:actualH},
      advanced:slot.advanced,alive:slot.alive,selectable:slot.alive&&isEnemy,
      motion:{x:slot.advanced?slot.destX:slot.x,y:slot.advanced?slot.destY:slot.y}};
    this.positionFighter(fighter);
    hit.on('pointerdown',(pointer,lx,ly,event)=>{
      event.stopPropagation();
      if(pointer.leftButtonDown()&&fighter.selectable&&fighter.alive&&!this.scene.combat?.result){
        if(this.scene.combatSelection)this.scene.wybierzCelUmiejetnosci(fighter.id);
        else if(fighter.isEnemy)this.selectEnemy(fighter);
      }
    });
    hit.on('pointerover',()=>{
      this.hoveredFighter=fighter;
      this.refreshFighterTooltip();
    });
    hit.on('pointerout',()=>{
      if(this.hoveredFighter===fighter){this.hoveredFighter=null;this.refreshFighterTooltip();}
    });
    this.setFighterAlive(fighter,slot.alive);
    return fighter;
  }
  refreshFighterTooltip(){
    const tooltip=this.fighterTooltip,fighter=this.hoveredFighter;
    if(!tooltip)return;
    const fight=this.scene.combat,actor=fighter&&fight?.actor(fighter.id);
    if(!actor||this.recovering){tooltip.setVisible(false);return;}
    const alive=fight.isAlive(fighter.id),hint=alive?fighter.targetState?.hint:'Pokonany';
    const enemy=fight.teams.monster.includes(fighter.id);
    const res=actor.resources??{};
    const hp=fight.hpView?.(fighter.id)??res.hp;
    const lines=[fighter.fullName,healthBarState(hp,enemy?'public':'full').detail];
    if(!enemy){
      for(const key of ['mana','energy']){
        if(res[key]?.max>0)lines.push((key==='mana'?'Mana: ':'Energia: ')+res[key].current+'/'+res[key].max);
      }
      if(fighter.id==='player')lines.push(...combatStatsLines(combatStatsView(fight,fighter.id)));
    }
    if(enemy){const rank=monsterRank(actor.rank??actor.type);if(rank.name)lines.push(rank.name);}
    if(hint)lines.push(hint);
    const value=lines.join('\n');
    if(tooltip.text!==value)tooltip.setText(value);
    const area=this.arena,padding=5;
    // Duży podgląd lokujemy obok uczestnika, w wolnej przestrzeni
    // flank, zamiast zakrywać sąsiednie postacie w pionowej formacji.
    tooltip.setScale?.(1);
    const scale=Math.min(1,(area.width-2*padding)/Math.max(1,tooltip.width),
      (area.height-2*padding)/Math.max(1,tooltip.height));
    tooltip.setScale?.(scale);
    const tw=tooltip.width*scale,th=tooltip.height*scale;
    const center=fighter.motion.x,half=fighter.slot.hitW/2;
    const left=center-half-padding-area.x-padding;
    const right=area.x+area.width-padding-(center+half+padding);
    let preferredX=center,preferredY=fighter.motion.y-th/2;
    if(Math.max(left,right)>=tw){
      preferredX=left>right?center-half-padding-tw/2:center+half+padding+tw/2;
    }else{
      const top=fighter.motion.y+fighter.slot.hitTop-fighter.slot.y;
      const bottom=fighter.motion.y+fighter.slot.hitBottom-fighter.slot.y;
      preferredY=top-th-padding>=area.y+padding?top-th-padding:bottom+padding;
    }
    const x=Math.max(area.x+tw/2+padding,Math.min(area.x+area.width-tw/2-padding,preferredX));
    const y=Math.max(area.y+padding,Math.min(area.y+area.height-th-padding,preferredY));
    tooltip.setPosition(x,y).setVisible(true);
  }
  positionFighter(fighter){
    for(const {obj,dx,dy} of fighter.parts)obj.setPosition(fighter.motion.x+dx,fighter.motion.y+dy);
    if(this.hoveredFighter===fighter)this.refreshFighterTooltip();
  }
  advanceFighter(fighter,instant=false){
    if(instant){
      if(fighter.advanced&&fighter.motion.x===fighter.slot.destX&&fighter.motion.y===fighter.slot.destY)return;
      fighter.advanced=true;
      this.scene.tweens.killTweensOf(fighter.motion);
      fighter.motion.x=fighter.slot.destX;fighter.motion.y=fighter.slot.destY;
      this.positionFighter(fighter);
      return;
    }
    if(fighter.advanced)return;
    fighter.advanced=true;
    this.scene.tweens.killTweensOf(fighter.motion);
    this.scene.tweens.add({
      targets:fighter.motion,x:fighter.slot.destX,y:fighter.slot.destY,
      duration:220,ease:'Sine.easeInOut',
      onUpdate:()=>this.positionFighter(fighter),onComplete:()=>this.positionFighter(fighter)
    });
  }
  setFighterAlive(fighter,alive){
    fighter.alive=alive;
    if(fighter.visualAlive!==alive){
      const image=fighter.image,original=fighter.originalVisual;
      if(!alive){
        const gray=this.auraTextures?.get(image,'defeated');
        if(gray&&original&&image.setTexture){
          image.setTexture(gray.key);
          image.setDisplaySize(original.width,original.height);
          image.setOrigin(.5,1);image.clearTint?.();
          fighter.grayTexture=true;
        }else{
          // Awaryjnie przygaszamy tint, ale pozostawiamy prawie pełną alfę.
          image.setTint?.(0x969696);
          fighter.grayTexture=false;
        }
      }else if(fighter.visualAlive===false){
        if(fighter.grayTexture&&original){
          image.setTexture(original.texture,original.frame);
          image.setDisplaySize(original.width,original.height);
          image.setOrigin(.5,1);
        }
        if(original?.tint!=null)image.setTint?.(original.tint);
        else image.clearTint?.();
        fighter.grayTexture=false;
      }
      fighter.visualAlive=alive;
      image.setAlpha(alive||fighter.grayTexture?1:.9);
      for(const obj of [fighter.name,fighter.level,fighter.rankLabel,fighter.hp.bg,fighter.hp.fill,fighter.hp.label].filter(Boolean))
        obj.setAlpha(alive?1:.92);
      fighter.level?.setColor?.(alive?fighter.nameColor:'#c4c6c8');
      fighter.hp.label.setColor?.(alive?'#fff5e0':'#d7d9da');
    }
    if(!alive){fighter.selectable=false;fighter.aura?.set(null);}
  }
  selectEnemy(fighter) {
    const fight=this.scene.combat;
    if(fight?.group){this.scene.onlineScene?.chooseTarget(fighter.id);return;}
    if(!fight?.selectTarget('player',fighter.id))return;
    this.renderFight(fight,this.scene.combatReward??0);
  }
  hp(slot) {
    const {hpX:x,hpY:y,hpW:width,hpH:height,hpMode:mode}=slot;
    const vertical=mode==='vertical';
    const bg=this.rect(x,y,width,height,0x4b261f,0xb9956c);
    // Pionowy pasek ubywa od góry: punkt zakotwiczenia to jego dno.
    const fill=this.rect(x-width/2+2,y+(vertical?height/2-2:-height/2+2),
      width-4,height-4,0xa43d35).setOrigin(0,vertical?1:0);
    const size=vertical?9:mode==='compact'?10:slot.grouped?11:this.compact?10:13;
    const label=this.text(slot.hpLabelX,slot.hpLabelY,'',size,'#fff5e0',true).setOrigin(.5)
      .setStroke('#17202a',1);
    return {bg,fill,label,mode,labelWidth:slot.hpLabelW,vertical};
  }
  updateHP(bar,hp) {
    const {fraction,text}=healthBarState(hp,bar.public?'public':bar.mode);
    bar.fill.setScale(bar.vertical?1:fraction,bar.vertical?fraction:1);
    if(bar.label.text!==text){
      bar.label.setScale(1).setText(text);
      if(bar.label.width>bar.labelWidth)bar.label.setScale(bar.labelWidth/bar.label.width);
    }
  }
  createResourceBar(x,y,width,height,profession) {
    const key=resourceFor(profession),colors=RESOURCE_COLORS[key];
    const bg=this.rect(x,y,width,height,colors.background,colors.border);
    const fill=this.rect(x-width/2+2,y-height/2+2,width-4,height-4,colors.fill).setOrigin(0);
    const label=this.text(x,y,'',this.compact?11:13,'#ffffff',true)
      .setOrigin(.5).setStroke('#17202a',3);
    return {bg,fill,label,key,fraction:null};
  }
  updateResourceBar(profession,resources) {
    const bar=this.resourceBar,state=resourceBarState(profession,resources);
    // W razie wymiany postaci/odtworzenia migawki pasek zachowuje poprawny zasób.
    if(bar.key!==state.key){
      const colors=RESOURCE_COLORS[state.key];
      bar.bg.setFillStyle(colors.background).setStrokeStyle(1,colors.border);
      bar.fill.setFillStyle(colors.fill);
      bar.key=state.key;
    }
    if(bar.label.text!==state.text){
      bar.label.setScale(1).setText(state.text);
      if(bar.label.width>bar.bg.width-8)bar.label.setScale((bar.bg.width-8)/bar.label.width);
    }
    // Aktualizacje renderFight nie restartują animacji przy tym samym stanie.
    if(bar.fraction===state.fraction)return;
    const first=bar.fraction===null;
    bar.fraction=state.fraction;
    this.scene.tweens.killTweensOf(bar.fill);
    if(first)bar.fill.setScale(state.fraction,1);
    else this.scene.tweens.add({targets:bar.fill,scaleX:state.fraction,duration:160,ease:'Sine.easeOut'});
  }
  button({x,y,w,h},label,action,kind) {
    const bg=this.rect(x,y,w,h,0x477249,0x9bbd82,2,5);
    const text=this.text(x,y,label,13,'#fff6dd',true).setOrigin(.5).setAlign('center');
    bg.setInteractive({useHandCursor:true});
    bg.on('pointerdown',(pointer,lx,ly,event)=>{
      event.stopPropagation();
      if(pointer.leftButtonDown()&&bg.input?.enabled)action();
    });
    return {bg,text,kind};
  }
  labelButton(button,value){
    button.text.setScale(1).setText(value);
    const width=button.bg.width-8;
    const scale=Math.min(1,width/Math.max(1,button.text.width),(button.bg.height-4)/Math.max(1,button.text.height));
    if(scale<1)button.text.setScale(scale);
  }
  enableButton(button,enabled,visible=true,active=false) {
    button.bg.setVisible(visible);
    button.text.setVisible(visible);
    button.bg.input.enabled=enabled&&visible;
    const auto=button.kind==='auto';
    button.bg.setFillStyle(!enabled?0x343b3c:auto?(active?0x85612a:0x365568):0x416d40);
    button.bg.setStrokeStyle(2,!enabled?0x69716b:auto?(active?0xf0cd75:0x86b9d1):0xa2ca88);
    button.text.setAlpha(enabled?1:.55);
  }
  maxScroll() {
    return Math.max(0,this.logY+4-this.logCamera.height);
  }
  setScroll(value) {
    this.scroll = Math.round(Math.max(0,Math.min(this.maxScroll(),value)));
    this.logCamera.setScroll(0,this.scroll);
    const track = this.logTrackH;
    const thumbH = Math.max(25,track*Math.min(1,this.logCamera.height/Math.max(this.logCamera.height,this.logY+4)));
    this.thumb.setDisplaySize(4,thumbH);
    this.thumb.y = this.logTrackTop + (this.maxScroll()?this.scroll/this.maxScroll()*(track-thumbH):0);
  }
  updateLogCaption(){
    const range=this.logCount?(this.logStart+1)+'–'+this.entries+'/'+this.logCount:'0';
    const caption=this.compact?'PRZEBIEG WALKI · '+range:range+' · Kółko myszy';
    if(this.logCaption.text!==caption){
      this.logCaption.setScale(1).setText(caption);
      if(this.logCaption.width>this.logW-20)this.logCaption.setScale((this.logW-20)/this.logCaption.width);
    }
  }
  replaceLogPage(start,end,atBottom){
    // Nie rezygnujemy z żadnego wpisu silnika. Usuwamy tylko niewidoczne
    // obiekty renderujące tekst, dzięki czemu długa walka nie tworzy
    // tysięcy tekstur Phaser naraz.
    this.logElements.forEach(o=>o.destroy());
    this.logElements=[];
    this.logY=4;
    this.logStart=start;this.entries=start;
    while(this.entries<end)this.appendLog(this.logHistory[this.entries++]);
    this.setScroll(atBottom?this.maxScroll():0);
    this.updateLogCaption();
  }
  syncLog(fight){
    const wasFollowing=this.entries===this.logCount&&this.scroll>=this.maxScroll()-5;
    this.logHistory=fight.log;
    this.logCount=fight.log.length;
    if(wasFollowing||this.entries===0){
      if(this.logCount-this.logStart>LOG_PAGE_SIZE){
        // Automat pokaże ostatnią stronę, ręczna walka zostawia trochę
        // miejsca na nowe wpisy, żeby nie przebudowywać strony co ruch.
        const count=fight.auto?LOG_PAGE_SIZE:LOG_PAGE_SIZE-LOG_PAGE_OVERLAP;
        this.replaceLogPage(Math.max(0,this.logCount-count),this.logCount,true);
      }else{
        while(this.entries<this.logCount)this.appendLog(this.logHistory[this.entries++]);
        this.setScroll(this.maxScroll());
      }
    }
    this.updateLogCaption();
  }
  scrollHistory(dy){
    if(this.recovering||!dy)return;
    if(dy<0&&this.scroll<=0&&this.logStart>0){
      const start=Math.max(0,this.logStart-(LOG_PAGE_SIZE-LOG_PAGE_OVERLAP));
      this.replaceLogPage(start,Math.min(this.logCount,start+LOG_PAGE_SIZE),true);
    }else if(dy>0&&this.scroll>=this.maxScroll()-1&&this.entries<this.logCount){
      const start=Math.max(0,this.entries-LOG_PAGE_OVERLAP);
      this.replaceLogPage(start,Math.min(this.logCount,start+LOG_PAGE_SIZE),false);
    }else this.setScroll(this.scroll+dy*.7);
  }
  addLogObject(obj) {
    this.logElements.push(obj);
    this.scene.przeniesDoKamery(obj,this.logCamera);
    return Theme.track(obj);
  }
  appendLog(entry) {
    const width = this.logCamera.width;
    const start = this.logY;
    let y = start+7;
    // Ciemniejsza, subtelna zieleń/stal: kolorowe cyfry muszą mieć kontrast.
    const bg = this.addLogObject(this.scene.add.rectangle(0,start,width,1,
      entry.type==='system'?0x352c25:entry.side==='player'?0x3c5637:0x2a3039).setOrigin(0));
    const maxX=width-8;
    const style=(color,bold)=>({
      fontFamily:'Arial, sans-serif',fontSize:this.compact?'12px':'14px',
      color,fontStyle:bold?'bold':'normal'
    });
    for(const {parts,bold} of combatLogLines(entry)){
      if(parts.length===1){
        const {text,color}=parts[0];
        const obj=this.addLogObject(this.scene.add.text(8,y,text,{
          ...style(color,bold),wordWrap:{width:width-16,useAdvancedWrap:true}
        }));
        y+=obj.height+3;
        continue;
      }
      // Phaser Text ma jeden kolor. Składamy wiersz z osobnych fragmentów,
      // zawijając przy słowach i nigdy nie rozcinając liczby.
      let x=8,rowHeight=0;
      for(const {text,color} of parts){
        for(const word of text.match(/\S+|\s+/g)??[]){
          const space=/^\s+$/.test(word);
          if(space&&x===8)continue;
          const obj=this.scene.add.text(x,y,word,style(color,bold));
          if(x>8&&x+obj.width>maxX){
            x=8;y+=rowHeight+3;rowHeight=0;
            if(space){obj.destroy();continue;}
            obj.setPosition(x,y);
          }
          this.addLogObject(obj);
          x+=obj.width;
          rowHeight=Math.max(rowHeight,obj.height);
        }
      }
      y+=rowHeight+3;
    }
    bg.setSize(width,y-start+4).setDisplaySize(width,y-start+4);
    this.logY = y+9;
  }
  renderFight(fight,reward) {
    const player=fight.actor('player');
    const target=fight.getTarget('player');
    const selection=this.scene.combatSelection;
    const won=fight.result==='win',lost=fight.result==='loss',done=won||lost;
    for(const [id,fighter] of this.fighters){
      const actor=fight.actor(id);
      this.updateHP(fighter.hp,fight.hpView?.(id)??actor.resources.hp);
      if(fight.approaches[id]>0)this.advanceFighter(fighter,fight.auto);
      this.setFighterAlive(fighter,fight.isAlive(id));
      const state=combatTargetState(fight,id,{selectedSkill:this.selectedSkill,selection});
      fighter.targetState=state;
      fighter.aura.set(state.aura,state.chosen);
      // Niezasięgnięty cel może być wskazany do podejścia, ale nadal
      // nie ma aury. Złoty nick odróżnia go od reszty bez fałszywego blasku.
      fighter.name.setColor(!fighter.alive?'#c4c6c8':state.chosen&&!state.aura?'#ffd77e':fighter.nameColor);
      fighter.selectable=state.clickable;
      if(fighter.hit.input)fighter.hit.input.cursor=fighter.selectable?'pointer':'default';
    }
    this.refreshFighterTooltip();
    this.updateResourceBar(player.profession,player.resources);
    this.syncLog(fight);
    const status=fight.fallen?'Poległeś — powrót do osady':won?(fight.pvp?'Zwycięstwo w PvP!':fight.testGroup?'Zwycięstwo testowe!':'Zwycięstwo! +'+reward+' EXP'):
      lost?(fight.testGroup?'Porażka testowa':'Porażka — powrót do bazy'):
      fight.auto?(fight.pvp?'Autowalka po nieaktywności…':'Walka automatyczna…'):
      fight.turn==='player'?(fight.isStunned('player')?'Ogłuszenie – tracisz ruch':'Twój ruch'):
      this.grouped?'Ruch: '+(fight.actor(fight.turn)?.nickname??fight.actor(fight.turn)?.name??'przeciwnika'):'Ruch przeciwnika';
    this.baseStatus=status;
    this.statusBG.setFillStyle(done?0x5d452b:fight.turn==='player'?0x567c3f:0x434b55);
    const pending=this.scene.onlineScene?.hasPendingAttack(fight);
    this.labelButton(this.attack,pending&&!done?'RUCH WYSŁANY':done?'ZAKOŃCZ\nWALKĘ':!this.selectedSkill&&target&&!fight.canReach('player',target)?'PODEJDŹ':'ATAKUJ');
    this.enableButton(this.attack,done?!this.scene.lootPanel?.blocking:(!pending&&!selection&&combatAttackChoice(fight,this.selectedSkill).enabled));
    this.refreshSkillButtons(fight,done);
    this.labelButton(this.auto,fight.pvp?'WRÓĆ DO\nRĘCZNEJ':(this.auto.bg.width<115?'SZYBKA\nWALKA: ':'SZYBKA WALKA\n')+(fight.auto?'WŁ.':'WYŁ.'));
    this.enableButton(this.auto,!done&&!selection&&fight.isAlive('player')&&(!fight.pvp||fight.auto),!done&&(!fight.pvp||fight.auto),fight.auto);
    if(this.groupAuto)this.enableButton(this.groupAuto,!done,!done);
    this.updateTurnClock(fight);
  }
  showPendingAttack(fight){
    this.labelButton(this.attack,'RUCH WYSŁANY');
    this.enableButton(this.attack,false);
    this.updateTurnClock(fight);
  }
  updateTurnClock(fight){
    if(!this.status)return;
    const selection=this.scene.combatSelection,now=this.scene.onlineScene?.combatNow()??this.scene.time.now;
    let label=this.baseStatus??'';
    const down=Math.ceil((this.scene.onlineScene?.recovery?.unconsciousMs??0)/1000);
    if(down>0&&(fight.fallen||fight.result==='loss'))label='Poległeś · wstajesz za '+down+' s';
    if(!fight.result&&fight.turn==='player'&&!fight.auto&&!fight.isStunned('player')){
      if(this.scene.onlineScene?.hasPendingAttack(fight)){
        label=this.scene.onlineScene.pendingAttack.accepted?'Ruch przyjęty…':'Wysyłanie ruchu…';
      }else if(selection){
        label='Wybierz cele: '+selection.selected.length+'/'+selection.plan.required+' · '+secondsLeft(selection.deadline,now)+' s';
      }else if(this.scene.combatWindow){
        const remaining=Math.min((fight.turnTimeMs??8000)/1000,secondsLeft(this.scene.combatWindow.deadline,now));
        label=fight.pvp&&remaining===0?'Oczekiwanie na serwer…':'Twój ruch'+(fight.provoker('player')?' · Prowokacja':'')+' · '+remaining+' s';
      }
    }
    if(this.status.text!==label){
      this.status.setScale(1).setText(label);
      if(this.status.width>this.controlW-24)this.status.setScale((this.controlW-24)/this.status.width);
    }
    if(selection){
      const skill=fight.getSkill('player',selection.skillId);
      const title=skill?.name??'Wybór celów';
      if(this.skillTitle.text!==title)this.setSkillHeading(title);
    }
  }
  renderRecovery(seconds) {
    if(!this.recovering) {
      this.recovering=true;
      this.scene.tweens.killTweensOf(this.resourceBar.fill);
      this.enableButton(this.attack,false,false);
      this.enableButton(this.auto,false,false);
      if(this.groupAuto)this.enableButton(this.groupAuto,false,false);
      for(const b of this.skillButtons)b.bg.disableInteractive();
      this.elements.forEach(o=>o.setVisible(false));
      this.logCamera.setVisible(false);
      this.rect(this.w/2,this.h/2,this.w,this.h,0x251d16);
      this.rect((this.w-this.rightWidth)/2,this.h/2,Math.min(540,this.w-this.rightWidth-40),260,0x382a20,0xb9956c,2,9);
      this.text((this.w-this.rightWidth)/2,this.h/2-85,'REKONWALESCENCJA',this.compact?14:25,'#f4d8a1',true).setOrigin(.5);
      this.text((this.w-this.rightWidth)/2,this.h/2-40,'Odpoczywasz w bezpiecznej bazie.',this.compact?12:17,'#e7d2ac').setOrigin(.5).setWordWrapWidth?.(this.w-50,true);
      this.recoveryText=this.text((this.w-this.rightWidth)/2,this.h/2+20,'',40,'#f4d8a1',true).setOrigin(.5);
      this.text((this.w-this.rightWidth)/2,this.h/2+83,'Po odpoczynku odzyskasz pełne HP.',this.compact?12:16,'#e7d2ac').setOrigin(.5).setWordWrapWidth?.(this.w-50,true);
    }
    this.recoveryText.setText(String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'));
  }
  destroy() {
    for(const fighter of this.fighters.values())this.scene.tweens.killTweensOf(fighter.motion);
    this.scene.tweens.killTweensOf(this.resourceBar.fill);
    this.scene.input.off('wheel',this.wheelHandler);
    [...this.elements,...this.logElements].forEach(o=>o.destroy());
    this.auraTextures?.destroy();
    this.scene.cameras.remove(this.logCamera);
    this.scene.cameras.remove(this.camera);
    this.scene.chatPanel?.setCombat(false);
    this.scene.game?.events?.emit('ardea-layout-refresh');
    this.lockedInputs.forEach(o=>{if(o.scene&&o.input)o.input.enabled=true;});
  }
}
