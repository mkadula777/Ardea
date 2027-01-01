import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {WebSocketServer,WebSocket} from 'ws';
import {loadWorldMaps} from './WorldMap.js';
import {WorldSession} from './WorldSession.js';
import {ChatHistory} from './ChatHistory.js';
import {AccountStore,DEFAULT_DB_PATH} from './AccountStore.js';
import {parseAuth} from '../src/multiplayer/AuthProtocol.js';
import {PROTOCOL_VERSION,SOCKET_PATH,TICK_MS,parseCommand} from '../src/multiplayer/Protocol.js';

export function startMultiplayer({map=null,maps=null,port=8081,chatClock=Date.now,
  random=Math.random,dbPath=DEFAULT_DB_PATH,wallClock=Date.now}={}){
  const world=new WorldSession(maps??map??loadWorldMaps(),{random,wallClock});
  const accounts=new AccountStore(dbPath);
  const history=new ChatHistory({clock:chatClock});
  const server=http.createServer((req,res)=>{
    res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Ardea – lokalny serwer WebSocket.');
  });
  // Nadal tylko loopback. Hasła lecą przez lokalny WS; przed publikacją
  // potrzebne HTTPS/WSS, wdrożeniowy mechanizm sesji i dalsze zabezpieczenia.
  const wss=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
  const clients=new Map(),pendingAuth=new Set();
  let closing=false,authAttempts=[];
  const send=(ws,message)=>{if(ws.readyState!==WebSocket.OPEN||ws.bufferedAmount>=64*1024)return false;ws.send(JSON.stringify(message));return true;};
  const broadcast=(message,mapKey=null)=>{
    for(const [ws,c] of clients)if(c.id&&(!mapKey||world.players.get(c.id)?.mapKey===mapKey))send(ws,message);
  };
  const persist=(p,ws)=>{
    try{accounts.save(p);return true;}
    catch(error){
      console.error('Nie można zapisać postaci:',error.message);
      if(ws){
        send(ws,{type:'chat',nickname:'System',channel:'System',body:'Błąd zapisu postaci. Połączenie zostanie zamknięte.'});
        ws.close(1011,'Błąd zapisu');
      }
      return false;
    }
  };
  function detach(c,ws){
    const p=c.id&&world.players.get(c.id);if(!p)return true;
    const saved=persist(p,ws);world.leave(p.id);c.id=null;return saved;
  }
  server.on('upgrade',(req,socket,head)=>{
    let localOrigin=false;
    try{const o=new URL(req.headers.origin);localOrigin=['http:','https:'].includes(o.protocol)&&['localhost','127.0.0.1','[::1]'].includes(o.hostname);}catch{}
    if(closing||req.url!==SOCKET_PATH||!localOrigin||clients.size>=32){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  const authError=(ws,message)=>send(ws,{type:'authError',message});
  async function authenticate(ws,c,raw,now){
    if(c.authPending||closing)return;
    if(now-c.authWindowAt>=60000){c.authWindowAt=now;c.authCount=0;}
    authAttempts=authAttempts.filter(at=>now-at<60000);
    if(c.authCount>=6||authAttempts.length>=30||pendingAuth.size>=4){
      authError(ws,'Za dużo prób logowania. Spróbuj za chwilę.');return;
    }
    c.authCount++;authAttempts.push(now);
    const command=parseAuth(raw);
    if(!command){authError(ws,'Sprawdź dane: login 3–24 znaki (a-z, cyfry, _), hasło 8–128 znaków, poprawny nick i profesja.');return;}
    c.authPending=true;
    try{
      const result=await (command.type==='register'?accounts.register(command):accounts.login(command));
      if(closing||ws.readyState!==WebSocket.OPEN||!clients.has(ws))return;
      if(result.error){authError(ws,result.error);return;}
      if(world.players.has(result.record.character.id)){authError(ws,'To konto jest już zalogowane. Najpierw wyloguj się z drugiego okna.');return;}
      const p=world.join(result.record,performance.now());
      c.id=p.id;c.chatMap=p.mapKey;c.combatVersion=p.combatVersion;c.savedVersion=p.combatVersion;c.savedMap=p.mapKey;
      if(!persist(p,ws))return;
      send(ws,{type:'welcome',version:PROTOCOL_VERSION,selfId:p.id,character:p.character,characterVersion:p.combatVersion,hasCombat:Boolean(p.combat||p.lootDelivery)});
      send(ws,world.snapshot(p.id));
      if((p.combat||p.lootDelivery)&&!send(ws,world.combat.packet(p,world.now)))c.combatVersion=-1;
      send(ws,history.snapshot(p.mapKey));
    }catch(error){
      console.error('Błąd obsługi konta:',error.message);
      if(ws.readyState===WebSocket.OPEN&&!closing)authError(ws,'Nie udało się zalogować. Spróbuj ponownie.');
    }finally{c.authPending=false;}
  }
  wss.on('connection',ws=>{
    const now=performance.now();
    const c={id:null,lastGo:-Infinity,lastChat:-Infinity,windowAt:now,count:0,alive:true,
      authWindowAt:now,authCount:0,authPending:false,connectedAt:now};
    clients.set(ws,c);
    ws.on('error',()=>ws.terminate());
    ws.on('pong',()=>{c.alive=true;});
    send(ws,{type:'authRequired',version:PROTOCOL_VERSION});
    ws.on('message',(data,binary)=>{
      const now=performance.now();
      if(now-c.windowAt>=1000){c.windowAt=now;c.count=0;}
      if(++c.count>50){ws.close(1008,'Za dużo wiadomości');return;}
      if(binary||closing)return;
      const raw=data.toString('utf8');
      if(!c.id){
        if(c.authPending)return;
        const task=authenticate(ws,c,raw,now);pendingAuth.add(task);
        task.finally(()=>pendingAuth.delete(task));return;
      }
      const p=world.players.get(c.id);
      if(!p)return;
      const cmd=parseCommand(raw);if(!cmd)return;
      if(cmd.type==='logout'){
        const saved=detach(c,ws);
        if(saved)send(ws,{type:'loggedOut'});
        ws.close(saved?1000:1011,saved?'Wylogowano':'Błąd zapisu');return;
      }
      if(cmd.type==='inventory'){
        // Jeżeli trwały zapis się nie powiedzie, nie zostawiamy fantomowego
        // przedmiotu na ziemi ani podniesionego przedmiotu w dwóch modelach.
        const rollback=world.inventoryCheckpoint(p);
        const result=world.inventoryAction(p.id,cmd,now);
        if(result.ok){
          // Najpierw trwały zapis, dopiero potem potwierdzenie i prywatny widok.
          if(!persist(p,ws)){rollback();return;}
          c.savedVersion=p.combatVersion;c.savedMap=p.mapKey;
          const packet={type:'inventoryResult',requestId:cmd.requestId,ok:true,message:result.message||'Zapisano ekwipunek.',
            version:p.combatVersion,character:p.character,
            ...((p.combat||p.lootDelivery)?{combatState:world.combat.packet(p,world.now)}:{})};
          if(send(ws,packet))c.combatVersion=p.combatVersion;
          else ws.close(1013,'Ponów logowanie');
        }else{
          if(result.stale){
            if(send(ws,world.combat.packet(p,world.now)))c.combatVersion=p.combatVersion;
          }
          send(ws,{type:'inventoryResult',requestId:cmd.requestId,ok:false,message:result.message});
        }
        return;
      }
      if(cmd.type==='go'||cmd.type==='engageMonster'){
        if(now-c.lastGo<200)return;c.lastGo=now;
      }
      if(cmd.type==='chat'){
        if(now-c.lastChat<600)return;c.lastChat=now;
        const message=history.add(p,cmd);broadcast(message,message.mapKey);return;
      }
      if(!world.command(p.id,cmd,now)&&cmd.type==='engageMonster')send(ws,{type:'chat',nickname:'System',channel:'System',body:'Potwór jest niedostępny lub już walczy.'});
      if(p.combatVersion!==c.savedVersion||p.mapKey!==c.savedMap){
        if(persist(p,ws)){c.savedVersion=p.combatVersion;c.savedMap=p.mapKey;}
      }
    });
    ws.on('close',()=>{clients.delete(ws);detach(c);});
  });
  const timer=setInterval(()=>{
    world.tick(performance.now());
    for(const [ws,c] of clients){
      const p=world.players.get(c.id);if(!p)continue;
      if(p.combatVersion!==c.savedVersion||p.mapKey!==c.savedMap){
        if(!persist(p,ws))continue;
        c.savedVersion=p.combatVersion;c.savedMap=p.mapKey;
      }
      send(ws,world.snapshot(c.id));
      if(c.combatVersion!==p.combatVersion&&send(ws,world.combat.packet(p,world.now)))c.combatVersion=p.combatVersion;
      if(c.chatMap!==p.mapKey&&ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<64*1024){
        send(ws,history.snapshot(p.mapKey));c.chatMap=p.mapKey;
      }
    }
  },TICK_MS);
  const saveTimer=setInterval(()=>{for(const [ws,c] of clients){const p=world.players.get(c.id);if(p)persist(p,ws);}},5000);
  const historyTimer=setInterval(()=>history.prune(),1000);
  const heartbeat=setInterval(()=>{
    for(const [ws,c] of clients){
      if(!c.alive){ws.terminate();continue;}
      if(!c.id&&performance.now()-c.connectedAt>5*60000){ws.close(1008,'Czas logowania minął');continue;}
      c.alive=false;ws.ping();
    }
  },15000);
  server.listen(port,'127.0.0.1');
  let closePromise=null;
  const close=()=>closePromise??=(async()=>{
    closing=true;clearInterval(timer);clearInterval(saveTimer);clearInterval(heartbeat);clearInterval(historyTimer);
    for(const [ws,c] of clients){detach(c);ws.terminate();}
    await new Promise(resolve=>wss.close(()=>resolve()));
    await Promise.allSettled([...pendingAuth]);
    await new Promise(resolve=>server.close(()=>resolve()));
    accounts.close();
  })();
  return {server,world,close};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const app=startMultiplayer();
    app.server.on('listening',()=>console.log('Ardea Multiplayer – ws://127.0.0.1:8081/ardea-ws (tylko lokalnie) · SQLite gotowa'));
    app.server.on('error',e=>{console.error('Nie można uruchomić serwera:',e.message);app.close().finally(()=>process.exit(1));});
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close().then(()=>process.exit(0)));
  }catch(e){console.error('Nie można uruchomić serwera Ardei:',e.message);process.exitCode=1;}
}
