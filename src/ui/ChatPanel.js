import { LAYOUT, Theme } from './Theme.js';
import ChatTranscript from '../multiplayer/ChatTranscript.js';
// Stały czat HTML w obrębie canvasu. Funkcjonalny lokalnie, bez połączenia z serwerem.
export default class ChatPanel {
  constructor(scene) {
    this.scene = scene;
    this.channel = 'Ogólny';
    this.channels = ['Ogólny','Lokalny','Grupa','Klan','Prywatny'];
    this.history = [];
    this.transcript=scene.multiplayerMode?new ChatTranscript(scene.currentMapKey):null;
    this.game = scene.game.canvas.parentElement;
    this.game.style.position = 'relative';
    const node = (tag, cls, label) => {
      const o = document.createElement(tag);
      if (cls) o.className=cls;
      if (label!=null) o.textContent=label;
      return o;
    };
    this.root=node('div','ardea-overlay');
    this.root.style.cssText='position:absolute;width:1280px;height:600px;transform-origin:top left;pointer-events:none;z-index:10;';
    this.mapFrame=node('div','ardea-map-frame');
    this.mapFrame.style.cssText='position:absolute;top:0;height:600px;box-sizing:border-box;border:0;border-left:2px solid var(--ardea-slotBorder);pointer-events:none;';
    this.frame=node('div','ardea-outer-frame');
    this.frame.style.cssText='position:absolute;inset:-14px;box-sizing:border-box;border:14px solid var(--ardea-frame);box-shadow:inset 0 0 0 1px var(--ardea-border),0 0 0 1px var(--ardea-border),0 2px 6px rgba(0,0,0,.24);pointer-events:none;z-index:2;';
    this.chat=node('section','ardea-chat');
    this.chat.setAttribute('aria-label','Czat gry');
    this.chat.style.cssText='position:absolute;left:10px;top:380px;width:340px;height:214px;transform-origin:top left;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;padding:6px;border:1px solid var(--ardea-border);border-radius:3px;background:var(--ardea-panel);color:var(--ardea-text);font:12px Arial,sans-serif;pointer-events:auto;';
    const title=this.title=node('div','', 'CZAT');
    title.style.cssText='text-align:center;font-size:15px;font-weight:600;color:var(--ardea-accent);';
    this.tabs=node('div','');
    this.tabs.style.cssText='display:flex;flex-wrap:wrap;gap:3px;';
    this.buttons=new Map();
    for(const channel of this.channels){
      const b=node('button','',channel);
      b.type='button';
      b.style.cssText='flex:1 0 auto;padding:3px 4px;font:11px Arial,sans-serif;cursor:pointer;color:var(--ardea-text);background:var(--ardea-button);border:1px solid var(--ardea-border);border-radius:2px;';
      b.addEventListener('click',()=>{this.channel=channel;this.render(true);this.releaseTyping();});
      this.buttons.set(channel,b);this.tabs.append(b);
    }
    this.messages=node('div','');
    this.messages.setAttribute('role','log');
    this.messages.setAttribute('aria-live','polite');
    this.messages.style.cssText='flex:1;min-height:0;overflow-y:auto;overflow-wrap:anywhere;line-height:1.35;padding:3px;background:var(--ardea-inset);border:1px solid var(--ardea-border);scrollbar-color:var(--ardea-active) var(--ardea-inset);';
    const form=node('form','');
    form.style.cssText='display:flex;gap:3px;min-width:0;margin:0;';
    this.input=node('input','');
    this.input.type='text';this.input.maxLength=200;
    this.input.autocomplete='off';this.input.placeholder='Napisz…';
    this.input.setAttribute('aria-label','Wiadomość czatu');
    this.input.style.cssText='width:0;flex:1;min-width:0;box-sizing:border-box;padding:5px 4px;font:12px Arial,sans-serif;background:var(--ardea-surface);color:var(--ardea-text);border:1px solid var(--ardea-border);outline-color:var(--ardea-border);';
    const send=node('button','','Wyślij');send.type='submit';
    send.style.cssText='padding:3px 5px;font:11px Arial,sans-serif;color:var(--ardea-text);background:var(--ardea-button);border:1px solid var(--ardea-border);cursor:pointer;';
    form.append(this.input,send);
    if(scene.multiplayerMode){
      const header=node('div','');header.style.cssText='display:flex;align-items:center;gap:4px;';
      title.style.flex='1';title.style.fontSize='12px';
      this.logoutButton=node('button','','Wyloguj');
      this.logoutButton.type='button';this.logoutButton.style.cssText='display:none;padding:3px 6px;font:11px Arial,sans-serif;cursor:pointer;background:var(--ardea-button);color:var(--ardea-text);border:1px solid var(--ardea-border);border-radius:2px;';
      this.logoutButton.addEventListener('click',()=>scene.onlineScene?.logout());
      header.append(title,this.logoutButton);this.chat.append(header,this.tabs,this.messages,form);
    }else this.chat.append(title,this.tabs,this.messages,form);
    this.root.append(this.mapFrame,this.chat,this.frame);this.game.append(this.root);
    this.addMessage('System',scene.multiplayerMode?'Online: ruch, czat, przejścia i walki PvE. Kliknij wilka, by rozpocząć walkę. Ekwipunek zapisuje się na serwerze. Zadania i nauka umiejętności jeszcze lokalnie.':'Czat testowy — bez połączenia z serwerem.','System');
    form.addEventListener('submit',e=>{e.preventDefault();this.send();});
    this.input.addEventListener('focus',()=>this.setTyping(true));
    this.input.addEventListener('blur',()=>this.setTyping(false));
    ['pointerdown','pointerup','mousedown','mouseup','click','wheel'].forEach(name=>
      this.chat.addEventListener(name,e=>e.stopPropagation()));
    this.keyHandler=e=>{
      if(e.isComposing||scene.skillPanelOpen||scene.authPanel?.isOpen)return;
      if(document.activeElement===this.input){
        if(e.type==='keydown' && e.key==='Escape'){e.preventDefault();this.releaseTyping();}
        if(e.type==='keydown' && e.key==='Enter'){e.preventDefault();if(!e.repeat)this.send();}
        // Nie blokujemy domyślnego wpisywania tekstu.
        e.stopImmediatePropagation();
        return;
      }
      if(e.type==='keydown' && e.key==='Enter' && !e.repeat &&
         !['INPUT','TEXTAREA','BUTTON'].includes(document.activeElement?.tagName) &&
         !scene.dialogOpen && !scene.journalOpen && !scene.ustawieniaOtwarte){
        e.preventDefault();e.stopImmediatePropagation();this.input.focus();
      }
    };
    window.addEventListener('keydown',this.keyHandler,true);
    window.addEventListener('keyup',this.keyHandler,true);
    this.syncHandler=()=>{
      if(this.pendingSync!=null)return;
      this.pendingSync=window.requestAnimationFrame(()=>{
        this.pendingSync=null;this.sync();
      });
    };
    scene.scale.on('resize',this.syncHandler);
    window.addEventListener('resize',this.syncHandler);
    document.addEventListener('fullscreenchange',this.syncHandler);
    this.observer=new ResizeObserver(this.syncHandler);
    // Wymiary rodzica, nie własne przekształcenia nakładki.
    this.observer.observe(this.game);
    this.sync();
    if(this.transcript)this.historyTimer=setInterval(()=>{if(this.transcript.prune())this.render(false);},1000);
    scene.events.once('shutdown',()=>this.destroy());
  }
  setTyping(on){
    const s=this.scene;
    s.chatTyping=on;
    const k=s.input.keyboard;
    k.resetKeys();
    if(on){
      k.enabled=false;k.disableGlobalCapture();
      s.celPotwora=null;s.zatrzymajRuch();s.sterowanieReczne=false;
      s.player?.setVelocity(0,0);s.player?.anims.stop();
    }else{
      k.enabled=true;k.enableGlobalCapture();
    }
  }
  releaseTyping(){
    // Po Enterze, Esc oraz kliknięciu Wyślij klawiatura wraca do gry.
    this.input.blur();
    if(this.scene.chatTyping)this.setTyping(false);
    const canvas=this.scene.game.canvas;
    canvas.tabIndex=-1;
    canvas.focus({preventScroll:true});
  }
  send(){
    const body=this.input.value.trim();
    if(body){
      if(this.scene.multiplayerMode){
        if(this.scene.onlineScene?.chat(body,this.channel))this.input.value='';
      }else{
        this.addMessage(this.scene.postacGracza.nickname,body,this.channel);
        this.input.value='';
      }
    }
    this.releaseTyping();
  }
  setLoggedIn(loggedIn){if(this.logoutButton)this.logoutButton.style.display=loggedIn?'block':'none';}
  setMultiplayerStatus(text){if(this.title&&this.title.textContent!==text)this.title.textContent=text;}
  // Punkt integracji z transportem multiplayer: addMessage(nick, text, channel).
  addMessage(nick,body,channel='Ogólny'){
    this.history.push({nick,body,channel,sentAt:Date.now()});
    if(this.history.length>250)this.history.shift();
    this.render(true);
  }
  setChatMap(key){
    if(this.transcript?.setMap(key))this.render(true);
  }
  replaceServerHistory(packet){
    if(this.transcript?.replace(packet))this.render(true);
  }
  addServerMessage(m){
    if(this.transcript?.add(m))this.render(true);
  }
  render(follow=false){
    for(const [name,b] of this.buttons){
      const active=name===this.channel;
      b.style.background=active?'var(--ardea-active)':'var(--ardea-button)';b.setAttribute('aria-pressed',String(active));
    }
    const scrollTop=this.messages.scrollTop;
    this.messages.replaceChildren();
    const rows=this.transcript?[...this.history,...this.transcript.messages()].sort((a,b)=>a.sentAt-b.sentAt||(a.id??0)-(b.id??0)):this.history;
    for(const row of rows){
      if(row.channel!=='System' && this.channel!=='Ogólny' && row.channel!==this.channel)continue;
      const line=document.createElement('div');
      line.style.marginBottom='4px';
      const n=document.createElement('strong');
      n.style.color=row.channel==='System'?'var(--ardea-accent)':'var(--ardea-text)';
      n.textContent=(row.channel==='System'?'': '['+row.channel+'] ')+row.nick+': ';
      if(row.id!=null){
        const time=document.createElement('span');
        time.style.cssText='opacity:.65;font-size:10px;margin-right:4px;';
        time.textContent=new Date(row.sentAt).toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'});
        line.append(time);
      }
      line.append(n,document.createTextNode(row.body));
      this.messages.append(line);
    }
    this.messages.scrollTop=follow?this.messages.scrollHeight:scrollTop;
  }
  ustawWidocznosc(){
    const s=this.scene;
    const modal=s.dialogOpen?'dialog':s.journalOpen?'dziennik':s.ustawieniaOtwarte?'ustawienia':null;
    const hidden=Boolean(modal && s.geometriaOkna?.(modal).overlap);
    const visibility=hidden?'hidden':'visible';
    if(this.chat.style.visibility!==visibility){
      if(hidden && s.chatTyping)this.releaseTyping();
      this.chat.style.visibility=visibility;
    }
  }
  sync(){
    const canvas=this.scene.game.canvas.getBoundingClientRect();
    const parent=this.game.getBoundingClientRect();
    const map=this.scene.cameras.main;
    const size=this.scene.scale?.gameSize;
    const width=size?.width??LAYOUT.width,height=size?.height??LAYOUT.height;
    const pc=this.scene.kameraPostaci;
    if(canvas.width<=0||canvas.height<=0||!pc)return;
    const scale=pc.zoom;
    const key=[canvas.left-parent.left,canvas.top-parent.top,canvas.width,canvas.height,
      width,height,map.x,map.width,pc.y,scale,this.scene.statystykiRozwiniete].join(':');
    this.ustawWidocznosc();
    if(key===this.lastGeometry)return;
    this.lastGeometry=key;
    this.root.style.left=(canvas.left-parent.left)+'px';
    this.root.style.top=(canvas.top-parent.top)+'px';
    this.root.style.width=width+'px';
    this.root.style.height=height+'px';
    this.root.style.transform='scale('+(canvas.width/width)+','+(canvas.height/height)+')';
    this.chat.style.height=(height-LAYOUT.chatTop-6)+'px';
    this.mapFrame.style.height=height+'px';
    this.chat.style.left=10*scale+'px';
    this.chat.style.top=pc.y+LAYOUT.chatTop*scale+'px';
    this.chat.style.transform='scale('+scale+')';
    // Phaser rysuje rozwinięcie pod DOM czatu: wycinamy tylko zasłoniętą część.
    const cut=Math.min(height-LAYOUT.chatTop-6, Math.max(0,LAYOUT.statsEnd+LAYOUT.extraRow*LAYOUT.extraCount-LAYOUT.chatTop));
    this.chat.style.clipPath=this.scene.statystykiRozwiniete?'polygon(126px 0,100% 0,100% 100%,0 100%,0 '+cut+'px,126px '+cut+'px)':'none';
    this.mapFrame.style.left=map.x+'px';
    this.mapFrame.style.width=map.width+'px';
  }
  setCombat(active){
    this.inCombat=active;this.sync();
  }
  destroy(){
    clearInterval(this.historyTimer);
    if(this.pendingSync!=null)window.cancelAnimationFrame(this.pendingSync);
    this.observer.disconnect();
    this.scene.scale.off('resize',this.syncHandler);
    window.removeEventListener('resize',this.syncHandler);
    document.removeEventListener('fullscreenchange',this.syncHandler);
    window.removeEventListener('keydown',this.keyHandler,true);
    window.removeEventListener('keyup',this.keyHandler,true);
    this.root.remove();
  }
}
