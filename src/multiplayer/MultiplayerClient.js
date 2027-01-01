import {PROTOCOL_VERSION,SOCKET_PATH} from './Protocol.js';

export default class MultiplayerClient {
  constructor({onWelcome,onSnapshot,onChat,onChatHistory,onCombat,onCombatActionResult,onInventoryResult,onProgressionResult,onContactResult,onPvpConsentResult,onAuthRequired,onAuthError,onLoggedOut,onStatus,url,WebSocketImpl=globalThis.WebSocket}) {
    this.ready=false;
    this.authAvailable=false;
    this.closed=false;

    const local=import.meta.env?.DEV &&
      ['localhost','127.0.0.1','[::1]'].includes(location.hostname);

    this.url=url??(local
      ? 'ws://127.0.0.1:8081'+SOCKET_PATH
      : (location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+SOCKET_PATH);

    console.log('Ardea WebSocket:',this.url);

    this.socket=new WebSocketImpl(this.url);
    onStatus?.('Łączenie…');

    this.socket.addEventListener('message',e=>{
      if(this.closed)return;
      let m;
      try{m=JSON.parse(e.data);}catch{return;}

      if(m?.type==='authRequired'){
        if(m.version!==PROTOCOL_VERSION){onStatus?.('Niezgodna wersja serwera');this.close();return;}
        this.authAvailable=true;onAuthRequired?.(m);
      }else if(!this.ready&&m?.type==='authError'){
        onAuthError?.(m.message);
      }else if(this.ready&&m?.type==='loggedOut'){
        this.ready=false;onLoggedOut?.();
      }else if(m?.type==='welcome'){
        if(m.version!==PROTOCOL_VERSION||typeof m.selfId!=='string'||!m.character){
          onStatus?.('Niezgodna wersja serwera');
          this.close();
          return;
        }
        this.ready=true;this.authAvailable=false;
        onWelcome?.(m);
      }else if(this.ready&&m?.type==='snapshot'&&Number.isSafeInteger(m.seq)&&Array.isArray(m.players)){
        onSnapshot?.(m);
      }else if(this.ready&&m?.type==='inventoryResult'&&Number.isSafeInteger(m.requestId)&&typeof m.ok==='boolean'){
        onInventoryResult?.(m);
      }else if(this.ready&&m?.type==='progressionResult'&&Number.isSafeInteger(m.requestId)&&typeof m.ok==='boolean'){
        onProgressionResult?.(m);
      }else if(this.ready&&m?.type==='pvpConsentResult'&&typeof m.ok==='boolean'&&typeof m.message==='string'){
        onPvpConsentResult?.(m);
      }else if(this.ready&&m?.type==='contactResult'&&typeof m.ok==='boolean'&&typeof m.message==='string'){
        onContactResult?.(m);
      }else if(this.ready&&m?.type==='combatActionResult'&&typeof m.fightId==='string'&&Number.isSafeInteger(m.turn)&&typeof m.ok==='boolean'){
        onCombatActionResult?.(m);
      }else if(this.ready&&m?.type==='combatState'&&Number.isSafeInteger(m.version)&&m.character){
        onCombat?.(m);
      }else if(this.ready&&m?.type==='chatHistory'&&Array.isArray(m.messages)){
        onChatHistory?.(m);
      }else if(this.ready&&m?.type==='chat'){
        onChat?.(m);
      }
    });

    this.socket.addEventListener('close',()=>{
      this.ready=false;this.authAvailable=false;
      if(!this.closed)onStatus?.('Rozłączono – odśwież stronę');
    });

    this.socket.addEventListener('error',()=>{
      this.ready=false;this.authAvailable=false;
      if(!this.closed)onStatus?.('Brak połączenia z serwerem');
    });
  }

  authenticate(command){
    if(this.ready||!this.authAvailable||this.socket.readyState!==1||!['login','register'].includes(command?.type))return false;
    this.socket.send(JSON.stringify(command));return true;
  }
  send(command){
    if(!this.ready||this.socket.readyState!==1||this.socket.bufferedAmount>16384)return false;
    this.socket.send(JSON.stringify(command));
    return true;
  }

  close(){
    if(this.closed)return;
    this.closed=true;
    this.ready=false;
    if(this.socket.readyState<2)this.socket.close();
  }
}
