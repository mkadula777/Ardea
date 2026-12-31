import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {WorldMap} from '../server/WorldMap.js';
import {WorldSession} from '../server/WorldSession.js';
import {startMultiplayer} from '../server/index.js';
import {parseCommand,PLAYER_SPEED,TICK_MS,INPUT_TIMEOUT_MS,PROTOCOL_VERSION,SOCKET_PATH} from '../src/multiplayer/Protocol.js';
import {createCharacterState} from '../src/game/CharacterState.js';
import MultiplayerClient from '../src/multiplayer/MultiplayerClient.js';

const tiled=(objects=[])=>({width:40,height:40,tilewidth:32,tileheight:32,layers:[{type:'objectgroup',name:'kolizje',objects}]});
const openMap=()=>new WorldMap(tiled());
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);

test('Postać powstaje poza UI i zachowuje poziom, profesję, torby i przedmioty startowe',()=>{
  const {character,inventory}=createCharacterState({id:'local',nickname:'Evan Lestrange',profession:'mag',level:15});
  assert.equal(character.id,'local');assert.equal(character.level,15);assert.equal(character.profession,'mag');
  assert.equal(character.skillPoints,1);assert.equal(character.inventory,inventory.pages);
  assert.ok(inventory.pages.flat().some(Boolean));
  assert.equal(createCharacterState({nickname:'Łączenie…',starter:false}).inventory.pages.flat().filter(Boolean).length,0);
});
test('Walidacja protokołu odrzuca modyfikację stanu, fałszywy kierunek, skos, NaN, zbyt długi czat',()=>{
  for(const raw of ['{','null','[]','{"type":"teleport","x":1}', '{"type":"giveGold","amount":100}',
    '{"type":"move","direction":"upRight"}','{"type":"move","direction":"__proto__"}',
    '{"type":"go","x":1e999,"y":1}','{"type":"go","x":"1","y":1}', '{"type":"go","x":1e7,"y":1}',
    JSON.stringify({type:'chat',channel:'Ogólny',body:'a'.repeat(201)}),
    JSON.stringify({type:'chat',channel:'Prywatny',body:'x'})])assert.equal(parseCommand(raw),null);
  assert.deepEqual(parseCommand('{"type":"move","direction":"right","x":99999,"id":"innyp"}'),{type:'move',direction:'right'});
  assert.deepEqual(parseCommand('{"type":"chat","channel":"Ogólny","body":" hej " }'),{type:'chat',channel:'Ogólny',body:'hej'});
});
test('Mapa nie pozwala uruchomić pustej imitacji warstwy kolizji',()=>{
  assert.throws(()=>new WorldMap({...tiled(),layers:[]}),/kolizje/);
  assert.throws(()=>new WorldMap({...tiled(),width:0}),/wymiary/);
});
test('Dwie postacie mają różne identyfikatory i niezależne dane, snapshot nie ujawnia inwentarza',()=>{
  const world=new WorldSession(openMap()),a=world.join(),b=world.join();
  assert.notEqual(a.id,b.id);assert.notEqual(a.nickname,b.nickname);
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=32);
  assert.notEqual(a.character,b.character);assert.notEqual(a.character.inventory,b.character.inventory);
  const snap=world.snapshot();assert.equal(snap.players.length,2);
  assert.ok(snap.players.every(p=>!('character'in p)&&!('input'in p)));
  world.leave(a.id);assert.deepEqual(world.snapshot().players.map(p=>p.id),[b.id]);
});
test('Serwer oblicza pozycję z kierunku, nie z liczby pakietów lub współrzędnych klienta',()=>{
  const world=new WorldSession(openMap()),p=world.join(),p2=world.join(),start={x:p.x,y:p.y},start2={x:p2.x,y:p2.y};
  for(let i=0;i<100;i++)world.command(p.id,{type:'move',direction:'right',x:999,y:999},10);
  world.tick(50);
  assert.equal(p.x-start.x,PLAYER_SPEED*TICK_MS/1000);assert.equal(p.y,start.y);assert.equal(p2.x,start2.x);
  world.tick(INPUT_TIMEOUT_MS+10);assert.equal(p.x-start.x,9);assert.equal(p.moving,false);
  world.command(p.id,{type:'move',direction:'left'},500);world.command(p.id,{type:'stop'},501);
  world.tick(550);assert.equal(p.x-start.x,9);
});
test('Kolizje, granice i swept AABB uniemożliwiają przeskakiwanie ścian',()=>{
  const map=new WorldMap(tiled([{x:430,y:0,width:5,height:1280}]));
  const world=new WorldSession(map),p=world.join();const y=p.y;
  for(let i=0;i<100;i++){world.command(p.id,{type:'move',direction:'right'},i*50);world.tick(i*50);}
  assert.ok(p.x<=420);assert.ok(p.x>419.8);assert.equal(p.y,y);assert.ok(map.clear(p.x,p.y));
  for(let i=0;i<200;i++){world.command(p.id,{type:'move',direction:'left'},10000+i*50);world.tick(10000+i*50);}
  assert.ok(p.x>=16&&p.x<16.1);assert.equal(p.y,y);
});
test('Myszka omija ściany po odcinkach osiowych i dochodzi do celu',()=>{
  const map=new WorldMap(tiled([{x:440,y:260,width:32,height:110}]));
  const world=new WorldSession(map),p=world.join();
  // Start z położenia między kafelkami po krótkim ruchu klawiaturą.
  world.command(p.id,{type:'move',direction:'right'},0);world.tick(0);
  world.command(p.id,{type:'go',x:540,y:300},50);
  assert.ok(p.route.length>=3);
  for(let i=0;i<100;i++){
    const prev={x:p.x,y:p.y};world.tick(i*50);
    assert.ok(prev.x===p.x||prev.y===p.y);
    assert.ok(distance(prev,p)<=9+1e-8);
    assert.ok(map.axisClear(prev.x,prev.y,p.x,p.y));
  }
  assert.ok(distance(p,{x:540,y:300})<=8);
  assert.equal(p.route.length,0);
});
test('Klik w ścianę albo odcięty obszar daje osiągalny cel, nie teleport',()=>{
  const map=new WorldMap(tiled([{x:440,y:0,width:32,height:1280}]));
  const world=new WorldSession(map),p=world.join();
  world.command(p.id,{type:'go',x:600,y:300},0);
  for(let i=0;i<200;i++)world.tick(i*50);
  assert.ok(p.x<430&&p.x>420);assert.ok(map.clear(p.x,p.y));
  world.command(p.id,{type:'go',x:450,y:300},11000);
  for(let i=0;i<100;i++)world.tick(11000+i*50);
  assert.ok(p.x<430);assert.ok(map.clear(p.x,p.y));
});

