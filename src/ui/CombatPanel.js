import { Theme } from './Theme.js';
import { combatLogLines } from './CombatLog.js';
import { skillsFor, SKILL_MIN_LEVEL, resourceFor } from '../skills/SkillSystem.js';
import { arenaLayout } from './ArenaLayout.js';
import { combatBackgroundCrop } from './CombatBackgrounds.js';
import { secondsLeft } from '../combat/TurnClock.js';
// Interfejs pojedynku: osobna kamera areny i przewijana historia.
export function resourceBarState(profession,resources){
  const key=resourceFor(profession);
  const max=Math.max(0,resources?.[key]?.max??0);
  const current=Math.min(max,Math.max(0,resources?.[key]?.current??0));
  const fraction=max>0?current/max:0;
  return {key,fraction,text:(key==='mana'?'Mana':'Energia')+': '+current+'/'+max+' · '+Math.round(fraction*100)+'%'};
}
// Pełne HP pozostaje dostępne również przy kompaktowym pasku.
export function healthBarState(hp,mode='full'){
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
  constructor(scene) {
    this.scene = scene;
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
    this.extra=Math.max(0,this.h-600);
    // Wąskie okno: arena, historia i przyciski jeden pod drugim,
    // a nie pomniejszony interfejs szerokiej walki.
    this.compact=this.w<700;
    this.fighters=new Map();
    const fight=scene.combat;
    this.grouped=Boolean(fight&&fight.teams.player.length+fight.teams.monster.length>2);
    this.largeBattle=Boolean(fight&&Math.max(fight.teams.player.length,fight.teams.monster.length)>=5);
    const compact=this.compact;
    this.rightWidth=0;
    this.logW=compact?this.w-12:this.largeBattle?230:286;
    this.logX=compact?6:0;
    const logTop=compact?(this.grouped?278:208):4;
    const logH=compact?(this.grouped?114:184)+this.extra:this.h-8;
    this.logTrackTop=compact?logTop+38:49;
    this.logTrackH=compact?logH-48:this.h-98;
    this.controlW=compact?this.w-12:this.w-this.logW-24;
    this.controlX=compact?this.w/2:this.logW+12+this.controlW/2;
    this.ax=compact?6:this.logW+12;
    this.aw=this.w-this.ax-(compact?6:12);
    this.cx=this.ax+this.aw/2;
    scene.chatPanel?.setCombat(true);
    this.camera = scene.cameras.add(map.x, map.y, this.w, this.h);
    this.camera.setScroll(0, 0).setZoom(1);
    this.camera.ignore(existing);

    this.rect(this.w/2, this.h/2, this.w, this.h, 0x251d16);
    const lx=this.logX+this.logW/2;
    this.rect(lx,logTop+logH/2,this.logW-(compact?0:6),logH,0x191714,0x9b805b,2);
    this.rect(lx,logTop+(compact?15:20),this.logW-16,compact?28:36,0x4c3928);
    const logTitle=this.text(lx,logTop+(compact?15:20),'PRZEBIEG WALKI',compact?13:17,'#f2d5a1',true).setOrigin(.5);
    this.logCaption=compact?logTitle:this.text(lx,this.h-17,'Kółko myszy: historia',11,'#b8a78e').setOrigin(.5);
    const railX=this.logX+this.logW-9;
    this.rect(railX,this.logTrackTop+this.logTrackH/2,4,this.logTrackH,0x443b32);
    this.thumb=this.rect(railX,this.logTrackTop,4,34,0xb69b77).setOrigin(.5,0);
    this.heading=this.text(this.cx,compact?18:24,'WALKA',compact?17:23,'#f4d8a1',true).setOrigin(.5);
    const arenaH=compact?(this.grouped?232:170):(this.largeBattle?342:302)+this.extra;
    const arenaY=compact?35+arenaH/2:38+arenaH/2;
    this.arena={x:this.ax,y:arenaY-arenaH/2,width:this.aw,height:arenaH};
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
        this.rect(this.cx,compact?151:265+this.extra*.75,this.aw-4,compact?76:145+this.extra/2,0x38332b);
        this.rect(this.cx,compact?113:193+this.extra/2,this.aw-4,2,0x64513c);
      }
    }
    if(fight){
      for(const slot of arenaLayout(fight,this.arena,{compact})){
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
    // Czat pozostaje w niezależnym lewym panelu.
    const statusY=(compact?413:this.largeBattle?397:363)+this.extra;
    const resourceY=(compact?439:this.largeBattle?423:395)+this.extra;
    const skillsY=(compact?459:this.largeBattle?442:418)+this.extra;
    const slotY=(compact?484:this.largeBattle?465:449)+this.extra;
    this.rect(this.controlX,(compact?496:this.largeBattle?488:470)+this.extra,this.controlW,compact?198:this.largeBattle?212:248,0x30271e,0x967858,2);
    this.statusBG=this.rect(this.controlX,statusY,this.controlW-14,compact||this.largeBattle?30:38,0x405636,0x9b805b);
    this.status=this.text(this.controlX,statusY,'',compact?12:16,'#fff0cc',true).setOrigin(.5).setStroke('#161616',2);
    this.resourceBar=this.createResourceBar(this.controlX,resourceY,
      Math.min(290,this.controlW-24),compact?18:22,scene.postacGracza?.profession);
    this.skillTitle=this.text(this.controlX,skillsY,'UMIEJĘTNOŚCI',compact?11:14,'#f4d8a1',true).setOrigin(.5);
    this.skillTitleDefault='UMIEJĘTNOŚCI';
    const skillDefs=skillsFor(scene.postacGracza?.profession).filter(x=>x.group==='active');
    const step=Math.min(108,(this.controlW-20)/Math.max(1,skillDefs.length));
    const skillW=step-4,skillH=compact||this.largeBattle?33:42;
    this.skillButtons=skillDefs.map((def,i)=>{
      const x=this.controlX+(i-(skillDefs.length-1)/2)*step;
      const bg=this.rect(x,slotY,skillW,skillH,0x211c17,0x7d6953);
      bg.setInteractive({useHandCursor:true});
      const title=this.text(x,slotY-7,def.short,compact?10:12,'#fff0bd',true).setOrigin(.5);
      if(title.width>skillW-4)title.setScale((skillW-4)/title.width);
      const cost=this.text(x,slotY+8,'—',compact?9:11,'#ded5ac').setOrigin(.5);
      const item={def,bg,title,cost};
      bg.on('pointerdown',(p,lx,ly,event)=>{
        event.stopPropagation();
        if(p.leftButtonDown()&&bg.input?.enabled&&!scene.combatSelection&&!scene.combat?.auto&&scene.combat?.canUseSkill('player',def.id))scene.atakGracza(def.id);
      });
      // Tytuł pełnej umiejętności i powód blokady zamiast dodatkowego okna.
      bg.on('pointerover',()=>{
        const fight=scene.combat;
        if(!fight)return;
        const reason=fight.skillReason('player',def.id);
        this.setSkillHeading(def.name+(reason?' – '+reason:''));
      });
      bg.on('pointerout',()=>this.setSkillHeading(this.skillTitleDefault));
      return item;
    });
    this.attack=this.button(this.controlX,(compact?524:504)+this.extra,this.controlW-20,'ATAKUJ',()=>{
      if(scene.combat?.result)scene.zakonczWalke();
      else scene.atakGracza();
    });
    this.auto=this.button(this.controlX,(compact?568:559)+this.extra,this.controlW-20,compact?'AUTO: WYŁ.':'WALKA AUTOMATYCZNA: WYŁ.',()=>scene.przelaczAutomatWalki());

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

  setSkillHeading(value){
    this.skillTitle.setScale(1).setText(value);
    if(this.skillTitle.width>this.controlW-12)this.skillTitle.setScale((this.controlW-12)/this.skillTitle.width);
  }
  refreshSkillButtons(fight,done){
    this.skillTitleDefault=fight.actor('player').level<SKILL_MIN_LEVEL?'UMIEJĘTNOŚCI OD 15 LVL':'UMIEJĘTNOŚCI';
    this.setSkillHeading(this.skillTitleDefault);
    for(const b of this.skillButtons){
      const skill=fight.getSkill('player',b.def.id);
      const enabled=Boolean(skill)&&!done&&!this.scene.combatSelection&&!fight.auto&&fight.canUseSkill('player',b.def.id);
      const available=Boolean(skill)&&!done;
      // Włączony obszar interakcji dla podpowiedzi. Nielegalne kliknięcie
      // blokuje silnik; dodatkowo w UI nie przesyłamy takiego wyboru.
      b.bg.input.enabled=!done&&!this.scene.combatSelection;
      b.bg.setFillStyle(enabled?0x664a2f:0x211c17);
      b.title.setAlpha(available?1:.45);
      b.cost.setAlpha(available?1:.55);
      b.cost.setText(skill?(skill.kind==='recover'?(fight.usedRecovery.player?'Użyto':'1×'):skill.cost+(skill.resource==='mana'?' M':' E')):'—');
      if(!enabled&&b.bg.input)b.bg.input.cursor='default';
      else if(b.bg.input)b.bg.input.cursor='pointer';
    }
  }
  add(obj) {
    this.elements.push(obj);
    this.scene.przeniesDoKamery(obj, this.camera);
    return obj;
  }
  rect(x,y,w,h,color,stroke,weight=1) {
    const o = this.add(this.scene.add.rectangle(x,y,w,h,color));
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
    const ring=this.add(this.scene.add.ellipse(slot.spriteX,slot.feetY-3,Math.max(12,visualW),slot.grouped?8:12,0xd7b567,.5)
      .setStrokeStyle(2,0xffd77e).setVisible(false));
    const image=this.add(this.scene.add.image(slot.spriteX,slot.feetY,texture,frame).setOrigin(.5,1));
    this.fitSprite(image,visualW,visualH);
    if(actor.tint!=null)image.setTint(actor.tint);
    if(texture!=='hero'&&actor.facing){
      image.setFlipX(actor.facing!==(isEnemy?'left':'right'));
    }
    const nickname=String(actor.nickname??actor.name??(isEnemy?'Przeciwnik':'Sojusznik'));
    const fullName=nickname+' · '+actor.level+' lvl';
    const nameColor=isEnemy?'#dde1e6':'#b2dea3';
    const name=this.text(slot.x,slot.nameY,slot.grouped?nickname:fullName,slot.nameSize,nameColor,true)
      .setOrigin(.5).setStroke('#17202a',2);
    const nameW=slot.grouped?slot.cellW-8:slot.hitW-4;
    if(name.width>nameW){
      if(slot.grouped){
        // Nie zmniejszamy długich nicków do mikroskopijnego tekstu.
        const letters=Array.from(nickname);
        while(letters.length&&name.width>nameW){letters.pop();name.setText(letters.join('')+'…');}
      }else name.setScale(nameW/name.width);
    }
    const level=slot.grouped?this.text(slot.x,slot.levelY,actor.level+' lvl',slot.levelSize,nameColor)
      .setOrigin(.5).setStroke('#17202a',2):null;
    // HP pionowe jest ZA plecami: po lewej u sojusznika, po prawej
    // u wroga, z odstępem 3 px od rzeczywistej krawędzi sprite'a.
    // Wysokość dopasowana do rzeczywistej sylwetki, bez zmiany pola kliku.
    const actualW=Math.min(visualW,image.displayWidth??visualW);
    const actualH=Math.min(visualH,image.displayHeight??visualH);
    const hpX=slot.hpMode==='vertical'?slot.spriteX+slot.hpSide*(actualW/2+slot.hpW/2+3):slot.hpX;
    const hp=this.hp(slot.hpMode==='vertical'?{...slot,hpX,hpLabelX:hpX,
      hpY:slot.feetY-actualH/2,hpH:Math.max(7,actualH-2)}:slot);
    const hit=this.add(this.scene.add.rectangle(slot.x,(slot.hitTop+slot.hitBottom)/2,
      slot.hitW,slot.hitBottom-slot.hitTop,0xffffff,0));
    // Obie strony (także polegli) mają podgląd HP, niezależnie od tego,
    // czy w danym momencie można ich wybrać jako cel.
    hit.setInteractive({useHandCursor:true});
    const parts=[ring,image,name,level,hp.bg,hp.fill,hp.label,hit].filter(Boolean)
      .map(obj=>({obj,dx:obj.x-slot.x,dy:obj.y-slot.y}));
    const fighter={id:slot.id,slot,ring,image,name,level,hp,hit,parts,isEnemy,fullName,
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
    const actor=fighter&&this.scene.combat?.actor(fighter.id);
    if(!actor||this.recovering){tooltip.setVisible(false);return;}
    const value=fighter.fullName+'\n'+healthBarState(actor.resources.hp).detail;
    if(tooltip.text!==value)tooltip.setText(value);
    const area=this.arena,padding=5;
    const x=Math.max(area.x+tooltip.width/2+padding,
      Math.min(area.x+area.width-tooltip.width/2-padding,fighter.motion.x));
    const top=fighter.motion.y+fighter.slot.hitTop-fighter.slot.y;
    const bottom=fighter.motion.y+fighter.slot.hitBottom-fighter.slot.y;
    const preferred=top-tooltip.height-padding>=area.y+padding?top-tooltip.height-padding:bottom+padding;
    const y=Math.max(area.y+padding,Math.min(area.y+area.height-tooltip.height-padding,preferred));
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
    const fade=alive?1:.31;
    for(const obj of [fighter.image,fighter.name,fighter.level,fighter.hp.bg,fighter.hp.fill,fighter.hp.label].filter(Boolean))obj.setAlpha(fade);
    if(!alive)fighter.selectable=false;
    if(!alive)fighter.ring.setVisible(false);
  }
  selectEnemy(fighter) {
    const fight=this.scene.combat;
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
    const {fraction,text}=healthBarState(hp,bar.mode);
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
  button(x,y,w,label,action) {
    const bg = this.rect(x,y,w,this.compact?36:42,0x664a2f,0xb9956c,2);
    const text = this.text(x,y,label,this.compact?13:15,'#fff0bd',true).setOrigin(.5);
    bg.setInteractive({useHandCursor:true});
    bg.on('pointerdown',(pointer,lx,ly,event)=>{
      event.stopPropagation();
      if(pointer.leftButtonDown() && bg.input?.enabled) action();
    });
    return {bg,text};
  }
  enableButton(button,enabled,visible=true) {
    button.bg.setVisible(visible);
    button.text.setVisible(visible);
    button.bg.input.enabled = enabled && visible;
    button.bg.setFillStyle(enabled?0x664a2f:0x403227);
    button.text.setAlpha(enabled?1:.6);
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
      entry.type==='system'?0x352c25:entry.side==='player'?0x293826:0x2a3039).setOrigin(0));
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
      this.updateHP(fighter.hp,actor.resources.hp);
      if(fight.approaches[id]>0)this.advanceFighter(fighter,fight.auto);
      this.setFighterAlive(fighter,fight.isAlive(id));
      const chosen=selection?selection.selected.includes(id):fighter.isEnemy&&target===id;
      fighter.ring.setStrokeStyle(2,fighter.isEnemy?0xffd77e:0xa5f0ad);
      fighter.ring.setVisible(!done&&fighter.alive&&chosen);
      fighter.selectable=!done&&!fight.auto&&fighter.alive&&
        (selection?selection.plan.candidates.includes(id):fighter.isEnemy);
      if(fighter.hit.input)fighter.hit.input.cursor=fighter.selectable?'pointer':'default';
    }
    this.refreshFighterTooltip();
    this.updateResourceBar(player.profession,player.resources);
    this.syncLog(fight);
    const status=won?(fight.testGroup?'Zwycięstwo testowe!':'Zwycięstwo! +'+reward+' EXP'):
      lost?(fight.testGroup?'Porażka testowa':'Porażka — powrót do bazy'):
      fight.auto?'Walka automatyczna…':
      fight.turn==='player'?(fight.isStunned('player')?'Ogłuszenie – tracisz ruch':'Twój ruch'):
      this.grouped?'Ruch: '+(fight.actor(fight.turn)?.nickname??fight.actor(fight.turn)?.name??'przeciwnika'):'Ruch przeciwnika';
    this.baseStatus=status;
    this.statusBG.setFillStyle(done?0x5d452b:fight.turn==='player'?0x567c3f:0x434b55);
    this.attack.text.setText(done?'ZAKOŃCZ WALKĘ':target&&!fight.canReach('player',target)?'PODEJDŹ':'ATAKUJ');
    this.enableButton(this.attack,done||(!selection&&!fight.auto&&fight.turn==='player'&&!fight.isStunned('player')));
    this.refreshSkillButtons(fight,done);
    this.auto.text.setText((this.compact?'AUTO: ':'WALKA AUTOMATYCZNA: ')+(fight.auto?'WŁ.':'WYŁ.'));
    this.enableButton(this.auto,!done&&!selection,!done);
    this.updateTurnClock(fight);
  }
  updateTurnClock(fight){
    if(!this.status)return;
    const selection=this.scene.combatSelection,now=this.scene.time.now;
    let label=this.baseStatus??'';
    if(!fight.result&&fight.turn==='player'&&!fight.auto&&!fight.isStunned('player')){
      if(selection){
        label='Wybierz cele: '+selection.selected.length+'/'+selection.plan.required+' · '+secondsLeft(selection.deadline,now)+' s';
      }else if(this.scene.combatWindow){
        label='Twój ruch'+(fight.provoker('player')?' · Prowokacja':'')+' · '+Math.min(8,secondsLeft(this.scene.combatWindow.deadline,now))+' s';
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
      for(const b of this.skillButtons)b.bg.disableInteractive();
      this.elements.forEach(o=>o.setVisible(false));
      this.logCamera.setVisible(false);
      this.rect(this.w/2,this.h/2,this.w,this.h,0x251d16);
      this.rect((this.w-this.rightWidth)/2,this.h/2,Math.min(540,this.w-this.rightWidth-40),260,0x382a20,0xb9956c,2);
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
    this.scene.cameras.remove(this.logCamera);
    this.scene.cameras.remove(this.camera);
    this.scene.chatPanel?.setCombat(false);
    this.scene.game?.events?.emit('ardea-layout-refresh');
    this.lockedInputs.forEach(o=>{if(o.scene&&o.input)o.input.enabled=true;});
  }
}
