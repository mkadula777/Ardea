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
    this.logW = 300;
    this.rightWidth = 1280-map.x-map.width;
    this.w = 1280-map.x;
    this.controlW = this.w-this.rightWidth-this.logW-24;
    this.controlX = this.logW+12+this.controlW/2;
    this.previousRightVisible = scene.kameraPanelu.visible;
    scene.kameraPanelu.setVisible(false);
    scene.chatPanel?.setCombat(true);
    this.h = map.height;
    this.ax = this.logW + 12;
    this.aw = this.w - this.ax - 12;
    this.cx = this.ax + this.aw / 2;
    this.camera = scene.cameras.add(map.x, map.y, this.w, this.h);
    this.camera.setScroll(0, 0).setZoom(1);
    this.camera.ignore(existing);

    this.rect(this.w/2, this.h/2, this.w, this.h, 0x251d16);
    this.rect(this.logW/2, this.h/2, this.logW-6, this.h-8, 0x191714, 0x9b805b, 2);
    this.rect(this.logW/2, 24, this.logW-16, 36, 0x4c3928);
    this.text(this.logW/2, 24, 'PRZEBIEG WALKI', 17, '#f2d5a1', true).setOrigin(.5);
    this.text(this.logW/2, this.h-17, 'Kółko myszy: historia', 11, '#b8a78e').setOrigin(.5);
    this.rect(this.logW-9, this.h/2, 4, this.h-98, 0x443b32);
    this.thumb = this.rect(this.logW-9, 49, 4, 34, 0xb69b77).setOrigin(.5,0);
    this.heading = this.text(this.cx, 24, 'WALKA', 23, '#f4d8a1', true).setOrigin(.5);
    this.rect(this.cx, 229, this.aw, 382, 0x2d2925, 0x967858, 2);
    // Opcjonalne tło przypisane do mapy; bez tekstury zostaje neutralna arena.
    const props = scene.currentMap?.properties;
    const backgroundKey = scene.combatBackgrounds?.[scene.currentMapKey] ||
      (Array.isArray(props) ? props.find(p => p.name === 'combatBackground')?.value : undefined);
    if (backgroundKey && scene.textures.exists(backgroundKey)) {
      this.add(scene.add.image(this.cx, 229, backgroundKey).setDisplaySize(this.aw-4,378));
    } else {
      this.rect(this.cx, 305, this.aw-4, 225, 0x38332b);
      this.rect(this.cx, 193, this.aw-4, 2, 0x64513c);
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
    // 40% wysokości na kontrolki; czat po prawej ma własny panel.
    this.rect(this.controlX, 572, this.controlW, 278, 0x30271e, 0x967858, 2);
    this.statusBG = this.rect(this.controlX, 459, this.controlW-14, 38, 0x405636, 0x9b805b);
    this.status = this.text(this.controlX, 459, '', 16, '#fff0cc', true).setOrigin(.5);
    this.resources = this.text(this.controlX, 491, '', 14, '#ded5ac').setOrigin(.5);
    this.text(this.controlX, 515, 'UMIEJĘTNOŚCI', 14, '#f4d8a1', true).setOrigin(.5);
    const step = Math.min(54, (this.controlW-20)/6);
    for(let i=0;i<6;i++) {
      const x = this.controlX + (i-2.5)*step;
      this.rect(x, 548, 40, 40, 0x211c17, 0x7d6953);
      this.text(x, 548, '—', 18, '#7d6953').setOrigin(.5);
    }
    this.attack = this.button(this.controlX, 608, this.controlW-20, 'ATAKUJ', () => {
      if(scene.combat?.result) scene.zakonczWalke();
      else scene.atakGracza();
    });
    this.auto = this.button(this.controlX, 665, this.controlW-20, 'WALKA AUTOMATYCZNA: WYŁ.', () => scene.przelaczAutomatWalki());

    this.logCamera = scene.cameras.add(map.x+10, map.y+48, this.logW-27, this.h-82);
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
    return o;
  }
  text(x,y,value,size,color,bold=false) {
    return this.add(this.scene.add.text(x,y,value,{
      fontFamily:'Georgia, serif',fontSize:size+'px',color,fontStyle:bold?'bold':'normal'
    }));
  }
  fitSprite(image, maxW, maxH) {
    const scale = Math.min(maxW/image.width,maxH/image.height);
    image.setScale(scale);
  }
  // Każdy sprite ma własną strefę kliknięcia, imię i HP.
  createFighter(slot,texture,frame,isEnemy) {
    const single=slot.line===1 && slot.cellW > this.aw/3;
    const top=slot.top;
    const base=single?266:top+slot.cellH-20;
    const visualW=Math.min(single?(isEnemy?96:48):slot.cellW-16, slot.cellW-16);
    const visualH=single?72:Math.max(20,slot.cellH-32);
    const ring=this.add(this.scene.add.ellipse(slot.x,base-3,Math.min(visualW,96),single?12:8,0xd7b567,.5)
      .setStrokeStyle(2,0xffd77e).setVisible(false));
    const image=this.add(this.scene.add.image(slot.x,base,texture,frame).setOrigin(.5,1));
    this.fitSprite(image,visualW,visualH);
    const name=this.text(slot.x,single?174:top+8,'',single?17:10,'#f2e3bf',true).setOrigin(.5);
    const hp=this.hp(slot.x, single?289:top+slot.cellH-9,Math.min(single?190:slot.cellW-12,slot.cellW-12),single?23:12);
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
    const label = this.text(x,y,'',height>15?13:9,'#fff5e0',true).setOrigin(.5);
    return {bg,fill,label};
  }
  updateHP(bar,hp) {
    const fraction = Math.max(0,Math.min(1,hp.current/Math.max(1,hp.max)));
    bar.fill.setScale(fraction,1);
    bar.label.setText(Math.round(fraction*100)+'%  •  '+hp.current+'/'+hp.max+' HP');
  }
  button(x,y,w,label,action) {
    const bg = this.rect(x,y,w,42,0x664a2f,0xb9956c,2);
    const text = this.text(x,y,label,15,'#fff0bd',true).setOrigin(.5);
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
    const track = this.h-98;
    const thumbH = Math.max(25,track*Math.min(1,this.logCamera.height/Math.max(this.logCamera.height,this.logY+4)));
    this.thumb.setDisplaySize(4,thumbH);
    this.thumb.y = 49 + (this.maxScroll()?this.scroll/this.maxScroll()*(track-thumbH):0);
  }
  addLogObject(obj) {
    this.logElements.push(obj);
    this.scene.przeniesDoKamery(obj,this.logCamera);
    return obj;
  }
  appendLog(entry) {
    const width = this.logCamera.width;
    const start = this.logY;
    let y = start+7;
    const bg = this.addLogObject(this.scene.add.rectangle(0,start,width,1,
      entry.type==='system'?0x3e3327:entry.side==='player'?0x567c3f:0x434b55).setOrigin(0));
    const line = (value,color='#fff0d4',bold=false) => {
      const t = this.addLogObject(this.scene.add.text(8,y,value,{
        fontFamily:'Arial, sans-serif',fontSize:'14px',color,fontStyle:bold?'bold':'normal',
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
        if(entry.crit) line('Cios krytyczny ×'+entry.multiplier,'#ffdc68',true);
        if(entry.reduction) line((entry.magic?'Pancerz magiczny':'Pancerz')+': −'+entry.reduction);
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
    this.attack.text.setText(done?'ZAKOŃCZ WALKĘ':'ATAKUJ');
    this.enableButton(this.attack,done||(!fight.auto&&fight.turn==='player'));
    this.auto.text.setText('WALKA AUTOMATYCZNA: '+(fight.auto?'WŁ.':'WYŁ.'));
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
      this.text((this.w-this.rightWidth)/2,this.h/2-85,'REKONWALESCENCJA',25,'#f4d8a1',true).setOrigin(.5);
      this.text((this.w-this.rightWidth)/2,this.h/2-40,'Odpoczywasz w bezpiecznej bazie.',17,'#e7d2ac').setOrigin(.5);
      this.recoveryText=this.text((this.w-this.rightWidth)/2,this.h/2+20,'',40,'#f4d8a1',true).setOrigin(.5);
      this.text((this.w-this.rightWidth)/2,this.h/2+83,'Po odpoczynku odzyskasz pełne HP.',16,'#e7d2ac').setOrigin(.5);
    }
    this.recoveryText.setText(String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'));
  }
  destroy() {
    this.scene.input.off('wheel',this.wheelHandler);
    [...this.elements,...this.logElements].forEach(o=>o.destroy());
    this.scene.cameras.remove(this.logCamera);
    this.scene.cameras.remove(this.camera);
    this.scene.kameraPanelu.setVisible(this.previousRightVisible);
    this.scene.chatPanel?.setCombat(false);
    this.lockedInputs.forEach(o=>{if(o.scene&&o.input)o.input.enabled=true;});
  }
}
