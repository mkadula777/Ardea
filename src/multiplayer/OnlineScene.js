import MultiplayerClient from './MultiplayerClient.js';
import InventorySystem from '../items/InventorySystem.js';
import {isDirection} from './Protocol.js';
import {MAP_ASSETS} from '../world/WorldEntities.js';
import OnlineFightView from './OnlineFightView.js';
import {percentAsHP,publicHPPercent} from '../combat/CombatVisibility.js';
import CombatPanel from '../ui/CombatPanel.js';
import LoginPanel from '../ui/LoginPanel.js';

// Adapter sceny. Dane z serwera są jedynym źródłem położenia online.
export default class OnlineScene{
  constructor(scene){
    this.scene=scene;this.selfId=null;this.seq=-1;this.self=null;
    this.combatVersion=-1;this.combatId=null;this.combatPhase=null;
    this.inventorySerial=0;this.inventoryPending=null;
    this.remotes=new Map();this.monsterStates=new Map();this.lastDirection=null;this.lastSent=-Infinity;this.blocked=false;this.hasPosition=false;this.destroyed=false;
    // Fizyka przeglądarki nie prowadzi postaci online – wyświetla stan serwera.
    scene.zatrzymajRuch();scene.player.body.moves=false;scene.player.body.checkCollision.none=true;
    scene.usunStrefePrzejscia();
    scene.starzec?.disableInteractive();
    // Wilk pojawia się dopiero po otrzymaniu wspólnego stanu z serwera.
    for(const m of scene.potwory)m.aktywny=false;
    scene.aktualizujWidocznoscWilka();
    this.blur=()=>{this.stop(true);scene.input.keyboard?.resetKeys();};
    this.visibility=()=>{if(document.hidden)this.blur();};
    window.addEventListener('blur',this.blur);
    document.addEventListener('visibilitychange',this.visibility);
    scene.events.once('shutdown',()=>this.destroy());
    scene.events.once('destroy',()=>this.destroy());
    this.loginPanel=new LoginPanel(scene,command=>this.net?.authenticate(command));
    scene.authPanel=this.loginPanel;
    this.net=new MultiplayerClient({
      onWelcome:m=>this.welcome(m),onSnapshot:m=>this.snapshot(m),
      onChat:m=>{
        if(m.channel==='System')scene.chatPanel?.addMessage(m.nickname,m.body,m.channel);
        else scene.chatPanel?.addServerMessage(m);
      },
      onChatHistory:m=>scene.chatPanel?.replaceServerHistory(m),
      onCombat:m=>this.applyCombat(m),
      onInventoryResult:m=>this.applyInventoryResult(m),
      onAuthRequired:()=>this.loginPanel.authRequired(),
      onAuthError:message=>this.loginPanel.error(message),
      onLoggedOut:()=>window.location.reload(),
      onStatus:s=>this.status(s)
    });
  }
  status(text){
    if(this.destroyed)return;
    this.scene.chatPanel?.setMultiplayerStatus(text);
    this.scene.chatPanel?.addMessage('System',text,'System');
    if(text.startsWith('Rozłączono')||text.startsWith('Brak połączenia')||text.startsWith('Niezgodna')){
      this.self=null;this.selfId=null;this.inventoryPending=null;this.closeCombat();
      this.loginPanel?.disconnected(text);
      this.scene.chatPanel?.setLoggedIn(false);
      for(const id of this.remotes.keys())this.removeRemote(id);
      this.scene.player.anims.stop();
      for(const m of this.scene.potwory)m.aktywny=false;
      this.scene.aktualizujWidocznoscWilka();this.monsterStates.clear();this.scene.groundDropView?.clear();this.scene.lootPanel?.setView(null);
    }
  }
  welcome(m){
    const s=this.scene;
    this.selfId=m.selfId;this.seq=-1;this.hasPosition=false;
    this.combatVersion=Number.isSafeInteger(m.characterVersion)?m.characterVersion-(m.hasCombat?1:0):0;
    this.inventoryPending=null;
    this.applyCharacter(m.character);
    this.status('Online: '+m.character.nickname+' · wspólny świat');
    this.scene.chatPanel?.setLoggedIn(true);
  }
  applyCharacter(character){
    const s=this.scene;
    // Kopia do prezentacji. Nie przesyłamy EQ, HP ani statystyk do serwera.
    s.postacGracza=character;
    s.inventorySystem=new InventorySystem(s.postacGracza);
    s.ekwipunekStrony=s.inventorySystem.pages;
    if(s.itemPanel)s.itemPanel.model=s.inventorySystem;
    s.odswiezPanelPostaci();
  }
  canInventoryAct(){
    return Boolean(this.net?.ready&&this.selfId&&this.hasPosition&&this.combatVersion>=0&&
      !this.inventoryPending&&!this.loginPanel?.isOpen&&(!this.scene.combatPanel||this.scene.lootPanel?.data?.pending?.length));
  }
  inventoryAction(action,fields){
    if(!this.canInventoryAct())return false;
    const requestId=++this.inventorySerial;
    const command={type:'inventory',requestId,version:this.combatVersion,action,...fields};
    if(!this.net.send(command))return false;
    this.inventoryPending={requestId,expiresAt:performance.now()+5000};
    return true;
  }
  applyInventoryResult(packet){
    if(this.destroyed)return;
    const pending=this.inventoryPending?.requestId===packet.requestId;
    if(packet.ok&&packet.combatState&&packet.character?.id===this.selfId)this.applyCombat(packet.combatState);
    else if(packet.ok&&Number.isSafeInteger(packet.version)&&packet.version>this.combatVersion&&
      packet.character?.id===this.selfId){
      this.combatVersion=packet.version;
      this.applyCharacter(packet.character);
    }
    if(!pending)return;
    this.inventoryPending=null;
    this.scene.itemPanel?.status({ok:packet.ok,message:packet.message||'Operacja ekwipunku zakończona.'});
  }
  closeCombat(){
    const s=this.scene;
    s.combat=null;s.combatSelection=null;s.combatWindow=null;s.odpoczynekDo=null;
    this.combatId=null;this.combatPhase=null;
    if(s.combatPanel)s.zamknijPanelWalki();
  }
  createCombatPanel(){return new CombatPanel(this.scene);}
  applyCombat(packet){
    if(this.destroyed||packet.version<=this.combatVersion)return;
    const s=this.scene;
    this.combatVersion=packet.version;
    const state=packet.state;
    const newPanel=state&&(this.combatId!==state.id||this.combatPhase!==state.phase||!s.combatPanel);
    if(!state||newPanel)this.closeCombat();
    if(newPanel){
      if(s.worldMapOpen)s.mapPanel?.closeWorld();
      if(s.skillPanelOpen)s.skillPanel?.close();
      if(s.ustawieniaOtwarte)s.zamknijUstawieniaGrafiki();
      if(s.journalOpen)s.zamknijDziennikZadan();
      if(s.dialogOpen)s.zamknijDialog();
      if(s.menuNPC)s.zamknijMenuNPC();
      s.itemPanel?.cancelInteraction();
    }
    this.applyCharacter(packet.character);
    s.lootPanel?.setView(packet.lootView??null);
    if(!state){s.input.keyboard?.resetKeys();return;}
    this.combatId=state.id;this.combatPhase=state.phase;
    this.lastDirection=null;s.zatrzymajRuch();s.input.keyboard?.resetKeys();
    if(state.phase==='recovery'){
      s.odpoczynekDo=s.time.now+state.remainingMs;
      if(!s.combatPanel)s.combatPanel=this.createCombatPanel();
      s.combatPanel.renderRecovery(Math.ceil(state.remainingMs/1000));
      return;
    }
    s.combat=new OnlineFightView(state);
    s.combatSelection=null;s.combatReward=state.reward;
    s.combatStepAt=s.time.now+state.readyInMs;
    s.combatWindow={start:s.combatStepAt,deadline:s.time.now+state.deadlineInMs};
    if(!s.combatPanel)s.combatPanel=this.createCombatPanel();
    s.combatPanel.renderFight(s.combat,s.combatReward);
  }
  attack(skillId=null){
    const s=this.scene,f=s.combat;
    if(!f||f.result||f.auto||f.turn!=='player'||f.isStunned('player')||
      s.time.now<s.combatStepAt||s.time.now>=s.combatWindow.deadline||
      (skillId!=null&&!f.canUseSkill('player',skillId)))return false;
    return this.net.send({type:'combatAttack',fightId:f.id,turn:f.turns,skillId});
  }
  toggleAuto(){
    const f=this.scene.combat;
    if(!f||f.result)return false;
    return this.net.send({type:'combatAuto',fightId:f.id,enabled:!f.auto});
  }
  finishCombat(){
    const f=this.scene.combat;
    return Boolean(f?.result&&!this.scene.lootPanel?.blocking&&this.net.send({type:'combatFinish',fightId:f.id}));
  }
  updateCombat(){
    const s=this.scene;if(!s.combatPanel)return false;
    if(s.odpoczynekDo!=null)s.combatPanel.renderRecovery(Math.max(0,Math.ceil((s.odpoczynekDo-s.time.now)/1000)));
    else if(s.combat)s.combatPanel.updateTurnClock(s.combat);
    return true;
  }
  validActor(p){
    return p&&typeof p.id==='string'&&typeof p.nickname==='string'&&Object.hasOwn(MAP_ASSETS,p.mapKey)&&
      Number.isFinite(p.x)&&Number.isFinite(p.y)&&isDirection(p.direction);
  }
  switchMap(key){
    const s=this.scene;if(key===s.currentMapKey)return;
    for(const id of this.remotes.keys())this.removeRemote(id);
    if(s.combatPanel)this.closeCombat();
    this.monsterStates.clear();s.groundDropView?.clear();
    s.chatPanel?.setChatMap?.(key);
    // Istniejące funkcje przełączają grafikę i UI mapy, nigdy nie wybierają
    // lokacji online. Wywołuje je wyłącznie potwierdzony snapshot serwera.
    if(key==='mapa002')s.przelaczNaMape2();
    else if(key==='mapa001')s.przelaczNaMape1();
    s.usunStrefePrzejscia();s.starzec?.disableInteractive();
    s.player.body.moves=false;s.player.body.checkCollision.none=true;
    s.input.keyboard?.resetKeys();this.lastDirection=null;this.hasPosition=false;
  }
  applyMonsters(monsters){
    const s=this.scene,known=new Set();
    for(const m of monsters??[]){
      if(m.mapKey!==s.currentMapKey||typeof m.id!=='string'||!Number.isFinite(m.x)||!Number.isFinite(m.y))continue;
      const view=s.potwory.find(p=>p.instanceId===m.id);
      if(!view)continue;
      known.add(m.id);
      const old=this.monsterStates.get(m.id), changed=view.aktywny!==m.active;
      view.aktywny=m.active===true;
      view.engaged=m.engaged===true;
      const rankChanged=view.type!==(m.rank??'normal')||Boolean(view.grouped)!==Boolean(m.grouped);
      view.type=m.rank??'normal';view.grouped=Boolean(m.grouped);
      Object.assign(view.resources.hp,percentAsHP(m.hpPercent??publicHPPercent({current:m.hp,max:m.maxHp})));
      view.respawnInMs=m.respawnInMs;
      if(!old||old.engaged!==m.engaged||rankChanged){
        s.nazwaWilka.setText?.(m.name+' ('+m.level+' lvl)'+(view.engaged?' · w walce':''));
        s.rysujRamkeWilka();
      }
      if(view.obiekt.x!==m.x||view.obiekt.y!==m.y||changed||!old){
        view.obiekt.body.reset(m.x,m.y);
        s.rysujRamkeWilka();
        view.obiekt.setDepth(m.y+48);s.ramkaWilka.setDepth(m.y+49);s.nazwaWilka.setDepth(m.y+50);
      }
      if(changed||!old)s.aktualizujWidocznoscWilka();
      if((!old||old.active!==m.active)&&!m.active){
        s.chatPanel?.addMessage('System',m.name+' pokonany. Respawn za '+Math.ceil(m.respawnInMs/1000)+' s.','System');
      }else if(old&&!old.active&&m.active)s.chatPanel?.addMessage('System',m.name+' odrodził się.','System');
      this.monsterStates.set(m.id,m);
    }
    for(const view of s.potwory){
      if(known.has(view.instanceId))continue;
      if(view.aktywny){view.aktywny=false;s.aktualizujWidocznoscWilka();}
      this.monsterStates.delete(view.instanceId);
    }
  }
  snapshot(m){
    if(m.seq<this.seq||!this.selfId)return;
    const self=m.players.find(p=>p.id===this.selfId&&this.validActor(p));if(!self)return;
    this.seq=m.seq;
    const relocate=this.self?.positionVersion!==self.positionVersion;
    this.switchMap(self.mapKey);
    this.self=self;
    if(!this.hasPosition||relocate){
      this.scene.player.body.reset(self.x,self.y);this.hasPosition=true;
      this.scene.cameras.main.centerOn(self.x,self.y);
    }
    this.applyMonsters(m.monsters);
    this.scene.groundDropView?.sync(m.groundDrops);
    const ids=new Set();
    for(const p of m.players){
      if(!this.validActor(p)||p.id===this.selfId||p.mapKey!==self.mapKey)continue;
      ids.add(p.id);
      let r=this.remotes.get(p.id);
      if(!r){
        const s=this.scene;
        const sprite=s.add.sprite(p.x,p.y,'hero',0);
        const label=s.add.text(p.x,p.y-30,p.nickname,{
          fontFamily:'Arial, sans-serif',fontSize:'12px',color:'#b8efb7',
          backgroundColor:'#211a12',padding:{x:4,y:2}
        }).setResolution(2).setOrigin(.5,1);
        for(const cam of s.cameras.cameras)if(cam!==s.cameras.main)cam.ignore([sprite,label]);
        r={sprite,label,target:p};
        this.remotes.set(p.id,r);
        s.inniGracze.set(p.id,{id:p.id,mapKey:p.mapKey,sprite});
      }else if(r.target.positionVersion!==p.positionVersion){
        r.sprite.setPosition(p.x,p.y);
      }
      r.target=p;
    }
    for(const id of this.remotes.keys())if(!ids.has(id))this.removeRemote(id);
    this.scene.chatPanel?.setMultiplayerStatus('ONLINE · '+(m.onlineCount??ids.size+1)+' · Na mapie: '+(ids.size+1));
    this.loginPanel?.hide();
  }
  removeRemote(id){
    const r=this.remotes.get(id);if(!r)return;
    r.sprite.destroy();r.label.destroy();this.remotes.delete(id);this.scene.inniGracze.delete(id);
  }
  stop(force=false){
    if(force||this.lastDirection!==null)this.net?.send({type:'stop'});
    this.lastDirection=null;
  }
  go(x,y){
    if(!this.net?.ready||this.blocked||document.hidden)return false;
    this.lastDirection=null;
    return this.net.send({type:'go',x,y});
  }
  engageMonster(id){
    if(!this.net?.ready||this.blocked||document.hidden||typeof id!=='string')return false;
    this.lastDirection=null;
    return this.net.send({type:'engageMonster',id});
  }
  logout(){return this.net?.send({type:'logout'});}
  chat(body,channel){
    if(!['Ogólny','Lokalny'].includes(channel)){
      this.scene.chatPanel?.addMessage('System','W tym teście działa czat Ogólny i Lokalny.','System');return false;
    }
    if(!this.net?.send({type:'chat',body,channel})){
      this.scene.chatPanel?.addMessage('System','Najpierw połącz się z serwerem.','System');return false;
    }
    return true;
  }
  animate(sprite,p){
    if(p.moving)sprite.anims.play(p.direction,true);
    else{
      if(sprite.anims.isPlaying)sprite.anims.stop();
      const f={down:0,left:4,right:8,up:12}[p.direction];if(sprite.frame.name!==f)sprite.setFrame(f);
    }
  }
  render(delta){
    const s=this.scene,alpha=1-Math.exp(-Math.max(1,Math.min(delta,100))/45);
    const follow=(sprite,p,body)=>{
      const ax=p.x-sprite.x,ay=p.y-sprite.y;
      let x=sprite.x,y=sprite.y;
      // Po zwrocie dokończ poprzednią oś przed następną; bez skracania
      // zakrętów na skos przez interpolację dwóch współrzędnych naraz.
      if(Math.abs(ax)>.05&&Math.abs(ay)>.05){
        if(p.direction==='up'||p.direction==='down')x=p.x;else y=p.y;
      }else if(Math.abs(ax)>.05)x+=ax*alpha;
      else if(Math.abs(ay)>.05)y+=ay*alpha;
      else {x=p.x;y=p.y;}
      if(x!==sprite.x||y!==sprite.y){
        if(body)sprite.body.reset(x,y);else sprite.setPosition(x,y);
      }
      sprite.setDepth(sprite.y+48);this.animate(sprite,p);
    };
    if(this.self)follow(s.player,this.self,true);
    for(const r of this.remotes.values()){
      follow(r.sprite,r.target,false);
      r.label.setPosition(r.sprite.x,r.sprite.y-29).setDepth(r.sprite.y+50);
    }
  }
  update(time,delta){
    const s=this.scene,k=s.keys;
    this.render(delta);
    if(this.inventoryPending&&performance.now()>=this.inventoryPending.expiresAt){
      // Nigdy nie powtarzamy automatycznie operacji, która mogła dojść do serwera.
      this.inventoryPending=null;
      this.scene.itemPanel?.status({ok:false,message:'Brak potwierdzenia. Sprawdź ekwipunek lub zaloguj się ponownie.'});
    }
    if(this.loginPanel?.isOpen||!this.net.ready)return;
    if(this.updateCombat())return;
    const blocked=s.lootPanel?.blocking||document.hidden||!document.hasFocus()||s.worldMapOpen||s.inventoryBusy||s.skillPanelOpen||s.chatTyping||
      s.ustawieniaOtwarte||s.journalOpen||s.dialogOpen||s.menuNPC;
    if(blocked){
      if(!this.blocked)this.stop(true);
      this.blocked=true;
      if(k.ESC?.isDown){
        if(s.ustawieniaOtwarte)s.zamknijUstawieniaGrafiki();
        else if(s.journalOpen)s.zamknijDziennikZadan();
      }
      return;
    }
    this.blocked=false;
    if(!this.net.ready)return;
    const direction=k.LEFT.isDown||k.A.isDown?'left':k.RIGHT.isDown||k.D.isDown?'right':
      k.UP.isDown||k.W.isDown?'up':k.DOWN.isDown||k.S.isDown?'down':null;
    if(direction){
      if(direction!==this.lastDirection||time-this.lastSent>=120){
        if(this.net.send({type:'move',direction})){this.lastDirection=direction;this.lastSent=time;}
      }
    }else if(this.lastDirection!==null)this.stop();
  }
  destroy(){
    if(this.destroyed)return;this.destroyed=true;
    this.stop(true);this.net?.close();
    this.loginPanel?.destroy();this.scene.authPanel=null;
    window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);
    for(const id of this.remotes.keys())this.removeRemote(id);
  }
}
