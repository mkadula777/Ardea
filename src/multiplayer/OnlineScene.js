import MultiplayerClient from './MultiplayerClient.js';
import InventorySystem from '../items/InventorySystem.js';
import {isDirection} from './Protocol.js';
import {MAP_ASSETS} from '../world/WorldEntities.js';

// Adapter sceny. Dane z serwera są jedynym źródłem położenia online.
export default class OnlineScene{
  constructor(scene){
    this.scene=scene;this.selfId=null;this.seq=-1;this.self=null;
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
    this.net=new MultiplayerClient({
      onWelcome:m=>this.welcome(m),onSnapshot:m=>this.snapshot(m),
      onChat:m=>{
        if(m.channel==='System')scene.chatPanel?.addMessage(m.nickname,m.body,m.channel);
        else scene.chatPanel?.addServerMessage(m);
      },
      onChatHistory:m=>scene.chatPanel?.replaceServerHistory(m),
      onStatus:s=>this.status(s)
    });
  }
  status(text){
    if(this.destroyed)return;
    this.scene.chatPanel?.setMultiplayerStatus(text);
    this.scene.chatPanel?.addMessage('System',text,'System');
    if(text.startsWith('Rozłączono')||text.startsWith('Brak połączenia')||text.startsWith('Niezgodna')){
      this.self=null;this.selfId=null;
      for(const id of this.remotes.keys())this.removeRemote(id);
      this.scene.player.anims.stop();
      for(const m of this.scene.potwory)m.aktywny=false;
      this.scene.aktualizujWidocznoscWilka();this.monsterStates.clear();
    }
  }
  welcome(m){
    const s=this.scene;
    this.selfId=m.selfId;this.seq=-1;this.hasPosition=false;
    // Kopia do prezentacji. Nigdy nie przesyłamy EQ ani statystyk do serwera.
    s.postacGracza=m.character;
    s.inventorySystem=new InventorySystem(s.postacGracza);
    s.ekwipunekStrony=s.inventorySystem.pages;
    if(s.itemPanel)s.itemPanel.model=s.inventorySystem;
    s.odswiezPanelPostaci();
    this.status('Online: '+m.character.nickname+' · test wspólnego świata');
  }
  validActor(p){
    return p&&typeof p.id==='string'&&typeof p.nickname==='string'&&Object.hasOwn(MAP_ASSETS,p.mapKey)&&
      Number.isFinite(p.x)&&Number.isFinite(p.y)&&isDirection(p.direction);
  }
  switchMap(key){
    const s=this.scene;if(key===s.currentMapKey)return;
    for(const id of this.remotes.keys())this.removeRemote(id);
    this.monsterStates.clear();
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
      view.resources.hp.current=m.hp;view.resources.hp.max=m.maxHp;
      view.respawnInMs=m.respawnInMs;
      if(view.obiekt.x!==m.x||view.obiekt.y!==m.y||changed||!old){
        view.obiekt.body.reset(m.x,m.y);
        s.rysujRamkeWilka();
        view.obiekt.setDepth(m.y+48);s.ramkaWilka.setDepth(m.y+49);s.nazwaWilka.setDepth(m.y+50);
      }
      if(changed||!old)s.aktualizujWidocznoscWilka();
      if((!old||old.active!==m.active)&&!m.active){
        s.chatPanel?.addMessage('System',m.name+' pokonany testowo. Respawn za '+Math.ceil(m.respawnInMs/1000)+' s.','System');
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
  testMonster(id){
    if(!this.net?.ready||this.blocked||document.hidden||typeof id!=='string')return false;
    this.lastDirection=null;
    return this.net.send({type:'testMonster',id});
  }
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
    const blocked=document.hidden||!document.hasFocus()||s.worldMapOpen||s.inventoryBusy||s.skillPanelOpen||s.chatTyping||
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
    window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);
    for(const id of this.remotes.keys())this.removeRemote(id);
  }
}