function connect(url){
  const ws=new WebSocket(url,{origin:'http://localhost:5173'}),messages=[];
  ws.on('message',data=>messages.push(JSON.parse(data.toString('utf8'))));
  const take=async(pred,timeout=4000)=>{
    const start=Date.now();
    while(Date.now()-start<timeout){
      const i=messages.findIndex(pred);if(i>=0)return messages.splice(i,1)[0];
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Nie otrzymano oczekiwanej wiadomości.');
  };
  return {ws,take,send:cmd=>ws.send(JSON.stringify(cmd))};
}
test('Prawdziwy WebSocket: dwóch klientów widzi tę samą mapę, ruch, czat i rozłączenie', {timeout:10000},async t=>{
  const app=startMultiplayer({map:openMap(),port:0});t.after(()=>app.close());
  await once(app.server,'listening');
  const url='ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH;
  const a=connect(url),b=connect(url);t.after(()=>{a.ws.terminate();b.ws.terminate();});
  const [wa,wb]=await Promise.all([a.take(m=>m.type==='welcome'),b.take(m=>m.type==='welcome')]);
  assert.equal(wa.version,PROTOCOL_VERSION);assert.notEqual(wa.selfId,wb.selfId);
  assert.equal(wa.character.id,wa.selfId);
  const [sa,sb]=await Promise.all([a.take(m=>m.type==='snapshot'&&m.players.length===2),b.take(m=>m.type==='snapshot'&&m.players.length===2)]);
  const start=sa.players.find(p=>p.id===wa.selfId),start2=sa.players.find(p=>p.id===wb.selfId);
  assert.deepEqual(sa.players,sb.players);
  // Próba wpisania cudzych współrzędnych jest ignorowana.
  a.send({type:'move',direction:'right',id:wb.selfId,x:99999});
  const moved=await b.take(m=>m.type==='snapshot'&&m.players.some(p=>p.id===wa.selfId&&p.x>start.x));
  assert.equal(moved.players.find(p=>p.id===wb.selfId).x,start2.x);
  a.send({type:'stop'});
  const stable=await a.take(m=>m.type==='snapshot'&&m.seq>moved.seq&&m.players.every(p=>!p.moving));
  const matching=await b.take(m=>m.type==='snapshot'&&m.seq===stable.seq);
  assert.deepEqual(stable.players,matching.players);
  a.send({type:'chat',channel:'Ogólny',body:'Hej Ardea',nickname:'podszycie'});
  const [ca,cb]=await Promise.all([a.take(m=>m.type==='chat'),b.take(m=>m.type==='chat')]);
  assert.equal(ca.nickname,wa.character.nickname);assert.deepEqual(ca,cb);assert.equal(cb.body,'Hej Ardea');
  b.ws.close();
  const left=await a.take(m=>m.type==='snapshot'&&m.players.length===1&&m.players[0].id===wa.selfId);
  assert.equal(left.players.length,1);
});
test('Obce źródło nie połączy się z testowym serwerem', {timeout:5000},async t=>{
  const app=startMultiplayer({map:openMap(),port:0});t.after(()=>app.close());
  await once(app.server,'listening');
  const ws=new WebSocket('ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH,{origin:'https://example.com'});
  const [error]=await once(ws,'error');assert.match(error.message,/403/);assert.equal(app.world.players.size,0);
});
test('Transport klienta odbiera welcome i snapshot; nie wysyła intencji przed welcome', {timeout:5000},async t=>{
  const app=startMultiplayer({map:openMap(),port:0});t.after(()=>app.close());await once(app.server,'listening');
  class LocalSocket extends WebSocket{constructor(url){super(url,{origin:'http://localhost:5173'});}}
  let resolveSnapshot;const got=new Promise(r=>resolveSnapshot=r);
  const client=new MultiplayerClient({
    url:'ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH,
    WebSocketImpl:LocalSocket,onSnapshot:resolveSnapshot
  });t.after(()=>client.close());
  assert.equal(client.send({type:'move',direction:'right'}),false);
  const snap=await got;assert.equal(snap.players.length,1);assert.equal(client.ready,true);
  assert.equal(client.send({type:'move',direction:'left'}),true);
});

const wolfId='mapa001:wilk:1';
function twoMaps(walls1=[],walls2=[]){
  const first=tiled(walls1);
  first.layers.push({type:'objectgroup',name:'przejścia',objects:[{x:704,y:1248,width:32,height:32}]});
  const second={...tiled(walls2),width:30};
  second.layers.push({type:'objectgroup',name:'przejścia',objects:[{x:576,y:0,width:32,height:32}]});
  return new Map([['mapa001',new WorldMap(first,{key:'mapa001'})],['mapa002',new WorldMap(second,{key:'mapa002'})]]);
}
const runUntil=(world,pred,start=0,steps=400)=>{
  for(let i=0;i<steps;i++){world.tick(start+i*TICK_MS);if(pred())return start+i*TICK_MS;}
  assert.fail('Nie osiągnięto oczekiwanego stanu świata.');
};

test('Przejścia są autorytatywne w obu kierunkach, nie teleportują na klik i nie zapętlają się',()=>{
  const maps=twoMaps(),world=new WorldSession(maps),a=world.join(),b=world.join();
  assert.equal(maps.get('mapa001').portal.x+40,720);
  assert.equal(maps.get('mapa002').portal.x+40,592);
  assert.equal(world.command(a.id,{type:'go',x:720,y:1256},0),true);
  assert.equal(a.mapKey,'mapa001');assert.equal(a.positionVersion,0);
  const t=runUntil(world,()=>a.mapKey==='mapa002');
  assert.equal(a.positionVersion,1);assert.deepEqual({x:a.x,y:a.y},{x:592,y:80});
  assert.equal(b.mapKey,'mapa001');
  const sa=world.snapshot(a.id),sb=world.snapshot(b.id);
  assert.deepEqual(sa.players.map(p=>p.id),[a.id]);assert.deepEqual(sb.players.map(p=>p.id),[b.id]);
  assert.equal(sa.onlineCount,2);assert.equal(sa.monsters.length,0);assert.equal(sb.monsters.length,1);
  world.tick(t+50);assert.equal(a.mapKey,'mapa002');
  assert.equal(world.command(a.id,{type:'go',x:592,y:15},t+100),true);
  runUntil(world,()=>a.mapKey==='mapa001',t+100,100);
  assert.equal(a.positionVersion,2);assert.equal(a.y,1184);assert.equal(world.snapshot(a.id).players.length,2);
});
test('Zablokowany portal nie pozwala przejść przez ścianę',()=>{
  const world=new WorldSession(twoMaps([{x:0,y:1190,width:1280,height:90}]));
  const p=world.join();world.command(p.id,{type:'go',x:720,y:1256},0);
  for(let i=0;i<400;i++)world.tick(i*50);
  assert.equal(p.mapKey,'mapa001');assert.ok(p.y+24<=1190);assert.equal(p.positionVersion,0);
});
test('Wspólny wilk: podejście, jedna śmierć, brak nagrody, dokładnie 60 s respawnu nawet bez graczy',()=>{
  const world=new WorldSession(twoMaps()),a=world.join(),b=world.join(),m=world.monsters.get(wolfId);
  const map=world.maps.get('mapa001'),before=JSON.stringify(a.character);
  assert.equal(map.clear(m.x,m.y),false);
  assert.equal(world.command(a.id,{type:'testMonster',id:m.id},100),true);assert.equal(m.active,true);
  const killed=runUntil(world,()=>!m.active,100);
  assert.ok(Math.hypot(a.x-m.x,a.y-m.y)<=76);assert.equal(world.command(b.id,{type:'testMonster',id:m.id},killed),false);
  assert.equal(JSON.stringify(a.character),before);
  assert.deepEqual(world.snapshot(a.id).monsters,world.snapshot(b.id).monsters);
  assert.equal(world.snapshot(a.id).monsters[0].respawnInMs,60000);
  assert.equal(map.clear(m.x,m.y),true);
  world.leave(a.id);world.leave(b.id);world.tick(killed+59999);assert.equal(m.active,false);
  world.tick(killed+60000);assert.equal(m.active,true);assert.equal(m.hp,m.maxHp);assert.equal(map.clear(m.x,m.y),false);
});
test('Respawn nie jest blokowany przez gracza na spawnie; korekta pozycji jest bezpieczna',()=>{
  const world=new WorldSession(twoMaps()),p=world.join(),m=world.monsters.get(wolfId);
  Object.assign(p,{x:m.x-60,y:m.y});
  assert.equal(world.command(p.id,{type:'testMonster',id:m.id},1000),true);
  assert.equal(world.snapshot(p.id).monsters[0].respawnInMs,60000);
  Object.assign(p,{x:m.x,y:m.y});
  world.tick(60999);assert.equal(m.active,false);
  world.tick(61000);assert.equal(m.active,true);assert.ok(world.map.clear(p.x,p.y));assert.equal(p.positionVersion,1);
});
test('Potwór na innej mapie, nieznane ID i ściana między graczem a wilkiem blokują test pokonania',()=>{
  const world=new WorldSession(twoMaps([{x:610,y:0,width:0.5,height:1280}]));
  const p=world.join(),m=world.monsters.get(wolfId);
  Object.assign(p,{x:m.x-70,y:m.y});
  assert.ok(world.map.clear(p.x,p.y));
  assert.equal(world.canTestMonster(p,m),false);
  world.command(p.id,{type:'testMonster',id:m.id},0);
  for(let i=0;i<100;i++)world.tick(i*50);
  assert.equal(m.active,true);
  assert.equal(world.command(p.id,{type:'testMonster',id:'brak'},5000),false);
  Object.assign(p,{mapKey:'mapa002',x:m.x-60,y:m.y});
  assert.equal(world.command(p.id,{type:'testMonster',id:m.id},5000),false);
  assert.equal(parseCommand('{"type":"testMonster","id":42}'),null);
  assert.deepEqual(parseCommand('{"type":"testMonster","id":"mapa001:wilk:1","hp":0,"xp":9000}'),{type:'testMonster',id:wolfId});
});
test('Prawdziwy WebSocket: dwa okna synchronizują życie wilka, odrębne mapy i czat lokalny', {timeout:10000},async t=>{
  const app=startMultiplayer({maps:twoMaps(),port:0});t.after(()=>app.close());
  await once(app.server,'listening');
  const url='ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH;
  const a=connect(url),b=connect(url);t.after(()=>{a.ws.terminate();b.ws.terminate();});
  const [wa,wb]=await Promise.all([a.take(m=>m.type==='welcome'),b.take(m=>m.type==='welcome')]);
  const p=app.world.players.get(wa.selfId),wolf=app.world.monsters.get(wolfId);
  Object.assign(p,{x:wolf.x-60,y:wolf.y});
  a.send({type:'testMonster',id:wolfId});
  const [sa,sb]=await Promise.all([a.take(m=>m.type==='snapshot'&&m.monsters[0]?.active===false),b.take(m=>m.type==='snapshot'&&m.monsters[0]?.active===false)]);
  assert.equal(sa.monsters[0].hp,0);assert.equal(sb.monsters[0].hp,0);
  assert.ok(sa.monsters[0].respawnInMs<=60000);
  // Przyspieszamy tylko zegar odrodzenia w teście integracyjnym.
  wolf.respawnAt=0;
  await Promise.all([a.take(m=>m.type==='snapshot'&&m.seq>sa.seq&&m.monsters[0]?.active===true),b.take(m=>m.type==='snapshot'&&m.seq>sb.seq&&m.monsters[0]?.active===true)]);
  Object.assign(p,{x:720,y:1200});
  await new Promise(r=>setTimeout(r,220));
  a.send({type:'go',x:720,y:1256});
  const moved=await a.take(m=>m.type==='snapshot'&&m.players[0]?.mapKey==='mapa002');
  assert.deepEqual(moved.players.map(p=>p.id),[wa.selfId]);assert.equal(moved.monsters.length,0);
  const other=await b.take(m=>m.type==='snapshot'&&m.seq>=moved.seq&&m.players.length===1);
  assert.equal(other.players[0].id,wb.selfId);assert.equal(other.onlineCount,2);
  a.send({type:'chat',channel:'Lokalny',body:'Tylko mapa 2'});
  assert.equal((await a.take(m=>m.type==='chat')).body,'Tylko mapa 2');
  await assert.rejects(b.take(m=>m.type==='chat'&&m.body==='Tylko mapa 2',300),/Nie otrzymano/);
  await new Promise(r=>setTimeout(r,350));
  a.send({type:'chat',channel:'Ogólny',body:'Cała Ardea'});
  assert.equal((await b.take(m=>m.type==='chat')).body,'Cała Ardea');
});

test('Adapter klienta przełącza mapę dopiero po snapshocie serwera i aktualizuje widok wilka',async()=>{
  const {default:OnlineScene}=await import('../src/multiplayer/OnlineScene.js');
  const log=[],view={instanceId:wolfId,aktywny:false,resources:{hp:{}},obiekt:{x:650,y:400,setDepth(){},body:{reset(x,y){view.obiekt.x=x;view.obiekt.y=y;}}}};
  const scene={currentMapKey:'mapa001',potwory:[view],player:{body:{reset(x,y){log.push(['reset',x,y]);},checkCollision:{}}},
    cameras:{main:{centerOn(){}}},inniGracze:new Map(),input:{keyboard:{resetKeys(){}}},
    ramkaWilka:{setDepth(){}},nazwaWilka:{setDepth(){}},
    rysujRamkeWilka(){},aktualizujWidocznoscWilka(){log.push(['wolf',view.aktywny]);},
    usunStrefePrzejscia(){},przelaczNaMape2(){this.currentMapKey='mapa002';log.push(['mapa002']);},
    przelaczNaMape1(){this.currentMapKey='mapa001';log.push(['mapa001']);},
    chatPanel:{setMultiplayerStatus(){},addMessage(){}}};
  const client=Object.assign(Object.create(OnlineScene.prototype),{scene,selfId:'a',seq:-1,self:null,remotes:new Map(),monsterStates:new Map(),hasPosition:false});
  const player={id:'a',nickname:'Gracz 1',x:400,y:300,mapKey:'mapa001',direction:'down',positionVersion:0};
  const wolf={id:wolfId,mapKey:'mapa001',name:'Wilk',hp:40,maxHp:40,active:true,x:650,y:400,respawnInMs:0};
  client.snapshot({seq:1,players:[player],monsters:[wolf]});
  assert.equal(view.aktywny,true);
  client.snapshot({seq:2,players:[player],monsters:[{...wolf,active:false,hp:0,respawnInMs:60000}]});
  assert.equal(view.aktywny,false);assert.equal(view.resources.hp.current,0);
  client.snapshot({seq:3,players:[{...player,mapKey:'mapa002',x:592,y:80,positionVersion:1}],monsters:[]});
  assert.equal(scene.currentMapKey,'mapa002');assert.deepEqual(log.slice(-2),[['mapa002'],['reset',592,80]]);
  client.snapshot({seq:4,players:[{...player,mapKey:'mapa001',x:720,y:1184,positionVersion:2}],monsters:[wolf]});
  assert.equal(scene.currentMapKey,'mapa001');assert.equal(view.aktywny,true);assert.equal(view.resources.hp.current,40);
  client.snapshot({seq:3,players:[{...player,mapKey:'mapa002'}],monsters:[]});
  assert.equal(scene.currentMapKey,'mapa001');
});

test('Historia serwera: tylko 10 minut, maksymalnie 200 z każdego kanału i osobne mapy',async()=>{
  const {ChatHistory}=await import('../server/ChatHistory.js');
  const {CHAT_HISTORY_MS,CHAT_HISTORY_LIMIT}=await import('../src/multiplayer/Protocol.js');
  let now=1000000;const history=new ChatHistory({clock:()=>now});
  const a={nickname:'A',mapKey:'mapa001'},b={nickname:'B',mapKey:'mapa002'};
  const chat=(p,channel,body)=>history.add(p,{channel,body});
  chat(a,'Lokalny','sekret mapy 1');chat(b,'Lokalny','sekret mapy 2');chat(a,'Ogólny','wspólne');
  assert.deepEqual(history.snapshot(a.mapKey).messages.map(m=>m.body),['sekret mapy 1','wspólne']);
  assert.deepEqual(history.snapshot(b.mapKey).messages.map(m=>m.body),['sekret mapy 2','wspólne']);
  now+=CHAT_HISTORY_MS-1;assert.equal(history.snapshot(a.mapKey).messages.length,2);
  now++;assert.equal(history.snapshot(a.mapKey).messages.length,0);assert.equal(history.locals.size,0);
  for(let i=0;i<CHAT_HISTORY_LIMIT+10;i++)chat(a,'Lokalny','wiadomość '+i);
  const recent=history.snapshot(a.mapKey).messages;assert.equal(recent.length,CHAT_HISTORY_LIMIT);
  assert.equal(recent[0].body,'wiadomość 10');assert.equal(history.snapshot(b.mapKey).messages.length,0);
});
test('Model widoku czatu nie duplikuje wiadomości, usuwa poprzednią mapę i stare wpisy',async()=>{
  const {default:ChatTranscript}=await import('../src/multiplayer/ChatTranscript.js');
  const {CHAT_HISTORY_MS}=await import('../src/multiplayer/Protocol.js');
  let now=5000;const transcript=new ChatTranscript('mapa001',()=>now);
  const global={id:1,nickname:'A',body:'ogólny',channel:'Ogólny',mapKey:null,sentAt:10000};
  const first={id:2,nickname:'B',body:'lokalny 1',channel:'Lokalny',mapKey:'mapa001',sentAt:10000};
  const second={...first,id:3,mapKey:'mapa002',body:'lokalny 2'};
  assert.equal(transcript.replace({mapKey:'mapa001',serverTime:10000,messages:[global,first,first,second]}),true);
  assert.deepEqual(transcript.messages().map(m=>m.body),['ogólny','lokalny 1']);
  assert.equal(transcript.add(first),false);
  assert.equal(transcript.setMap('mapa002'),true);
  assert.deepEqual(transcript.messages().map(m=>m.body),['ogólny']);
  assert.equal(transcript.add(first),false);
  assert.equal(transcript.replace({mapKey:'mapa001',serverTime:10000,messages:[first]}),false);
  transcript.replace({mapKey:'mapa002',serverTime:10000,messages:[second,global]});
  assert.deepEqual(transcript.messages().map(m=>m.body),['ogólny','lokalny 2']);
  transcript.setMap('mapa001');transcript.replace({mapKey:'mapa001',serverTime:10000,messages:[global,first]});
  assert.equal(transcript.messages().length,2);
  now+=CHAT_HISTORY_MS;assert.equal(transcript.prune(),true);assert.equal(transcript.messages().length,0);
});
test('WebSocket: później dołączający gracz ma kontekst rozmowy, po przejściu dostaje tylko historię nowej mapy', {timeout:10000},async t=>{
  let now=1000000;
  const app=startMultiplayer({maps:twoMaps(),port:0,chatClock:()=>now});t.after(()=>app.close());
  await once(app.server,'listening');
  const url='ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH;
  const a=connect(url);t.after(()=>a.ws.terminate());
  const wa=await a.take(m=>m.type==='welcome');
  await a.take(m=>m.type==='chatHistory');
  a.send({type:'chat',channel:'Lokalny',body:'Co robimy z wilkiem?'});
  const m1=await a.take(m=>m.type==='chat');
  assert.equal(m1.sentAt,now);assert.equal(m1.mapKey,'mapa001');
  const b=connect(url);t.after(()=>b.ws.terminate());
  const wb=await b.take(m=>m.type==='welcome');
  const joining=await b.take(m=>m.type==='chatHistory');
  assert.deepEqual(joining.messages,[m1]);
  b.send({type:'chat',channel:'Ogólny',body:'Cześć wszystkim'});
  const general=await a.take(m=>m.type==='chat');
  const received=await b.take(m=>m.type==='chat');assert.deepEqual(general,received);
  const p=app.world.players.get(wb.selfId);
  Object.assign(p,{x:720,y:1200});
  b.send({type:'go',x:720,y:1256});
  const entered=await b.take(m=>m.type==='chatHistory'&&m.mapKey==='mapa002');
  assert.deepEqual(entered.messages,[general]);
  await new Promise(r=>setTimeout(r,620));
  b.send({type:'chat',channel:'Lokalny',body:'Na mapie 2 rozmawiamy osobno'});
  const m2=await b.take(m=>m.type==='chat');assert.equal(m2.mapKey,'mapa002');
  await assert.rejects(a.take(m=>m.type==='chat'&&m.id===m2.id,200),/Nie otrzymano/);
  const pa=app.world.players.get(wa.selfId);Object.assign(pa,{x:720,y:1200});
  a.send({type:'go',x:720,y:1256});
  const context=await a.take(m=>m.type==='chatHistory'&&m.mapKey==='mapa002');
  assert.deepEqual(context.messages,[general,m2]);
  b.send({type:'go',x:592,y:15});
  const returned=await b.take(m=>m.type==='chatHistory'&&m.mapKey==='mapa001');
  assert.deepEqual(returned.messages,[m1,general]);
  now+=10*60*1000;
  const c=connect(url);t.after(()=>c.ws.terminate());
  const expired=await c.take(m=>m.type==='chatHistory');
  assert.deepEqual(expired.messages,[]);
});
test('Transport klienta przekazuje pakiet historii po welcome', {timeout:5000},async t=>{
  const app=startMultiplayer({map:openMap(),port:0});t.after(()=>app.close());await once(app.server,'listening');
  class LocalSocket extends WebSocket{constructor(url){super(url,{origin:'http://localhost:5173'});}}
  let resolveHistory;const got=new Promise(r=>resolveHistory=r);
  const client=new MultiplayerClient({
    url:'ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH,
    WebSocketImpl:LocalSocket,onChatHistory:resolveHistory
  });t.after(()=>client.close());
  const packet=await got;assert.equal(packet.mapKey,'mapa001');assert.equal(client.ready,true);assert.deepEqual(packet.messages,[]);
});
