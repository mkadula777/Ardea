import { Theme } from './Theme.js';
// Wspólny układ 1–8 uczestników na stronę. Dwie linie, maks. 4 na linię.
export function formationSlots(side, count, x, width) {
  count = Math.max(0, Math.min(8, Math.floor(count)));
  if (!count) return [];
  const left = side === 'player';
  if(count===1) return [{x:x+width*(left?.25:.75), y:214, line:1, cellW:width/2, cellH:278, top:72}];
  const front=Math.ceil(count/2), back=count-front;
  const slots=[];
  for(const [line,n] of [[1,front],[2,back]]){
    const column=left?(line===1?.375:.125):(line===1?.625:.875);
    const cellH=308/n;
    for(let i=0;i<n;i++)slots.push({x:x+width*column,y:52+cellH*(i+.5),line,cellW:width/4,cellH,top:52+cellH*i});
  }
  return slots;
}
// Interfejs pojedynku: osobna kamera areny i przewijana historia.
export default class CombatPanel {
  constructor(scene) {
    this.scene = scene;
    this.elements = [];
    this.logElements = [];
    this.entries = 0;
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
    const compact=this.compact;
    this.rightWidth=0;
    this.logW=compact?this.w-12:286;
    this.logX=compact?6:0;
    const logTop=compact?208:4;
    const logH=compact?184+this.extra:this.h-8;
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
    this.text(lx,logTop+(compact?15:20),'PRZEBIEG WALKI',compact?13:17,'#f2d5a1',true).setOrigin(.5);
    if(!compact)this.text(lx,this.h-17,'Kółko myszy: historia',11,'#b8a78e').setOrigin(.5);
    const railX=this.logX+this.logW-9;
    this.rect(railX,this.logTrackTop+this.logTrackH/2,4,this.logTrackH,0x443b32);
    this.thumb=this.rect(railX,this.logTrackTop,4,34,0xb69b77).setOrigin(.5,0);
    this.heading=this.text(this.cx,compact?18:24,'WALKA',compact?17:23,'#f4d8a1',true).setOrigin(.5);
    const arenaY=compact?120:189+this.extra/2;
    const arenaH=compact?170:302+this.extra;
    this.rect(this.cx,arenaY,this.aw,arenaH,0x2d2925,0x967858,2);
    // Opcjonalne tło przypisane do mapy; bez tekstury zostaje neutralna arena.
    const props = scene.currentMap?.properties;
    const backgroundKey = scene.combatBackgrounds?.[scene.currentMapKey] ||
      (Array.isArray(props) ? props.find(p => p.name === 'combatBackground')?.value : undefined);
    if (backgroundKey && scene.textures.exists(backgroundKey)) {
      this.add(scene.add.image(this.cx,arenaY,backgroundKey).setDisplaySize(this.aw-4,arenaH-4));
    } else {
      this.rect(this.cx,compact?151:265+this.extra*.75,this.aw-4,compact?76:145+this.extra/2,0x38332b);
      this.rect(this.cx,compact?113:193+this.extra/2,this.aw-4,2,0x64513c);
    }
    const a=formationSlots('player',1,this.ax,this.aw)[0];
    const b=formationSlots('monster',1,this.ax,this.aw)[0];
    this.ally=this.createFighter(a,'hero',8,false);
    this.enemy=this.createFighter(b,'wilk',undefined,true);
    this.leftName=this.ally.name;
    this.rightName=this.enemy.name;
    this.heroImage=this.ally.image;
    this.enemyImage=this.enemy.image;
    this.leftHP=this.ally.hp;
    this.rightHP=this.enemy.hp;
    this.selectEnemy(this.enemy);
    // Czat pozostaje w niezależnym lewym panelu.
    const statusY=(compact?413:363)+this.extra;
    const resourceY=(compact?439:395)+this.extra;
    const skillsY=(compact?459:418)+this.extra;
    const slotY=(compact?484:449)+this.extra;
    this.rect(this.controlX,(compact?496:470)+this.extra,this.controlW,compact?198:248,0x30271e,0x967858,2);
    this.statusBG=this.rect(this.controlX,statusY,this.controlW-14,compact?30:38,0x405636,0x9b805b);
    this.status=this.text(this.controlX,statusY,'',compact?12:16,'#fff0cc',true).setOrigin(.5).setStroke('#161616',2);
    this.resources=this.text(this.controlX,resourceY,'',compact?11:14,'#ded5ac').setOrigin(.5);
    this.text(this.controlX,skillsY,'UMIEJĘTNOŚCI',compact?11:14,'#f4d8a1',true).setOrigin(.5);
    const step=Math.min(54,(this.controlW-20)/6);
    const skillSize=Math.min(compact?29:40,step-4);
    for(let i=0;i<6;i++) {
      const x=this.controlX+(i-2.5)*step;
      this.rect(x,slotY,skillSize,skillSize,0x211c17,0x7d6953);
      this.text(x,slotY,'—',compact?13:18,'#7d6953').setOrigin(.5);
    }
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
        this.setScroll(this.scroll + dy * .7);
      }
    };
    scene.input.on('wheel', this.wheelHandler);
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
  // Każdy sprite ma własną strefę kliknięcia, imię i HP.
  createFighter(slot,texture,frame,isEnemy) {
    const single=slot.line===1 && slot.cellW > this.aw/3;
    const top=this.compact?42:slot.top+this.extra/2;
    const base=this.compact?150:single?266+this.extra/2:top+slot.cellH-20;
    const visualW=Math.min(single?(isEnemy?64:32):slot.cellW-16, slot.cellW-16);
    const visualH=single?48:Math.max(20,slot.cellH-32);
    const ring=this.add(this.scene.add.ellipse(slot.x,base-3,Math.min(visualW,96),single?12:8,0xd7b567,.5)
      .setStrokeStyle(2,0xffd77e).setVisible(false));
    const image=this.add(this.scene.add.image(slot.x,base,texture,frame).setOrigin(.5,1));
    this.fitSprite(image,visualW,visualH);
    const name=this.text(slot.x,this.compact?59:single?174+this.extra/2:top+8,'',this.compact?11:single?17:10,'#f2e3bf',true).setOrigin(.5);
    if(this.compact)name.setWordWrapWidth?.(slot.cellW-8,true);
    const hp=this.hp(slot.x,this.compact?180:single?289+this.extra/2:top+slot.cellH-9,Math.min(single?190:slot.cellW-12,slot.cellW-12),this.compact?18:single?23:12);
    const hit=this.add(this.scene.add.rectangle(slot.x, (top+base)/2, slot.cellW-8, base-top+12,0xffffff,0)
      .setInteractive({useHandCursor:true}));
    const fighter={slot,ring,image,name,hp,hit,visualW,visualH,isEnemy};
    hit.on('pointerdown',(pointer,lx,ly,event)=>{
      event.stopPropagation();
      if(isEnemy && !this.scene.combat?.result)this.selectEnemy(fighter);
    });
    return fighter;
  }
  selectEnemy(fighter) {
    this.selectedEnemy?.ring.setVisible(false);
    this.selectedEnemy=fighter;
    fighter.ring.setVisible(true);
  }
  hp(x,y,width,height) {
    const bg = this.rect(x,y,width,height,0x4b261f,0xb9956c);
    const fill = this.rect(x-width/2+2,y-height/2+2,width-4,height-4,0xa43d35).setOrigin(0);
    const label = this.text(x,y,'',this.compact?10:height>15?13:9,'#fff5e0',true).setOrigin(.5);
    return {bg,fill,label};
  }
  updateHP(bar,hp) {
    const fraction = Math.max(0,Math.min(1,hp.current/Math.max(1,hp.max)));
    bar.fill.setScale(fraction,1);
    bar.label.setText(Math.round(fraction*100)+'%'+(this.compact?'  ':'  •  ')+hp.current+'/'+hp.max+(this.compact?'':' HP'));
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
  addLogObject(obj) {
    this.logElements.push(obj);
    this.scene.przeniesDoKamery(obj,this.logCamera);
    return Theme.track(obj);
  }
  appendLog(entry) {
    const width = this.logCamera.width;
    const start = this.logY;
    let y = start+7;
    const bg = this.addLogObject(this.scene.add.rectangle(0,start,width,1,
      entry.type==='system'?0x3e3327:entry.side==='player'?0x567c3f:0x434b55).setOrigin(0));
    const line = (value,color='#fff0d4',bold=false) => {
      const t = this.addLogObject(this.scene.add.text(8,y,value,{
        fontFamily:'Arial, sans-serif',fontSize:this.compact?'12px':'14px',color,fontStyle:bold?'bold':'normal',
        wordWrap:{width:width-16,useAdvancedWrap:true}
      }));
      y += t.height+3;
    };
    if(entry.type==='system') line(entry.text,'#f4d8a1',true);
    else {
      line(entry.attacker+' ('+entry.attackerHP+'%) → '+entry.target,'#fff4df',true);
      if(entry.dodge) line('Unik!','#79d5ff',true);
      else {
        line('Siła ataku: '+entry.raw+(entry.magic?' (magiczny)':' (fizyczny)'));
        if(entry.crit) line('Cios krytyczny ×'+Number(entry.multiplier.toFixed(2)),'#ffdc68',true);
        if(entry.reduction) line((entry.magic?'Pancerz magiczny':'Pancerz')+': −'+entry.reduction);
        if(entry.blocked) line('Blok: −'+entry.blockReduction+' obrażeń','#b4c8ed',true);
        line(entry.target+' ('+entry.targetHP+'%) otrzymuje:');
        line('−'+entry.damage+' obrażeń','#ff4141',true);
      }
    }
    bg.setSize(width,y-start+4).setDisplaySize(width,y-start+4);
    this.logY = y+9;
  }
  renderFight(fight,reward) {
    this.leftName.setText(fight.player.nickname);
    this.rightName.setText(fight.monster.name+' • '+fight.monster.level+' lvl');
    if(this.enemyImage.texture.key!==fight.monster.texture && this.scene.textures.exists(fight.monster.texture)) {
      this.enemyImage.setTexture(fight.monster.texture);
      this.fitSprite(this.enemyImage,this.enemy.visualW,this.enemy.visualH);
    }
    // Potwory domyślnie mają grafikę skierowaną w lewo; odwrócenie definiuje baza.
    this.enemyImage.setFlipX(fight.monster.facing === 'right');
    this.updateHP(this.leftHP,fight.player.resources.hp);
    this.updateHP(this.rightHP,fight.monster.resources.hp);
    const r = fight.player.resources;
    this.resources.setText('MANA: '+(r.mana?.current??0)+'/'+(r.mana?.max??0)+'     ENERGIA: '+(r.energy?.current??0)+'/'+(r.energy?.max??0));
    const follow = this.scroll >= this.maxScroll()-5;
    while(this.entries<fight.log.length) this.appendLog(fight.log[this.entries++]);
    this.setScroll(follow?this.maxScroll():this.scroll);
    const won = fight.result==='win', lost = fight.result==='loss', done=won||lost;
    if(done)this.selectedEnemy?.ring.setVisible(false);
    this.status.setText(won?'Zwycięstwo! +'+reward+' EXP':lost?'Porażka — powrót do bazy':fight.turn==='player'?'Twój ruch':'Ruch przeciwnika');
    this.statusBG.setFillStyle(done?0x5d452b:fight.turn==='player'?0x567c3f:0x434b55);
    this.attack.text.setText(done?'ZAKOŃCZ WALKĘ':(!fight.inMelee&&fight.playerMode.range==='melee')?'PODEJDŹ':'ATAKUJ');
    this.enableButton(this.attack,done||(!fight.auto&&fight.turn==='player'));
    this.auto.text.setText((this.compact?'AUTO: ':'WALKA AUTOMATYCZNA: ')+(fight.auto?'WŁ.':'WYŁ.'));
    this.enableButton(this.auto,!done,!done);
  }
  renderRecovery(seconds) {
    if(!this.recovering) {
      this.recovering=true;
      this.enableButton(this.attack,false,false);
      this.enableButton(this.auto,false,false);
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
    this.scene.input.off('wheel',this.wheelHandler);
    [...this.elements,...this.logElements].forEach(o=>o.destroy());
    this.scene.cameras.remove(this.logCamera);
    this.scene.cameras.remove(this.camera);
    this.scene.chatPanel?.setCombat(false);
    this.scene.game?.events?.emit('ardea-layout-refresh');
    this.lockedInputs.forEach(o=>{if(o.scene&&o.input)o.input.enabled=true;});
  }
}
