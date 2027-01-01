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

let accountNumber=0;
function registration(){
  const n=++accountNumber;
  return {type:'register',login:'tester_'+n,password:'TestPassword123',nickname:'Tester '+n,profession:'wojownik'};
}
function connect(url,auth=registration()){
  const ws=new WebSocket(url,{origin:'http://localhost:5173'}),messages=[];
  ws.on('message',data=>{
    const m=JSON.parse(data.toString('utf8'));messages.push(m);
    if(m.type==='authRequired'&&auth)ws.send(JSON.stringify(auth));
  });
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
  const app=startMultiplayer({dbPath:':memory:',map:openMap(),port:0});t.after(()=>app.close());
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
  const app=startMultiplayer({dbPath:':memory:',map:openMap(),port:0});t.after(()=>app.close());
  await once(app.server,'listening');
  const ws=new WebSocket('ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH,{origin:'https://example.com'});
  const [error]=await once(ws,'error');assert.match(error.message,/403/);assert.equal(app.world.players.size,0);
});
test('Transport klienta odbiera welcome i snapshot; nie wysyła intencji przed welcome', {timeout:5000},async t=>{
  const app=startMultiplayer({dbPath:':memory:',map:openMap(),port:0});t.after(()=>app.close());await once(app.server,'listening');
  class LocalSocket extends WebSocket{constructor(url){super(url,{origin:'http://localhost:5173'});}}
  let resolveSnapshot;const got=new Promise(r=>resolveSnapshot=r);
  const client=new MultiplayerClient({
    url:'ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH,
    WebSocketImpl:LocalSocket,onAuthRequired:()=>client.authenticate(registration()),onSnapshot:resolveSnapshot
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
const engage=(world,p,now)=>world.command(p.id,{type:'engageMonster',id:wolfId},now);
const auto=(world,p,now,enabled=true)=>world.command(p.id,{type:'combatAuto',fightId:p.combat.id,enabled},now);
const finish=(world,p,now)=>world.command(p.id,{type:'combatFinish',fightId:p.combat.id},now);
const attack=(world,p,now,extra={})=>world.command(p.id,{type:'combatAttack',fightId:p.combat.id,turn:p.combat.fight.turns,skillId:null,...extra},now);

test('Wspólny wilk: podejście do pojedynku, blokada drugiego gracza, EXP raz, respawn po 60 s',()=>{
  const world=new WorldSession(twoMaps(),{random:()=>.5}),a=world.join(),b=world.join(),m=world.monsters.get(wolfId);
  const map=world.maps.get('mapa001');
  assert.equal(map.clear(m.x,m.y),false);
  assert.equal(engage(world,a,100),true);assert.equal(m.active,true);assert.equal(a.combat,null);
  const started=runUntil(world,()=>Boolean(a.combat),100);
  assert.ok(Math.hypot(a.x-m.x,a.y-m.y)<=76);assert.equal(m.engagedBy,a.id);
  assert.equal(m.hp,m.maxHp);assert.equal(a.character.experience,0);
  assert.equal(engage(world,b,started),false);
  assert.equal(world.command(a.id,{type:'go',x:200,y:200},started),false);
  assert.equal(finish(world,a,started),false);
  assert.equal(auto(world,a,started,true),true);
  const killed=runUntil(world,()=>!m.active,started+50);
  assert.equal(a.combat.fight.result,'win');assert.equal(a.character.experience,15);assert.equal(b.character.experience,0);
  assert.equal(m.engagedBy,null);assert.equal(world.snapshot(a.id).monsters[0].respawnInMs,60000);
  assert.equal(world.snapshot(a.id).monsters[0].hp,0);assert.deepEqual(world.snapshot(a.id).monsters,world.snapshot(b.id).monsters);
  const oldFight=a.combat.id;
  assert.equal(finish(world,a,killed),true);
  assert.equal(world.command(a.id,{type:'combatFinish',fightId:oldFight},killed),false);
  assert.equal(a.character.experience,15);assert.equal(map.clear(m.x,m.y),true);
  world.leave(a.id);world.leave(b.id);world.tick(killed+59999);assert.equal(m.active,false);
  world.tick(killed+60000);assert.equal(m.active,true);assert.equal(m.hp,m.maxHp);assert.equal(map.clear(m.x,m.y),false);
});
test('Respawn nie jest blokowany przez gracza na spawnie; korekta pozycji jest bezpieczna',()=>{
  const world=new WorldSession(twoMaps(),{random:()=>.5}),p=world.join(),m=world.monsters.get(wolfId);
  Object.assign(p,{x:m.x-60,y:m.y});
  assert.equal(engage(world,p,1000),true);auto(world,p,1000);
  const killed=runUntil(world,()=>!m.active,1050);
  assert.equal(finish(world,p,killed),true);
  Object.assign(p,{x:m.x,y:m.y});
  world.tick(killed+59999);assert.equal(m.active,false);
  world.tick(killed+60000);assert.equal(m.active,true);assert.ok(world.map.clear(p.x,p.y));assert.equal(p.positionVersion,1);
});
test('Potwór na innej mapie, nieznane ID i ściana między graczem a wilkiem blokują rozpoczęcie walki',()=>{
  const world=new WorldSession(twoMaps([{x:610,y:0,width:0.5,height:1280}]));
  const p=world.join(),m=world.monsters.get(wolfId);
  Object.assign(p,{x:m.x-70,y:m.y});
  assert.ok(world.map.clear(p.x,p.y));
  assert.equal(world.canStartMonster(p,m),false);
  engage(world,p,0);
  for(let i=0;i<100;i++)world.tick(i*50);
  assert.equal(m.active,true);assert.equal(p.combat,null);
  assert.equal(world.command(p.id,{type:'engageMonster',id:'brak'},5000),false);
  Object.assign(p,{mapKey:'mapa002',x:m.x-60,y:m.y});
  assert.equal(engage(world,p,5000),false);
  assert.equal(parseCommand('{"type":"testMonster","id":"mapa001:wilk:1"}'),null);
  assert.equal(parseCommand('{"type":"engageMonster","id":42}'),null);
  assert.deepEqual(parseCommand('{"type":"engageMonster","id":"mapa001:wilk:1","hp":0,"xp":9000}'),{type:'engageMonster',id:wolfId});
});
test('Prawdziwy WebSocket: prywatny stan pojedynku, wspólne życie wilka, odrębne mapy i czat', {timeout:10000},async t=>{
  const app=startMultiplayer({dbPath:':memory:',maps:twoMaps(),port:0,random:()=>.5});t.after(()=>app.close());
  await once(app.server,'listening');
  const url='ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH;
  const a=connect(url),b=connect(url);t.after(()=>{a.ws.terminate();b.ws.terminate();});
  const [wa,wb]=await Promise.all([a.take(m=>m.type==='welcome'),b.take(m=>m.type==='welcome')]);
  const p=app.world.players.get(wa.selfId),wolf=app.world.monsters.get(wolfId);
  Object.assign(p,{x:wolf.x-60,y:wolf.y});
  a.send({type:'engageMonster',id:wolfId});
  const first=await a.take(m=>m.type==='combatState'&&m.state?.phase==='fight');
  assert.equal(first.character.id,wa.selfId);assert.equal(first.state.result,null);
  const busy=await b.take(m=>m.type==='snapshot'&&m.monsters[0]?.engaged===true);
  assert.equal(busy.monsters[0].active,true);assert.equal('engagedBy' in busy.monsters[0],false);
  b.send({type:'combatAuto',fightId:first.state.id,enabled:true});
  await assert.rejects(b.take(m=>m.type==='combatState',150),/Nie otrzymano/);
  a.send({type:'combatAuto',fightId:first.state.id,enabled:true});
  const won=await a.take(m=>m.type==='combatState'&&m.state?.result==='win');
  assert.equal(won.character.experience,15);assert.equal(won.state.reward,15);
  a.send({type:'combatFinish',fightId:first.state.id});
  const closed=await a.take(m=>m.type==='combatState'&&m.state===null);assert.equal(closed.character.experience,15);
  const [sa,sb]=await Promise.all([a.take(m=>m.type==='snapshot'&&m.monsters[0]?.active===false),b.take(m=>m.type==='snapshot'&&m.monsters[0]?.active===false)]);
  assert.equal(sa.monsters[0].hp,0);assert.equal(sb.monsters[0].hp,0);
  assert.ok(sa.monsters[0].respawnInMs<=60000);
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
  const app=startMultiplayer({dbPath:':memory:',maps:twoMaps(),port:0,chatClock:()=>now});t.after(()=>app.close());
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
  const app=startMultiplayer({dbPath:':memory:',map:openMap(),port:0});t.after(()=>app.close());await once(app.server,'listening');
  class LocalSocket extends WebSocket{constructor(url){super(url,{origin:'http://localhost:5173'});}}
  let resolveHistory;const got=new Promise(r=>resolveHistory=r);
  const client=new MultiplayerClient({
    url:'ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH,
    WebSocketImpl:LocalSocket,onAuthRequired:()=>client.authenticate(registration()),onChatHistory:resolveHistory
  });t.after(()=>client.close());
  const packet=await got;assert.equal(packet.mapKey,'mapa001');assert.equal(client.ready,true);assert.deepEqual(packet.messages,[]);
});

test('Serwer rozlicza ręczne tury, blokuje powtórki, fałszywe umiejętności i cudze walki',()=>{
  const world=new WorldSession(twoMaps(),{random:()=>.5}),a=world.join(),b=world.join(),m=world.monsters.get(wolfId);
  Object.assign(a,{x:m.x-60,y:m.y});
  assert.equal(engage(world,a,1000),true);
  const c=a.combat,f=c.fight,initialHP=m.hp;
  assert.equal(f.turn,'player');
  assert.equal(attack(world,a,1000,{skillId:'nieznana'}),false);assert.equal(f.turns,0);
  assert.equal(world.command(b.id,{type:'combatAttack',fightId:c.id,turn:0},1000),false);
  assert.equal(attack(world,a,1000,{fightId:'zly'}),false);
  assert.equal(attack(world,a,1000),true);assert.ok(m.hp<initialHP);
  assert.equal(attack(world,a,1001,{turn:0}),false);
  assert.equal(attack(world,a,1001),false);
  assert.equal(world.command(a.id,{type:'combatFinish',fightId:c.id},1001),false);
  assert.equal(world.command(a.id,{type:'move',direction:'left'},1001),false);
  const at={x:a.x,y:a.y};world.tick(1349);assert.equal(f.turns,1);
  world.tick(1350);assert.equal(f.turns,2);assert.equal(a.x,at.x);assert.equal(a.y,at.y);
  assert.equal(f.turn,'player');
  const deadline=c.deadline;
  assert.equal(auto(world,a,1400,true),true);assert.equal(auto(world,a,1401,false),true);
  assert.equal(c.deadline,deadline);
  world.tick(deadline-1);assert.equal(f.turns,2);
  world.tick(deadline);assert.equal(f.turns,3);
  if(!f.result)assert.equal(auto(world,a,deadline,true),true);
  const won=f.result?deadline:runUntil(world,()=>f.result==='win',deadline+50);
  assert.equal(a.character.experience,15);
  assert.equal(attack(world,a,won),false);assert.equal(a.character.experience,15);
  assert.equal(finish(world,a,won),true);
});
test('Porażka przenosi do bazy, uwalnia wilka i kończy rekonwalescencję wyłącznie na serwerze',()=>{
  const world=new WorldSession(twoMaps(),{random:()=>.5}),a=world.join(),m=world.monsters.get(wolfId);
  Object.assign(a,{x:m.x-60,y:m.y});a.character.resources.hp.current=1;
  assert.equal(engage(world,a,1000),true);auto(world,a,1000);
  const lost=runUntil(world,()=>a.combat?.fight.result==='loss',1050);
  assert.equal(a.character.resources.hp.current,0);assert.equal(a.character.experience,0);
  assert.equal(m.active,true);assert.equal(m.engagedBy,null);assert.equal(m.hp,m.maxHp);
  assert.equal(finish(world,a,lost),true);assert.equal(a.mapKey,'mapa002');assert.equal(a.combat.phase,'recovery');
  assert.equal(world.command(a.id,{type:'move',direction:'right'},lost+100),false);
  world.tick(lost+59999);assert.equal(a.character.resources.hp.current,0);
  world.tick(lost+60000);assert.equal(a.combat,null);assert.equal(a.character.resources.hp.current,a.character.resources.hp.max);
});
test('Rozłączenie w trakcie pojedynku zwalnia rezerwację potwora bez EXP i bez respawnu',()=>{
  const world=new WorldSession(twoMaps(),{random:()=>.5}),a=world.join(),b=world.join(),m=world.monsters.get(wolfId);
  Object.assign(a,{x:m.x-60,y:m.y});Object.assign(b,{x:m.x-64,y:m.y});
  engage(world,a,1000);attack(world,a,1000);assert.ok(m.hp<m.maxHp);
  world.leave(a.id);assert.equal(a.character.experience,0);assert.equal(m.engagedBy,null);assert.equal(m.hp,m.maxHp);assert.equal(m.active,true);
  assert.equal(engage(world,b,1100),true);assert.equal(m.engagedBy,b.id);
});
test('Protokół przyjmuje wyłącznie intencję ataku, numer tury, identyfikator walki i dozwolone typy',()=>{
  const id='00000000-0000-4000-8000-000000000001';
  assert.deepEqual(parseCommand(JSON.stringify({type:'combatAttack',fightId:id,turn:0,damage:10000,xp:9000,side:'monster',skillId:null})),
    {type:'combatAttack',fightId:id,turn:0,skillId:null});
  for(const cmd of [{type:'combatAttack',fightId:id,turn:-1},{type:'combatAuto',fightId:id,enabled:'true'},
    {type:'combatAttack',fightId:id,turn:0,skillId:1},{type:'combatFinish',fightId:'brak'},{type:'killMonster',id:wolfId}]){
    assert.equal(parseCommand(JSON.stringify(cmd)),null);
  }
});
test('Widok walki online korzysta z istniejącej areny i logu, ale nie posiada metody obliczania ataku',async()=>{
  const {default:OnlineFightView}=await import('../src/multiplayer/OnlineFightView.js');
  const {arenaLayout}=await import('../src/ui/ArenaLayout.js');
  const {combatLogLines}=await import('../src/ui/CombatLog.js');
  const world=new WorldSession(twoMaps(),{random:()=>.5}),a=world.join(),m=world.monsters.get(wolfId);
  Object.assign(a,{x:m.x-60,y:m.y});engage(world,a,1000);
  const view=new OnlineFightView(JSON.parse(JSON.stringify(world.combat.packet(a,1000).state)));
  assert.equal(view.turn,'player');assert.equal(view.actor('monster').resources.hp.current,40);
  assert.equal(typeof view.attack,'undefined');assert.equal(view.getTarget('player'),'monster');
  assert.equal(arenaLayout(view,{x:0,y:0,width:400,height:300}).length,2);
  assert.equal(view.canUseSkill('player','crush'),false);
  attack(world,a,1000);
  const next=new OnlineFightView(JSON.parse(JSON.stringify(world.combat.packet(a,1000).state)));
  assert.ok(next.actor('monster').resources.hp.current<40);
  assert.ok(next.log.every(e=>combatLogLines(e).length>0));
  assert.equal(view.actor('monster').resources.hp.current,40);
});

test('Łupy z tabeli trafiają wyłącznie do torby zwycięzcy i tylko raz; wilk bez wpisów nic nie daje',()=>{
  const world=new WorldSession(twoMaps(),{random:()=>.5}),a=world.join(),b=world.join(),m=world.monsters.get(wolfId);
  const qty=p=>p.inventory.pages.flat().filter(e=>e?.id==='health_small').reduce((n,e)=>n+e.quantity,0);
  const before=qty(a),other=qty(b);
  Object.assign(a,{x:m.x-60,y:m.y});engage(world,a,1000);
  // Wpis tylko w teście, bez zmieniania produkcyjnej tabeli wilka.
  a.combat.fight.actor('monster').loot=[{id:'health_small',quantity:2,chance:100},{id:'health_large',quantity:3,chance:0}];
  auto(world,a,1000);const won=runUntil(world,()=>a.combat.fight.result==='win',1050);
  assert.equal(qty(a),before+2);assert.equal(qty(b),other);
  assert.deepEqual(a.combat.loot,[{id:'health_small',quantity:2}]);
  for(let i=0;i<10;i++)world.tick(won+i*50);
  assert.equal(qty(a),before+2);assert.equal(a.character.experience,15);
});
test('Adapter klienta pokazuje walkę z decyzji serwera, wysyła intencje, zamyka dopiero po potwierdzeniu',async()=>{
  const {default:OnlineScene}=await import('../src/multiplayer/OnlineScene.js');
  const sent=[],events=[];
  const scene={combat:null,combatPanel:null,combatSelection:null,time:{now:0},input:{keyboard:{resetKeys(){}}},
    zatrzymajRuch(){},zamknijPanelWalki(){events.push('close');this.combatPanel=null;}};
  const adapter=Object.assign(Object.create(OnlineScene.prototype),{
    scene,combatVersion:0,combatId:null,combatPhase:null,net:{send(c){sent.push(c);return true;}},
    applyCharacter(c){scene.postacGracza=c;},
    createCombatPanel(){events.push('open');return {
      renderFight(f){events.push(f.result??'fight');},renderRecovery(seconds){events.push(seconds);}
    };}
  });
  const world=new WorldSession(twoMaps(),{random:()=>.5}),a=world.join(),m=world.monsters.get(wolfId);
  Object.assign(a,{x:m.x-60,y:m.y});engage(world,a,1000);
  const packet=()=>JSON.parse(JSON.stringify(world.combat.packet(a,world.now)));
  adapter.applyCombat(packet());assert.deepEqual(events,['open','fight']);
  assert.equal(adapter.attack(),true);assert.equal(sent[0].type,'combatAttack');
  assert.equal(a.combat.fight.turns,0); // sam klik klienta nie zmienia serwera
  assert.equal(world.command(a.id,sent[0],1000),true);
  adapter.applyCombat(packet());assert.equal(scene.combat.turns,1);
  assert.equal(adapter.toggleAuto(),true);world.command(a.id,sent.at(-1),1000);
  const won=runUntil(world,()=>a.combat.fight.result==='win',1050);
  adapter.applyCombat(packet());assert.equal(scene.combat.result,'win');assert.equal(scene.postacGracza.experience,15);
  assert.equal(adapter.finishCombat(),true);assert.notEqual(scene.combatPanel,null);
  world.command(a.id,sent.at(-1),won);adapter.applyCombat(packet());
  assert.equal(scene.combatPanel,null);assert.equal(scene.combat,null);assert.equal(events.at(-1),'close');
});

test('Walidacja rejestracji: jednoznaczne loginy, nicki i pięć profesji; hasło nie jest zmieniane',async()=>{
  const {parseAuth}=await import('../src/multiplayer/AuthProtocol.js');
  const raw={type:'register',login:' Test_01 ',password:' Haslo Test ',nickname:'  Łowca   Świata ',profession:'mag'};
  const parsed=parseAuth(JSON.stringify(raw));
  assert.deepEqual(parsed,{type:'register',login:'test_01',password:' Haslo Test ',nickname:'Łowca Świata',profession:'mag'});
  for(const bad of [{login:'a'},{login:'a..bc'},{password:'123'},{nickname:'<script>'},{profession:'__proto__'}])
    assert.equal(parseAuth(JSON.stringify({...raw,...bad})),null);
  assert.deepEqual(parseAuth(JSON.stringify({type:'login',login:'TEST_01',password:' Haslo Test ',xp:1000})),
    {type:'login',login:'test_01',password:' Haslo Test '});
});
test('SQLite przechowuje tylko losowo solone skróty haseł, sprawdza duplikaty loginu i nicku',async t=>{
  const {AccountStore}=await import('../server/AccountStore.js');
  const store=new AccountStore(':memory:');t.after(()=>store.close());
  const first={login:'pierwszy',password:'ToJestTest123',nickname:'Evan Test',profession:'mag'};
  const second={...first,login:'drugi',nickname:'Drugi Test'};
  const a=await store.register(first),b=await store.register(second);
  assert.equal(a.record.character.profession,'mag');assert.notEqual(a.record.character.id,b.record.character.id);
  const rows=store.db.prepare('SELECT password_salt,password_hash FROM accounts ORDER BY login').all();
  assert.equal(rows[0].password_salt.length,16);assert.equal(rows[0].password_hash.length,64);
  assert.notDeepEqual(rows[0].password_salt,rows[1].password_salt);assert.notDeepEqual(rows[0].password_hash,rows[1].password_hash);
  assert.equal((await store.register({...first,nickname:'Inny Nick'})).error,'Ten login jest już zajęty.');
  assert.equal((await store.register({...first,login:'trzeci',nickname:'EVAN TEST'})).error,'Ten nick jest już zajęty.');
  assert.ok((await store.login({login:'pierwszy',password:'ZleHaslo123'})).error);
  assert.ok((await store.login({login:'nieistnieje',password:'ZleHaslo123'})).error);
  assert.equal((await store.login(first)).record.character.id,a.record.character.id);
});
test('WebSocket bez konta nie widzi świata ani czatu; poprawne logowanie blokuje drugie okno tego samego konta', {timeout:10000},async t=>{
  const app=startMultiplayer({dbPath:':memory:',maps:twoMaps(),port:0});t.after(()=>app.close());
  await once(app.server,'listening');const url='ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH;
  const raw=connect(url,null);t.after(()=>raw.ws.terminate());
  assert.equal((await raw.take(m=>m.type==='authRequired')).version,PROTOCOL_VERSION);
  assert.equal(app.world.players.size,0);
  raw.send({type:'move',direction:'right'});
  await raw.take(m=>m.type==='authError');
  await assert.rejects(raw.take(m=>m.type==='welcome'||m.type==='snapshot',200),/Nie otrzymano/);
  const details=registration(),a=connect(url,details);t.after(()=>a.ws.terminate());
  const wa=await a.take(m=>m.type==='welcome');
  a.send({type:'chat',channel:'Ogólny',body:'Hello authenticated'});
  await a.take(m=>m.type==='chat');
  await assert.rejects(raw.take(m=>['welcome','snapshot','chat','chatHistory'].includes(m.type),200),/Nie otrzymano/);
  const same=connect(url,{type:'login',login:details.login,password:details.password});
  t.after(()=>same.ws.terminate());
  assert.match((await same.take(m=>m.type==='authError')).message,/już zalogowane/);
  assert.equal(app.world.players.size,1);
  a.send({type:'logout'});
  await a.take(m=>m.type==='loggedOut');
  assert.equal(app.world.players.size,0);
  same.send({type:'login',login:details.login,password:details.password});
  assert.equal((await same.take(m=>m.type==='welcome')).selfId,wa.selfId);
});
test('Prawdziwa baza plikowa: EXP z walki, HP, torby, profesja i pozycja przetrwają restart serwera', {timeout:15000},async t=>{
  const {mkdtempSync,rmSync}=await import('node:fs');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const dir=mkdtempSync(join(tmpdir(),'ardea-account-')),dbPath=join(dir,'test.sqlite');
  let app;
  t.after(async()=>{if(app)await app.close();rmSync(dir,{recursive:true,force:true});});
  const start=async()=>{
    app=startMultiplayer({dbPath,maps:twoMaps(),port:0,random:()=>.5});
    await once(app.server,'listening');return 'ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH;
  };
  let url=await start();
  const details={...registration(),profession:'wojownik'};
  const a=connect(url,details);const welcome=await a.take(m=>m.type==='welcome');
  const p=app.world.players.get(welcome.selfId),wolf=app.world.monsters.get(wolfId);
  Object.assign(p,{x:wolf.x-60,y:wolf.y});
  a.send({type:'engageMonster',id:wolfId});
  const initial=await a.take(m=>m.type==='combatState'&&m.state?.phase==='fight');
  a.send({type:'combatAuto',fightId:initial.state.id,enabled:true});
  const won=await a.take(m=>m.type==='combatState'&&m.state?.result==='win');
  assert.equal(won.character.experience,15);
  a.send({type:'combatFinish',fightId:initial.state.id});
  const closed=await a.take(m=>m.type==='combatState'&&m.state===null);
  assert.equal(closed.character.experience,15);
  // Zmiana torby pochodzi z serwera (ekwipunek online nadal tylko podgląd).
  p.inventory.add('health_small',2);
  Object.assign(p,{x:720,y:1200});
  await new Promise(r=>setTimeout(r,220));
  a.send({type:'go',x:720,y:1256});
  const otherMap=await a.take(m=>m.type==='snapshot'&&m.players[0]?.mapKey==='mapa002');
  const destination=otherMap.players[0];
  const finalCharacter=JSON.parse(JSON.stringify(p.character));
  // Zatrzymanie procesu symuluje normalny restart; wszystkie dane są na dysku.
  await app.close();a.ws.terminate();
  url=await start();
  const b=connect(url,{type:'login',login:details.login,password:details.password});
  t.after(()=>b.ws.terminate());
  const restored=await b.take(m=>m.type==='welcome');
  assert.equal(restored.selfId,welcome.selfId);assert.deepEqual(restored.character,finalCharacter);
  assert.equal(restored.character.experience,15);assert.equal(restored.character.profession,details.profession);
  const snap=await b.take(m=>m.type==='snapshot');
  assert.equal(snap.players[0].mapKey,'mapa002');assert.equal(snap.players[0].x,destination.x);assert.equal(snap.players[0].y,destination.y);
});
test('Porażki nie da się ominąć przez ponowne logowanie ani restart', {timeout:15000},async t=>{
  const {mkdtempSync,rmSync}=await import('node:fs');
  const {join}=await import('node:path');const {tmpdir}=await import('node:os');
  const dir=mkdtempSync(join(tmpdir(),'ardea-recovery-')),dbPath=join(dir,'test.sqlite');
  let epoch=1000000,app;
  t.after(async()=>{if(app)await app.close();rmSync(dir,{recursive:true,force:true});});
  const start=async()=>{
    app=startMultiplayer({dbPath,maps:twoMaps(),port:0,random:()=>.5,wallClock:()=>epoch});
    await once(app.server,'listening');return 'ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH;
  };
  let url=await start();
  const details=registration(),a=connect(url,details);
  const welcome=await a.take(m=>m.type==='welcome');
  const p=app.world.players.get(welcome.selfId),wolf=app.world.monsters.get(wolfId);
  Object.assign(p,{x:wolf.x-60,y:wolf.y});p.character.resources.hp.current=1;
  a.send({type:'engageMonster',id:wolfId});
  const initial=await a.take(m=>m.type==='combatState'&&m.state?.phase==='fight');
  a.send({type:'combatAuto',fightId:initial.state.id,enabled:true});
  const lost=await a.take(m=>m.type==='combatState'&&m.state?.result==='loss');assert.equal(lost.character.resources.hp.current,0);
  // Zamykamy serwer przed kliknięciem „Zakończ walkę”.
  await app.close();a.ws.terminate();
  epoch+=30000;url=await start();
  const credentials={type:'login',login:details.login,password:details.password};
  const b=connect(url,credentials);
  const recovering=await b.take(m=>m.type==='combatState'&&m.state?.phase==='recovery');
  assert.ok(recovering.state.remainingMs>29000&&recovering.state.remainingMs<=30000);
  assert.equal(recovering.character.resources.hp.current,0);
  const snap=await b.take(m=>m.type==='snapshot');assert.equal(snap.players[0].mapKey,'mapa002');
  b.send({type:'logout'});await b.take(m=>m.type==='loggedOut');
  epoch+=30001;await app.close();b.ws.terminate();
  url=await start();const c=connect(url,credentials);t.after(()=>c.ws.terminate());
  const restored=await c.take(m=>m.type==='welcome');
  assert.equal(restored.character.resources.hp.current,restored.character.resources.hp.max);
  assert.equal(restored.character.experience,0);
  assert.equal(app.world.players.get(restored.selfId).combat,null);
});

test('Ekran logowania wysyła wyłącznie formularz konta, czyści hasło, blokuje klawiaturę gry i przywraca ją po wejściu',async()=>{
  const {default:LoginPanel}=await import('../src/ui/LoginPanel.js');
  const previous=globalThis.document,oldWindow=globalThis.window;
  class FakeNode{
    constructor(tag){this.tagName=tag;this.style={};this.children=[];this.value='';this.listeners={};}
    append(...nodes){this.children.push(...nodes);}
    setAttribute(k,v){this[k]=v;}
    addEventListener(k,f){this.listeners[k]=f;}
    remove(){this.removed=true;}
    focus(){this.focused=true;}
  }
  globalThis.document={createElement:tag=>new FakeNode(tag)};
  globalThis.window={location:{reload(){}}};
  try{
    const keyboard={enabled:true,resetKeys(){},disableGlobalCapture(){},enableGlobalCapture(){}};
    const canvas=new FakeNode('canvas');canvas.parentElement=new FakeNode('div');
    const sent=[],panel=new LoginPanel({game:{canvas},input:{keyboard}},cmd=>{sent.push(cmd);return true;});
    assert.equal(keyboard.enabled,false);assert.equal(panel.submit.disabled,true);
    panel.authRequired();assert.equal(panel.submit.disabled,false);
    panel.setMode('register');panel.login.value='konto_test';panel.password.value='TajneHaslo123';panel.nickname.value='Evan Test';panel.profession.value='mag';
    panel.send();
    assert.deepEqual(sent,[{type:'register',login:'konto_test',password:'TajneHaslo123',nickname:'Evan Test',profession:'mag'}]);
    assert.equal(panel.password.value,'');assert.equal(panel.submit.disabled,true);
    panel.error('Nick zajęty');panel.setMode('login');panel.password.value='TajneHaslo123';panel.send();
    assert.deepEqual(sent.at(-1),{type:'login',login:'konto_test',password:'TajneHaslo123'});
    panel.hide();assert.equal(panel.root.style.display,'none');assert.equal(keyboard.enabled,true);
    panel.disconnected('Rozłączono');assert.equal(keyboard.enabled,false);assert.equal(panel.retry.style.display,'block');
    panel.destroy();assert.equal(panel.root.removed,true);
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
    if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;}
});
