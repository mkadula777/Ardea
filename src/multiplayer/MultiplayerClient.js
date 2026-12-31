import {PROTOCOL_VERSION,SOCKET_PATH} from './Protocol.js';

export default class MultiplayerClient {
  constructor({onWelcome,onSnapshot,onChat,onChatHistory,onCombat,onStatus,url,WebSocketImpl=globalThis.WebSocket}) {
    this.ready=false;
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

      if(m?.type==='welcome'){
        if(m.version!==PROTOCOL_VERSION||typeof m.selfId!=='string'||!m.character){
          onStatus?.('Niezgodna wersja serwera');
          this.close();
          return;
        }
        this.ready=true;
        onWelcome?.(m);
      }else if(this.ready&&m?.type==='snapshot'&&Number.isSafeInteger(m.seq)&&Array.isArray(m.players)){
        onSnapshot?.(m);
      }else if(this.ready&&m?.type==='combatState'&&Number.isSafeInteger(m.version)&&m.character){
        onCombat?.(m);
      }else if(this.ready&&m?.type==='chatHistory'&&Array.isArray(m.messages)){
        onChatHistory?.(m);
      }else if(this.ready&&m?.type==='chat'){
        onChat?.(m);
      }
    });

    this.socket.addEventListener('close',()=>{
      this.ready=false;
      if(!this.closed)onStatus?.('Rozłączono – odśwież stronę');
    });

    this.socket.addEventListener('error',()=>{
      this.ready=false;
      if(!this.closed)onStatus?.('Brak połączenia z serwerem');
    });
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
