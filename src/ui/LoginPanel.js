import {PROFESSIONS} from '../player/PlayerStats.js';
import {normalizeLogin,normalizeNickname} from '../multiplayer/AuthProtocol.js';

// Ekran dostępny tylko w trybie multiplayer. Nie przechowuje hasła ani
// tokenów w localStorage, a przy zamknięciu wraca kontrola klawiatury.
export default class LoginPanel{
  constructor(scene,onSubmit){
    this.scene=scene;this.onSubmit=onSubmit;this.mode='login';this.connected=false;this.pending=false;this.isOpen=true;
    const node=(tag,style,text)=>{
      const el=document.createElement(tag);if(style)el.style.cssText=style;if(text!=null)el.textContent=text;return el;
    };
    this.root=node('div','position:absolute;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;overflow:auto;box-sizing:border-box;padding:16px;background:radial-gradient(ellipse at 50% 30%,#364035,#171c19 72%);font:14px Arial,sans-serif;color:#f1e4c4;pointer-events:auto;');
    const card=node('section','box-sizing:border-box;width:min(410px,100%);max-height:100%;overflow:auto;padding:24px 28px;border:1px solid #aa9564;background:#242821;box-shadow:0 12px 40px #0009,inset 0 0 0 4px #343b2e;border-radius:4px;');
    const heading=node('h1','margin:0 0 4px;text-align:center;letter-spacing:5px;font:700 35px Georgia,serif;color:#e5c992;','ARDEA');
    heading.style.letterSpacing='5px';
    const subtitle=node('p','margin:0 0 20px;text-align:center;color:#b5b6a1;font-size:12px;','Wejdź do świata gry');
    const tabs=node('div','display:flex;gap:8px;margin-bottom:16px;');
    const buttonCSS='cursor:pointer;box-sizing:border-box;padding:9px 12px;border:1px solid #897a55;border-radius:3px;color:#f8e9c9;font:600 14px Arial,sans-serif;background:#3a4434;';
    this.loginTab=node('button',buttonCSS+'flex:1;','Zaloguj się');
    this.registerTab=node('button',buttonCSS+'flex:1;','Załóż konto');
    this.loginTab.type=this.registerTab.type='button';
    this.loginTab.addEventListener('click',()=>this.setMode('login'));
    this.registerTab.addEventListener('click',()=>this.setMode('register'));
    tabs.append(this.loginTab,this.registerTab);
    this.form=node('form','display:flex;flex-direction:column;gap:12px;margin:0;');
    const inputCSS='width:100%;box-sizing:border-box;margin-top:5px;padding:9px 10px;border:1px solid #77755c;border-radius:3px;background:#171c18;color:#f1e4c4;font:15px Arial,sans-serif;outline-color:#c3ab73;';
    const field=(title,type,name,autocomplete,min,max)=>{
      const label=node('label','display:block;color:#dbdac6;font-size:12px;',title);
      const input=node('input',inputCSS);
      input.name=name;input.type=type;input.autocomplete=autocomplete;input.minLength=min;input.maxLength=max;input.required=true;
      label.append(input);return {label,input};
    };
    const login=field('Login','text','username','username',3,24);
    login.input.pattern='[A-Za-z0-9_]{3,24}';login.input.spellcheck=false;login.input.placeholder='np. gracz01';
    const password=field('Hasło','password','password','current-password',8,128);
    password.input.placeholder='Minimum 8 znaków';
    this.login=login.input;this.password=password.input;
    const nickname=field('Nick postaci','text','nickname','off',3,24);
    this.nickname=nickname.input;this.nickname.placeholder='np. Evan Lestrange';
    const professionLabel=node('label','display:block;color:#dbdac6;font-size:12px;','Profesja');
    this.profession=node('select',inputCSS);
    for(const [id,p] of Object.entries(PROFESSIONS)){const option=node('option','',p.name);option.value=id;this.profession.append(option);}
    professionLabel.append(this.profession);
    this.creation=node('div','display:flex;flex-direction:column;gap:12px;');
    this.creation.append(nickname.label,professionLabel);
    this.submit=node('button',buttonCSS+'background:#806239;border-color:#c8b787;margin-top:4px;padding:12px;','Zaloguj się');
    this.submit.type='submit';
    this.status=node('div','min-height:18px;font-size:12px;line-height:1.45;color:#d9c9a7;','Łączenie z serwerem…');
    this.status.setAttribute('role','status');this.status.setAttribute('aria-live','polite');
    this.retry=node('button',buttonCSS+'display:none;','Połącz ponownie');
    this.retry.type='button';this.retry.addEventListener('click',()=>window.location.reload());
    this.form.append(login.label,password.label,this.creation,this.submit,this.status,this.retry);
    this.form.addEventListener('submit',e=>{e.preventDefault();this.send();});
    card.append(heading,subtitle,tabs,this.form);this.root.append(card);
    scene.game.canvas.parentElement.append(this.root);
    const keyboard=scene.input.keyboard;
    keyboard?.resetKeys();if(keyboard){keyboard.enabled=false;keyboard.disableGlobalCapture();}
    for(const event of ['pointerdown','pointerup','mousedown','mouseup','click','wheel','keydown','keyup'])this.root.addEventListener(event,e=>e.stopPropagation());
    this.setMode('login');
  }
  setMode(mode){
    if(this.pending)return;
    this.mode=mode;const registering=mode==='register';
    this.creation.style.display=registering?'flex':'none';
    this.nickname.required=registering;this.nickname.disabled=!registering;
    this.profession.disabled=!registering;
    this.password.autocomplete=registering?'new-password':'current-password';
    this.password.value='';
    this.loginTab.style.background=registering?'#3a4434':'#665037';
    this.registerTab.style.background=registering?'#665037':'#3a4434';
    this.loginTab.setAttribute('aria-pressed',String(!registering));this.registerTab.setAttribute('aria-pressed',String(registering));
    this.submit.textContent=registering?'Utwórz konto i postać':'Zaloguj się';
    if(this.connected)this.status.textContent='';
    this.refresh();
  }
  refresh(){
    this.submit.disabled=!this.connected||this.pending;this.submit.style.opacity=this.submit.disabled?'.55':'1';
    this.loginTab.disabled=this.registerTab.disabled=this.pending;
  }
  authRequired(){
    this.connected=true;this.pending=false;this.retry.style.display='none';this.status.textContent='';this.refresh();
  }
  error(message){
    this.pending=false;this.status.textContent=message;this.status.style.color='#f1ba9c';this.refresh();
  }
  disconnected(message){
    this.isOpen=true;this.root.style.display='flex';
    this.connected=false;this.pending=false;this.password.value='';
    this.retry.style.display='block';this.error(message);
    const keyboard=this.scene.input.keyboard;keyboard?.resetKeys();if(keyboard){keyboard.enabled=false;keyboard.disableGlobalCapture();}
  }
  send(){
    if(!this.connected||this.pending)return;
    const login=normalizeLogin(this.login.value),password=this.password.value;
    const nickname=normalizeNickname(this.nickname.value);
    if(!login||password.length<8||password.length>128||(this.mode==='register'&&!nickname)){
      this.error('Sprawdź login, hasło i nick postaci.');return;
    }
    const command={type:this.mode,login,password};
    if(this.mode==='register')Object.assign(command,{nickname,profession:this.profession.value});
    this.pending=true;this.status.style.color='#d9c9a7';this.status.textContent='Łączenie z kontem…';this.refresh();
    if(!this.onSubmit(command))this.error('Brak połączenia z serwerem.');
    this.password.value='';
  }
  hide(){
    if(!this.isOpen)return;
    this.isOpen=false;this.pending=false;this.password.value='';this.root.style.display='none';
    const keyboard=this.scene.input.keyboard;keyboard?.resetKeys();if(keyboard){keyboard.enabled=true;keyboard.enableGlobalCapture();}
    this.scene.game.canvas.tabIndex=-1;this.scene.game.canvas.focus({preventScroll:true});
  }
  destroy(){this.password.value='';this.root.remove();}
}
