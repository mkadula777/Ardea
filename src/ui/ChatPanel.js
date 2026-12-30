// Stały czat HTML w obrębie canvasu. Funkcjonalny lokalnie, bez połączenia z serwerem.
export default class ChatPanel {
  constructor(scene) {
    this.scene = scene;
    this.channel = 'Ogólny';
    this.channels = ['Ogólny','Lokalny','Grupa','Klan','Prywatny'];
    this.history = [];
    this.game = scene.game.canvas.parentElement;
    this.game.style.position = 'relative';
    const node = (tag, cls, label) => {
      const o = document.createElement(tag);
      if (cls) o.className=cls;
      if (label!=null) o.textContent=label;
      return o;
    };
    this.root=node('div','ardea-overlay');
    this.root.style.cssText='position:absolute;width:1280px;height:720px;transform-origin:top left;pointer-events:none;z-index:10;';
    this.mapFrame=node('div','ardea-map-frame');
    this.mapFrame.style.cssText='position:absolute;top:3px;height:714px;box-sizing:border-box;border:2px solid #b9956c;pointer-events:none;';
    this.frame=node('div','ardea-outer-frame');
    this.frame.style.cssText='position:absolute;inset:-10px;box-sizing:border-box;border:10px solid #49301f;box-shadow:inset 0 0 0 1px #b9956c;pointer-events:none;z-index:2;';
    this.chat=node('section','ardea-chat');
    this.chat.setAttribute('aria-label','Czat gry');
    this.chat.style.cssText='position:absolute;right:5px;bottom:5px;width:195px;height:283px;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;padding:6px;border:2px solid #b9956c;background:#241b14;color:#f1ddba;font:12px Georgia,serif;pointer-events:auto;';
    const title=node('div','', 'CZAT');
    title.style.cssText='text-align:center;font-size:15px;font-weight:bold;color:#ffe4ae;';
    this.tabs=node('div','');
    this.tabs.style.cssText='display:flex;flex-wrap:wrap;gap:3px;';
    this.buttons=new Map();
    for(const channel of this.channels){
      const b=node('button','',channel);
      b.type='button';
      b.style.cssText='flex:1 0 auto;padding:3px 4px;font:11px Georgia,serif;cursor:pointer;color:#f1ddba;background:#493628;border:1px solid #92704c;';
      b.addEventListener('click',()=>{this.channel=channel;this.render(true);this.releaseTyping();});
      this.buttons.set(channel,b);this.tabs.append(b);
    }
    this.messages=node('div','');
    this.messages.setAttribute('role','log');
    this.messages.setAttribute('aria-live','polite');
    this.messages.style.cssText='flex:1;min-height:0;overflow-y:auto;overflow-wrap:anywhere;line-height:1.35;padding:3px;background:#1a1510;border:1px solid #6b543b;scrollbar-color:#987044 #251b13;';
    const form=node('form','');
    form.style.cssText='display:flex;gap:3px;min-width:0;margin:0;';
    this.input=node('input','');
    this.input.type='text';this.input.maxLength=200;
    this.input.autocomplete='off';this.input.placeholder='Napisz…';
    this.input.setAttribute('aria-label','Wiadomość czatu');
    this.input.style.cssText='width:0;flex:1;min-width:0;box-sizing:border-box;padding:5px 4px;font:12px Arial,sans-serif;background:#3d2c20;color:#fff4dc;border:1px solid #b9956c;outline-color:#e6c58e;';
    const send=node('button','','Wyślij');send.type='submit';
    send.style.cssText='padding:3px 5px;font:11px Georgia,serif;color:#fff0bd;background:#765638;border:1px solid #b9956c;cursor:pointer;';
    form.append(this.input,send);
    this.chat.append(title,this.tabs,this.messages,form);
    this.root.append(this.mapFrame,this.chat,this.frame);this.game.append(this.root);
    this.addMessage('System','Czat testowy — bez połączenia z serwerem.','System');
    form.addEventListener('submit',e=>{e.preventDefault();this.send();});
    this.input.addEventListener('focus',()=>this.setTyping(true));
    this.input.addEventListener('blur',()=>this.setTyping(false));
    ['pointerdown','pointerup','mousedown','mouseup','click','wheel'].forEach(name=>
      this.chat.addEventListener(name,e=>e.stopPropagation()));
    this.keyHandler=e=>{
      if(e.isComposing)return;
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
    this.syncHandler=()=>this.sync();
    scene.scale.on('resize',this.syncHandler);
    window.addEventListener('resize',this.syncHandler);
    document.addEventListener('fullscreenchange',this.syncHandler);
    this.observer=new ResizeObserver(this.syncHandler);
    this.observer.observe(scene.game.canvas);
    this.observer.observe(this.game);
    this.sync();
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
      this.addMessage(this.scene.postacGracza.nickname,body,this.channel);
      this.input.value='';
    }
    this.releaseTyping();
  }
  // Punkt integracji z przyszłym transportem multiplayer: addMessage(nick, text, channel).
  addMessage(nick,body,channel='Ogólny'){
    this.history.push({nick,body,channel});
    if(this.history.length>250)this.history.shift();
    this.render(true);
  }
  render(follow=false){
    for(const [name,b] of this.buttons){
      const active=name===this.channel;
      b.style.background=active?'#987044':'#493628';b.setAttribute('aria-pressed',String(active));
    }
    this.messages.replaceChildren();
    for(const row of this.history){
      if(row.channel!=='System' && this.channel!=='Ogólny' && row.channel!==this.channel)continue;
      const line=document.createElement('div');
      line.style.marginBottom='4px';
      const n=document.createElement('strong');
      n.style.color=row.channel==='System'?'#d9b477':'#a9d68e';
      n.textContent=(row.channel==='System'?'': '['+row.channel+'] ')+row.nick+': ';
      line.append(n,document.createTextNode(row.body));
      this.messages.append(line);
    }
    if(follow)this.messages.scrollTop=this.messages.scrollHeight;
  }
  sync(){
    const canvas=this.scene.game.canvas.getBoundingClientRect();
    const parent=this.game.getBoundingClientRect();
    this.root.style.left=(canvas.left-parent.left)+'px';
    this.root.style.top=(canvas.top-parent.top)+'px';
    this.root.style.transform='scale('+(canvas.width/1280)+','+(canvas.height/720)+')';
    const map=this.scene.cameras.main;
    const right=1280-map.x-map.width;
    this.chat.style.width=Math.max(100,right-7)+'px';
    this.mapFrame.style.left=map.x+'px';
    this.mapFrame.style.width=(this.inCombat?1280-map.x-4:map.width)+'px';
  }
  setCombat(active){
    this.inCombat=active;this.sync();
  }
  destroy(){
    this.observer.disconnect();
    this.scene.scale.off('resize',this.syncHandler);
    window.removeEventListener('resize',this.syncHandler);
    document.removeEventListener('fullscreenchange',this.syncHandler);
    window.removeEventListener('keydown',this.keyHandler,true);
    window.removeEventListener('keyup',this.keyHandler,true);
    this.root.remove();
  }
}
