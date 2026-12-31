import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {WebSocketServer,WebSocket} from 'ws';
import {loadWorldMaps} from './WorldMap.js';
import {WorldSession} from './WorldSession.js';
import {ChatHistory} from './ChatHistory.js';
import {PROTOCOL_VERSION,SOCKET_PATH,TICK_MS,parseCommand} from '../src/multiplayer/Protocol.js';

export function startMultiplayer({map=null,maps=null,port=8081,chatClock=Date.now,random=Math.random}={}){
  const world=new WorldSession(maps??map??loadWorldMaps(),{random});
  const history=new ChatHistory({clock:chatClock});
  const server=http.createServer((req,res)=>{
    res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Ardea – lokalny serwer WebSocket.');
  });
  // Tryb wyłącznie lokalny, bez logowania. Nie wystawiać publicznie.
  const wss=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
  const clients=new Map();
  const send=(ws,message)=>{if(ws.readyState!==WebSocket.OPEN||ws.bufferedAmount>=64*1024)return false;ws.send(JSON.stringify(message));return true;};
  const broadcast=(message,mapKey=null)=>{for(const [ws,c] of clients)if(!mapKey||world.players.get(c.id)?.mapKey===mapKey)send(ws,message);};
  server.on('upgrade',(req,socket,head)=>{
    let localOrigin=false;
    try{const o=new URL(req.headers.origin);localOrigin=['http:','https:'].includes(o.protocol)&&['localhost','127.0.0.1','[::1]'].includes(o.hostname);}catch{}
    if(req.url!==SOCKET_PATH||!localOrigin||clients.size>=32){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  wss.on('connection',ws=>{
    const p=world.join();const c={id:p.id,lastGo:-Infinity,lastChat:-Infinity,windowAt:performance.now(),count:0,alive:true,chatMap:p.mapKey,combatVersion:p.combatVersion};
    clients.set(ws,c);
    ws.on('error',()=>ws.terminate());
    ws.on('pong',()=>{c.alive=true;});
    send(ws,{type:'welcome',version:PROTOCOL_VERSION,selfId:p.id,character:p.character});
    send(ws,world.snapshot(p.id));
    send(ws,history.snapshot(p.mapKey));
    ws.on('message',(data,binary)=>{
      const now=performance.now();
      if(now-c.windowAt>=1000){c.windowAt=now;c.count=0;}
      if(++c.count>50){ws.close(1008,'Za dużo wiadomości');return;}
      if(binary)return;
      const cmd=parseCommand(data.toString('utf8'));if(!cmd)return;
      if(cmd.type==='go'||cmd.type==='engageMonster'){
        if(now-c.lastGo<200)return;c.lastGo=now;
      }
      if(cmd.type==='chat'){
        if(now-c.lastChat<600)return;c.lastChat=now;
        const message=history.add(p,cmd);
        broadcast(message,message.mapKey);return;
      }
      if(!world.command(p.id,cmd,now)&&cmd.type==='engageMonster')send(ws,{type:'chat',nickname:'System',channel:'System',body:'Potwór jest niedostępny lub już walczy.'});
    });
    ws.on('close',()=>{clients.delete(ws);world.leave(p.id);});
  });
  const timer=setInterval(()=>{
    world.tick(performance.now());
    for(const [ws,c] of clients){
      const p=world.players.get(c.id);if(!p)continue;
      send(ws,world.snapshot(c.id));
      if(c.combatVersion!==p.combatVersion&&send(ws,world.combat.packet(p,world.now)))c.combatVersion=p.combatVersion;
      if(c.chatMap!==p.mapKey&&ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<64*1024){
        send(ws,history.snapshot(p.mapKey));c.chatMap=p.mapKey;
      }
    }
  },TICK_MS);
  const historyTimer=setInterval(()=>history.prune(),1000);
  const heartbeat=setInterval(()=>{
    for(const [ws,c] of clients){
      if(!c.alive){ws.terminate();continue;}
      c.alive=false;ws.ping();
    }
  },15000);
  server.listen(port,'127.0.0.1');
  return {server,world,close:async()=>{
    clearInterval(timer);clearInterval(heartbeat);clearInterval(historyTimer);
    for(const ws of clients.keys())ws.terminate();
    await new Promise(resolve=>wss.close(()=>resolve()));
    await new Promise(resolve=>server.close(()=>resolve()));
  }};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const app=startMultiplayer();
    app.server.on('listening',()=>console.log('Ardea Multiplayer – ws://127.0.0.1:8081/ardea-ws (tylko lokalnie)'));
    app.server.on('error',e=>{console.error('Nie można uruchomić serwera:',e.message);process.exit(1);});
    process.once('SIGINT',()=>app.close().then(()=>process.exit(0)));
  }catch(e){console.error('Nie można uruchomić serwera Ardei:',e.message);process.exitCode=1;}
}
