import {SKIN} from './WindowSkin.js';
import {DockablePanel} from './DockablePanel.js';
import {hudIcon} from './HUDIcons.js';
import {normalizeNickname} from '../multiplayer/AuthProtocol.js';
import {locationBox} from './HUDLocation.js';
const node=(tag,style='',text)=>{const n=document.createElement(tag);n.style.cssText=style;if(text!=null)n.textContent=text;return n;};
const btn=(text,action,style='')=>{
  const b=node('button','font:12px Arial;color:var(--ardea-text);background:var(--ardea-button);padding:6px 9px;cursor:pointer;'+SKIN.button+style,text);
  b.type='button';b.addEventListener('click',action);return b;
};
const base='box-sizing:border-box;position:absolute;pointer-events:auto;font:13px Arial,sans-serif;color:var(--ardea-text);'+SKIN.surface+SKIN.window;
const rowStyle='display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 0;border-bottom:1px solid var(--ardea-slotBorder);';
const iconBtn=(icon,title,action)=>{
  const b=btn('',action,'width:29px;height:29px;padding:4px;display:grid;place-items:center;flex:none;');
  const img=hudIcon(icon);img.style.width='19px';img.style.height='19px';b.append(img);b.title=title;b.setAttribute('aria-label',title);return b;
};
const portrait=(scene,f,small=false)=>{
  const pw=small?30:36,ph=small?38:45;
  const c=node('canvas','flex:none;width:'+pw+'px;height:'+ph+'px;background:var(--ardea-inset);image-rendering:pixelated;'+SKIN.inset);
  c.width=pw;c.height=ph;const ctx=c.getContext?.('2d');
  if(ctx){try{const frame=scene.textures.get(f.appearance?.texture??'hero').get(f.appearance?.frame??0);
    const w=frame.cutWidth,h=frame.cutHeight,k=Math.min((pw-4)/w,(ph-4)/h);
    ctx.imageSmoothingEnabled=false;ctx.drawImage(frame.source.image,frame.cutX,frame.cutY,w,h,(pw-w*k)/2,(ph-h*k)/2,w*k,h*k);
  }catch{}}
  c.setAttribute('aria-label','Wygląd postaci '+f.nickname);return c;
};
const stopEvents=n=>{for(const ev of ['pointerdown','pointerup','mousedown','mouseup','click','wheel','contextmenu'])n.addEventListener(ev,e=>e.stopPropagation());};
export const PARTY_PRIVACY_LABELS={all:'Od wszystkich',friends:'Tylko kamraci',none:'Zablokowane'};
export default class PartyPanel{
  constructor(scene,root,send){
    this.scene=scene;this.send=send;this.data={party:null,invite:null,privacy:'all',friends:[]};this.nearby=[];this.selfId=null;this.signature='';this.kind=null;this.inviteDeadlines=new Map();this.respondedTokens=new Set();
    this.panel=node('section',base+'display:none;width:230px;max-height:450px;overflow:auto;padding:10px;z-index:7;');
    this.panel.setAttribute('aria-label','Drużyna');
    const groupHead=node('div','display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--ardea-border);padding-bottom:5px;');
    this.groupTitle=node('strong','flex:1;font:700 17px Georgia,serif;color:var(--ardea-accent);','Drużyna');
    const pin=iconBtn('pin','Przypnij drużynę',()=>{});pin.style.width='24px';pin.style.height='24px';
    groupHead.append(this.groupTitle,pin,btn('×',()=>this.close(),'padding:2px 7px;'));
    this.groupBody=node('div','');this.panel.append(groupHead,this.groupBody);
    this.dock=new DockablePanel({root,panel:this.panel,handle:this.groupTitle,pin,key:'ardea.ui.dock.party.v1',getMap:()=>scene.cameras.main,anchor:m=>({x:m.x+67,y:locationBox(m).y+locationBox(m).height+5})});
    this.contactsPanel=node('section',base+'display:none;flex-direction:column;width:450px;height:535px;max-height:535px;padding:12px;z-index:10;overflow:hidden;');
    this.contactsPanel.setAttribute('aria-label','Kamraci i wrogowie');this.contactTab='friends';
    const contactHead=node('div','display:flex;align-items:center;justify-content:space-between;flex:none;margin-bottom:8px;padding-bottom:5px;'+SKIN.separator+'');
    contactHead.append(node('strong','font:700 19px Georgia,serif;color:var(--ardea-accent);','Znajomi'),btn('×',()=>this.close(),'padding:2px 8px;'));
    this.contactTabs=node('div','display:flex;gap:5px;flex:none;');this.tabButtons={};
    for(const [key,label,color] of [['friends','Kamraci','var(--ardea-blue)'],['enemies','Wrogowie','var(--ardea-damage)']]){
      const b=btn(label,()=>{if(this.contactTab!==key){this.contactTab=key;this.contactRows.scrollTop=0;this.contactNick.value='';this.contactFeedback.textContent='';this.renderContacts();}},'flex:1;color:'+color+';font-weight:bold;');this.tabButtons[key]=b;this.contactTabs.append(b);
    }
    this.contactRows=node('div','margin:5px 0 7px;flex:1;min-height:0;overflow-y:auto;scrollbar-gutter:stable;scrollbar-color:var(--ardea-border) var(--ardea-inset);padding:0 5px;background:var(--ardea-inset);'+SKIN.inset+'');
    this.contactRows.setAttribute('role','list');
    this.contactForm=node('form','display:flex;gap:5px;flex:none;align-items:center;border-top:1px solid var(--ardea-slotBorder);padding-top:7px;');
    this.contactNick=node('input','flex:1;min-width:0;height:30px;box-sizing:border-box;padding:5px 8px;background:var(--ardea-inset);color:var(--ardea-text);font:13px Arial;'+SKIN.inset+'');
    this.contactNick.type='text';this.contactNick.maxLength=24;this.contactNick.autocomplete='off';this.contactNick.placeholder='Nick kamrata';this.contactNick.setAttribute('aria-label','Nick postaci do dodania');
    this.contactSubmit=btn('Zaproś',e=>{e.preventDefault();this.submitContact();},'height:30px;flex:none;font-weight:bold;');this.contactSubmit.type='submit';
    this.contactForm.append(this.contactNick,this.contactSubmit);
    this.contactForm.addEventListener('submit',e=>{e.preventDefault();this.submitContact();});
    this.contactNick.addEventListener('focus',()=>{this.scene.chatPanel?.setTyping?.(true);});
    this.contactNick.addEventListener('blur',()=>{this.scene.chatPanel?.setTyping?.(false);});
    this.contactFeedback=node('div','flex:none;min-height:16px;max-height:30px;font:11px Arial;color:var(--ardea-muted);margin-top:3px;overflow-wrap:anywhere;');
    this.contactFeedback.setAttribute('aria-live','polite');
    this.contactsPanel.append(contactHead,this.contactTabs,this.contactRows,this.contactForm,this.contactFeedback);
    this.menu=node('section',base+'display:none;min-width:170px;padding:8px;z-index:12;');
    this.popup=node('section',base+'display:none;width:280px;padding:14px;z-index:25;text-align:center;');
    this.popup.setAttribute('role','dialog');this.popup.setAttribute('aria-label','Zaproszenie do drużyny');
    this.inviteText=node('div','font-size:13px;line-height:1.35;','Czy chcesz dołączyć do drużyny gracza');
    this.inviteNick=node('strong','display:block;color:var(--ardea-accent);font:700 19px Georgia,serif;margin:6px 0 11px;overflow-wrap:anywhere;');
    const actions=node('div','display:flex;gap:8px;');
    this.yes=btn('✓ TAK',()=>this.respond(true),'flex:1;color:#fff4ed;background:#386b35;border-color:#62965a;font-weight:bold;');
    this.no=btn('✗ NIE',()=>this.respond(false),'flex:1;color:#fff4ed;background:#8b3434;border-color:#bd6363;font-weight:bold;');
    actions.append(this.yes,this.no);
    this.timerLabel=node('div','font-size:11px;color:var(--ardea-muted);margin:8px 0 4px;');
    const bar=node('div','height:4px;background:#64513d;border-radius:3px;overflow:hidden;');
    this.timerBar=node('div','height:100%;background:#d3b16c;width:100%;');bar.append(this.timerBar);
    this.popup.append(this.inviteText,this.inviteNick,actions,this.timerLabel,bar);
    for(const n of [this.panel,this.contactsPanel,this.menu,this.popup]){stopEvents(n);root.append(n);}
    this.keyHandler=e=>{if(e.key==='Escape'&&(this.kind||this.menu.style.display!=='none')){this.close();this.closeMenu();}};
    window.addEventListener('keydown',this.keyHandler,true);
  }
  update(data,nearby,selfId){
    this.data=data??{party:null,invite:null,privacy:'all',friends:[]};this.nearby=nearby??[];this.selfId=selfId;
    if(this.menuTarget&&!this.nearby.some(p=>p.id===this.menuTarget))this.closeMenu();
    const invitations=[this.data.invite,this.data.friendInvite].filter(Boolean),tokens=new Set(invitations.map(i=>i.token));
    for(const i of invitations)this.inviteDeadlines.set(i.token,performance.now()+Math.max(0,i.remainingMs??30000));
    for(const token of this.inviteDeadlines.keys())if(!tokens.has(token))this.inviteDeadlines.delete(token);
    for(const token of this.respondedTokens)if(!tokens.has(token))this.respondedTokens.delete(token);
    const sig=JSON.stringify([this.data.party,this.data.friends,this.data.enemies,this.data.privacy,selfId,this.nearby.find(p=>p.id===selfId)?.mapKey]);
    if(sig!==this.signature){this.signature=sig;if(this.kind)this.render();}
    const label='Zaproszenia: '+PARTY_PRIVACY_LABELS[this.data.privacy??'all'];
    if(this.scene.partyPrivacyLabel&&this.scene.partyPrivacyLabel.text!==label)this.scene.partyPrivacyLabel.setText(label);
    this.tick();
  }
  tick(){
    const map=this.scene.cameras.main;
    const queue=[['party',this.data.invite],['friend',this.data.friendInvite]];
    const valid=([kind,i])=>i&&!this.respondedTokens.has(i.token)&&(this.inviteDeadlines.get(i.token)??0)>performance.now();
    const selected=queue.find(x=>valid(x)&&x[1].token===this.activeInvite?.token)??queue.find(valid);
    this.activeInvite=selected?{kind:selected[0],...selected[1]}:null;
    const invite=this.activeInvite;
    this.panel.style.maxWidth=Math.max(100,map.width-10)+'px';
    this.panel.style.maxHeight=Math.min(450,map.height-8)+'px';this.dock.layout();
    this.contactsPanel.style.maxWidth=Math.max(100,map.width-16)+'px';
    this.contactsPanel.style.maxHeight=Math.min(535,map.height-16)+'px';
    this.contactsPanel.style.left=map.x+map.width/2+'px';this.contactsPanel.style.top=map.y+map.height/2+'px';this.contactsPanel.style.transform='translate(-50%,-50%)';
    this.popup.style.left=map.x+map.width/2+'px';this.popup.style.top=map.y+map.height/2+'px';this.popup.style.transform='translate(-50%,-50%)';
    const ms=Math.max(0,(this.inviteDeadlines.get(invite?.token)??0)-performance.now());
    const show=!!(this.selfId&&invite&&ms>0&&!this.scene.combatPanel&&!this.scene.authPanel?.isOpen);
    this.popup.style.display=show?'block':'none';
    if(show){
      this.inviteText.textContent=invite.kind==='friend'?'Czy chcesz dodać do kamratów gracza':'Czy chcesz dołączyć do drużyny gracza';
      this.popup.setAttribute('aria-label',invite.kind==='friend'?'Zaproszenie do kamratów':'Zaproszenie do drużyny');
      this.inviteNick.textContent=invite.nickname;
      this.timerLabel.textContent='Pozostało '+Math.ceil(ms/1000)+' s';this.timerBar.style.width=Math.min(100,ms/300)+'%';
    }
  }
  respond(accept){
    const i=this.activeInvite;if(!i||this.respondedTokens.has(i.token)||(this.inviteDeadlines.get(i.token)??0)<=performance.now())return;
    if(this.send({type:i.kind==='friend'?'friendRespond':'partyRespond',token:i.token,accept})){this.respondedTokens.add(i.token);this.popup.style.display='none';this.scene.game.canvas.focus({preventScroll:true});}
  }
  submitContact(){
    const nickname=normalizeNickname(this.contactNick.value);
    if(!nickname){this.contactFeedback.style.color='var(--ardea-damage)';this.contactFeedback.textContent='Wpisz poprawny nick (3–24 znaki).';return;}
    const type=this.contactTab==='friends'?'friendAddByNick':'enemyAddByNick';
    if(this.send({type,nickname})){
      this.pendingContact={type,nickname};this.contactFeedback.style.color='#d9c9ae';this.contactFeedback.textContent='Wysyłanie…';
    }else{this.contactFeedback.style.color='var(--ardea-damage)';this.contactFeedback.textContent='Brak połączenia.';}
  }
  contactResult(result){
    if(this.pendingContact&&this.pendingContact.type===result.action){
      if(result.ok&&normalizeNickname(this.contactNick.value)===this.pendingContact.nickname)this.contactNick.value='';
      this.pendingContact=null;
    }
    this.contactFeedback.style.color=result.ok?'var(--ardea-positive)':'var(--ardea-damage)';this.contactFeedback.textContent=result.message;
  }
  toggle(kind='party'){if(this.kind===kind)this.close();else this.open(kind);}
  open(kind='party'){
    const s=this.scene;if(!this.selfId||s.combatPanel||s.skillPanelOpen||s.worldMapOpen||s.dialogOpen||s.journalOpen||s.ustawieniaOtwarte)return;
    this.kind=kind;this.closeMenu();this.panel.style.display=kind==='party'?'block':'none';this.contactsPanel.style.display=kind==='friends'?'flex':'none';this.render();this.tick();
  }
  close(){this.contactNick.blur?.();this.kind=null;this.scene.partyPanelOpen=false;this.panel.style.display='none';this.contactsPanel.style.display='none';this.closeMenu();}
  closeMenu(){this.menu.style.display='none';this.menuTarget=null;}
  openPlayer(p,x,y){
    if(!p||p.id===this.selfId)return;
    this.menuTarget=p.id;this.menu.replaceChildren(node('strong','display:block;color:#f0ca7d;margin-bottom:6px;overflow-wrap:anywhere;',p.nickname));
    const party=this.data.party;
    const mode=this.scene.onlineScene?.mapZone?.mode;
    if(mode&&mode!=='safe'&&!party?.members.some(m=>m.id===p.id)){
      const attack=btn('Atakuj (X)',()=>{this.scene.onlineScene?.engagePlayer(p.id);this.closeMenu();this.scene.game.canvas.focus({preventScroll:true});},'width:100%;margin-bottom:4px;color:#ffe1d8;background:#743c35;border-color:#c77c6d;font-weight:bold;');
      this.menu.append(attack);
    }
    const canInvite=(!party||party.leader===this.selfId&&party.members.length<6)&&!party?.members.some(m=>m.id===p.id);
    if(canInvite)this.menu.append(btn('Zaproś do grupy',()=>{this.send({type:'partyInvite',targetId:p.id});this.closeMenu();},'width:100%;margin-bottom:4px;'));
    const friend=this.data.friends?.some(f=>f.id===p.id&&f.confirmed===true);
    const enemy=this.data.enemies?.some(f=>f.id===p.id);
    this.menu.append(btn(friend?'Usuń z kamratów':'Zaproś do kamratów',()=>{this.send({type:friend?'friendRemove':'friendAdd',targetId:p.id});this.closeMenu();},'width:100%;margin-bottom:4px;color:var(--ardea-blue);'));
    this.menu.append(btn(enemy?'Usuń z wrogów':'Dodaj do wrogów',()=>{this.send({type:enemy?'enemyRemove':'enemyAdd',targetId:p.id});this.closeMenu();},'width:100%;color:var(--ardea-damage);'));
    const map=this.scene.cameras.main;
    this.menu.style.left=Math.max(map.x+65,Math.min(x+8,map.x+map.width-190))+'px';
    this.menu.style.display='block';
    this.menu.style.top=Math.max(map.y+4,Math.min(y+8,map.y+map.height-this.menu.offsetHeight-4))+'px';
  }
  cyclePrivacy(){const modes=['all','friends','none'];return this.send({type:'partyPrivacy',mode:modes[(modes.indexOf(this.data.privacy)+1)%3]});}
  renderContacts(){
    const friends=this.data.friends??[],enemies=this.data.enemies??[],isFriend=this.contactTab==='friends',list=isFriend?friends:enemies;
    for(const [key,items] of [['friends',friends],['enemies',enemies]]){
      const b=this.tabButtons[key],active=this.contactTab===key;b.textContent=(key==='friends'?'Kamraci':'Wrogowie')+' ('+items.length+')';
      b.style.borderColor=active?(key==='friends'?'var(--ardea-blue)':'var(--ardea-damage)'):'#9a8059';b.setAttribute('aria-pressed',String(active));
    }
    this.contactNick.placeholder=isFriend?'Nick kamrata':'Nick wroga';
    this.contactSubmit.textContent=isFriend?'Zaproś':'Dodaj';
    this.contactSubmit.style.borderColor=isFriend?'var(--ardea-blue)':'var(--ardea-damage)';
    const scroll=this.contactRows.scrollTop;
    this.contactRows.replaceChildren();
    if(!list.length)this.contactRows.append(node('p','color:var(--ardea-muted);margin:13px 0;','Wpisz nick poniżej lub kliknij gracza na mapie.'));
    for(const f of [...list].sort((a,b)=>Number(b.online)-Number(a.online)||a.nickname.localeCompare(b.nickname,'pl'))){
      const r=node('div',rowStyle+'gap:8px;box-sizing:border-box;height:58px;padding:5px 0;');r.setAttribute('role','listitem');r.append(portrait(this.scene,f));
      const info=node('div','flex:1;min-width:0;');
      const name=node('strong','display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:'+(isFriend?'var(--ardea-blue)':'var(--ardea-damage)')+';',f.nickname+(f.level?' ('+f.level+')':''));name.title=name.textContent;info.append(name);
      const awaiting=isFriend&&f.confirmed!==true;
      info.append(node('div','font-size:11px;color:'+(awaiting?'#d9b16c':f.online?'var(--ardea-positive)':'#a9a197')+';',awaiting?'Wymaga zgody':f.online?'● Online':'○ Offline'));
      if(isFriend&&f.online&&f.location){const loc=node('div','font-size:11px;color:#d9c9ae;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;',f.location.text);loc.title=f.location.text;info.append(loc);}
      r.append(info);
      if(awaiting){
        r.append(btn('Zaproś',()=>this.send({type:'friendAdd',targetId:f.id}),'padding:5px 8px;flex:none;'));
      }else if(isFriend){
        const msg=iconBtn('mail','Napisz prywatnie do '+f.nickname,()=>{this.close();this.scene.chatPanel?.openPrivate?.(f.id,f.nickname);});
        msg.disabled=!f.online;msg.style.opacity=msg.disabled?'.4':'1';
        const party=this.data.party,me=this.nearby.find(p=>p.id===this.selfId);
        const invite=iconBtn('party','Zaproś do drużyny: '+f.nickname,()=>this.send({type:'partyInvite',targetId:f.id}));
        invite.disabled=!f.online||!me||f.mapKey!==me.mapKey||f.inCombat||Boolean(party&&(party.leader!==this.selfId||party.members.length>=6||party.members.some(m=>m.id===f.id)));
        invite.style.opacity=invite.disabled?'.4':'1';
        if(invite.disabled)invite.title='Zaproszenie niedostępne – wymagania drużyny lub inna mapa';
        r.append(msg,invite);
      }
      const remove=btn('×',()=>this.send({type:isFriend?'friendRemove':'enemyRemove',targetId:f.id}),'padding:3px 7px;flex:none;');
      remove.title='Usuń z listy';r.append(remove);this.contactRows.append(r);
    }
    this.contactRows.scrollTop=scroll;
  }
  render(){
    if(this.kind==='friends'){this.renderContacts();return;}
    const {party}=this.data,leader=party?.leader===this.selfId;
    this.groupTitle.textContent='Drużyna '+(party?.members.length??0)+'/6';
    this.groupBody.replaceChildren();
    if(!party){this.groupBody.append(node('p','color:var(--ardea-muted);','Nie należysz do drużyny. Kliknij gracza lub G.'));return;}
    for(const m of party.members){
      const r=node('div',rowStyle+'padding:4px 0;gap:7px;');
      r.append(portrait(this.scene,m,true));
      const info=node('div','flex:1;min-width:0;');
      const name=node('strong','display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:'+(m.id===party.leader?'var(--ardea-accent)':'var(--ardea-text)')+';', (m.id===party.leader?'♛ ':'')+m.nickname);
      name.title=m.nickname;
      const status=m.inCombat?' · walka':!m.online?' · offline':'';
      info.append(name,node('span','display:block;font-size:11px;color:var(--ardea-muted);','Poziom '+m.level+status));
      r.append(info);
      if(leader&&m.id!==this.selfId&&!m.inCombat)r.append(btn('×',()=>this.send({type:'partyKick',targetId:m.id}),'padding:3px 7px;'));
      this.groupBody.append(r);
    }
    this.groupBody.append(btn('Opuść drużynę',()=>this.send({type:'partyLeave'}),'width:100%;margin-top:8px;'));
  }
  destroy(){this.close();window.removeEventListener('keydown',this.keyHandler,true);this.dock.destroy();this.panel.remove();this.contactsPanel.remove();this.menu.remove();this.popup.remove();}
}
