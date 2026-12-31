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
