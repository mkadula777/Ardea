import PlayerStats from '../src/player/PlayerStats.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {PVP_ZONES,WORLD_TIME_ZONE,worldDaylight,zoneState,normalizePvpZone,zoneNotice} from '../src/world/PvpZones.js';
import {pvpConsentView,updatePvpConsent,allowsPvp,PVP_DISABLE_DELAY_MS} from '../src/world/PvpConsent.js';
import {mapInfo} from '../src/world/MapCatalog.js';
import {WorldMap} from '../server/WorldMap.js';
import {WorldSession} from '../server/WorldSession.js';
import {AccountStore} from '../server/AccountStore.js';
import {parseCommand,PROTOCOL_VERSION} from '../src/multiplayer/Protocol.js';
import {SETTINGS_TABS,pvpConsentLabel} from '../src/ui/SettingsTabs.js';
const at=Date.parse;
const tiled=properties=>({width:75,height:75,tilewidth:32,tileheight:32,properties,layers:[{type:'objectgroup',name:'kolizje',objects:[]}]});
const world=options=>new WorldSession(new Map(['mapa001','mapa002'].map(key=>[key,new WorldMap(tiled(),{key})])),options);

test('Cztery sezony: granice świt/zmierzch w Warszawie, zielona i czerwona bez zmian',()=>{
  assert.equal(WORLD_TIME_ZONE,'Europe/Warsaw');
  for(const [date,offset,dawn,dusk,season] of [
    ['2027-01-15','+01:00','08','17','winter'],
    ['2027-04-15','+02:00','07','19','spring'],
    ['2027-07-15','+02:00','06','20','summer'],
    ['2027-10-15','+02:00','07','18','autumn']
  ]){
    const first=at(date+'T'+dawn+':00:00'+offset),last=at(date+'T'+dusk+':00:00'+offset);
    assert.equal(worldDaylight(first-1).night,true);
    assert.equal(worldDaylight(first).night,false);
    assert.equal(worldDaylight(first).season,season);
    assert.equal(worldDaylight(last-1).night,false);
    assert.equal(worldDaylight(last).night,true);
    assert.equal(zoneState('disputed',first).mode,'disputed');
    assert.equal(zoneState('disputed',last).mode,'open');
    for(const t of [first-1,first,last-1,last]){
      assert.equal(zoneState('safe',t).mode,'safe');assert.equal(zoneState('open',t).mode,'open');
    }
    assert.equal(zoneState('disputed',last-60001).warning,false);
    assert.equal(zoneState('disputed',last-60000).warning,true);
    assert.equal(zoneState('disputed',last).warning,false);
  }
});

test('DST CET/CEST oraz zmiana sezonu o północy nie przesuwają świtu',()=>{
  for(const [t,next] of [
    ['2027-03-27T23:59:00+01:00','2027-03-28T07:00:00+02:00'],
    ['2027-10-30T23:59:00+02:00','2027-10-31T07:00:00+01:00'],
    ['2027-02-28T23:59:00+01:00','2027-03-01T07:00:00+01:00'],
    ['2027-05-31T23:59:00+02:00','2027-06-01T06:00:00+02:00'],
    ['2027-11-30T23:59:00+01:00','2027-12-01T08:00:00+01:00'],
    ['2027-12-31T23:59:00+01:00','2028-01-01T08:00:00+01:00']
  ])assert.equal(worldDaylight(at(t)).nextChangeAt,at(next));
});

test('Katalog i Tiled obsługują trzy typy; stara właściwość safe nadal respektowana',()=>{
  assert.equal(mapInfo('mapa001',tiled()).pvpZone,'safe');
  assert.equal(mapInfo('mapa002',tiled()).pvpZone,'disputed');
  assert.equal(mapInfo('mapa002',tiled([{name:'safeZone',value:false}])).pvpZone,'disputed');
  assert.equal(mapInfo('mapa002',tiled([{name:'safeZone',value:true}])).pvpZone,'safe');
  assert.equal(mapInfo('mapa001',tiled([{name:'pvpZone',value:'red'}])).pvpZone,'open');
  assert.equal(mapInfo('custom',tiled([{name:'strefaPvP',value:'żółta'}])).safe,false);
  assert.equal(mapInfo('custom',tiled()).pvpZone,'safe');
  assert.equal(normalizePvpZone('__proto__'),null);assert.equal(normalizePvpZone('constructor'),null);
  assert.equal(Object.keys(PVP_ZONES).length,3);
});

test('Zgoda domyślnie wyłączona, wyłączenie po 30 s, ponowienie nie resetuje timera, możliwe anulowanie',()=>{
  const character={},start=100000;
  assert.deepEqual(pvpConsentView(character,start),{enabled:false,pending:false,remainingMs:0});
  assert.equal(updatePvpConsent(character,false,start),false);
  assert.equal(updatePvpConsent(character,true,start),true);
  assert.equal(updatePvpConsent(character,false,start+10),true);
  assert.equal(character.pvpConsent.disableAt,start+10+PVP_DISABLE_DELAY_MS);
  assert.equal(updatePvpConsent(character,false,start+1000),false);
  assert.deepEqual(pvpConsentView(character,start+30009),{enabled:true,pending:true,remainingMs:1});
  assert.deepEqual(pvpConsentView(character,start+30010),{enabled:false,pending:false,remainingMs:0});
  assert.equal(updatePvpConsent(character,true,start+40000),true);
  updatePvpConsent(character,false,start+41000);
  assert.equal(updatePvpConsent(character,true,start+42000),true);
  assert.deepEqual(pvpConsentView(character,start+80000),{enabled:true,pending:false,remainingMs:0});
});

test('Serwer rozstrzyga strefę, zgody dwóch inicjujących i blokuje atak bez wymaganej zgody',()=>{
  let t=at('2027-01-01T16:59:30+01:00');
  const w=world({wallClock:()=>t}),a=w.join(),b=w.join();
  assert.equal(w.snapshot(a.id).mapZone.mode,'safe');
  w.command(a.id,{type:'pvpConsent',enabled:true},0);
  w.command(b.id,{type:'pvpConsent',enabled:true},0);
  assert.equal(w.allowsPvpByZone(a,b),false);
  a.mapKey=b.mapKey='mapa002';
  assert.equal(w.snapshot(a.id).mapZone.warning,true);
  assert.equal(w.allowsPvpByZone(a,b),true);
  w.command(b.id,{type:'pvpConsent',enabled:false},0);
  assert.equal(w.allowsPvpByZone(a,b),true);
  t+=30000;
  assert.equal(w.snapshot(a.id).mapZone.mode,'open');
  assert.equal(w.snapshot(b.id).pvpConsent.enabled,false);
  assert.equal(w.allowsPvpByZone(a,b),true);
  t=at('2027-01-02T08:00:00+01:00');
  assert.equal(w.snapshot(a.id).mapZone.mode,'disputed');
  assert.equal(w.allowsPvpByZone(a,b),false);
  assert.equal(w.allowsPvpByZone(a,a),false);
  assert.equal(w.command(a.id,{type:'engagePlayer',targetId:b.id},0),false);
  assert.equal(a.combat,null);assert.equal(b.combat,null);
  assert.ok(w.snapshot(a.id).players.every(p=>!Object.hasOwn(p,'pvpConsent')));
  assert.equal(Object.hasOwn(w.snapshot(),'pvpConsent'),false);
});

test('Zmiana zgody niedostępna podczas walki, łupu, śmierci; zmiana nie narusza rewizji ekwipunku',()=>{
  const w=world({wallClock:()=>1000}),p=w.join(),ver=p.combatVersion;
  p.combat={};assert.equal(w.pvpConsentAction(p.id,true).ok,false);p.combat=null;
  p.lootDelivery={pending:[{}]};assert.equal(w.pvpConsentAction(p.id,true).ok,false);p.lootDelivery=null;
  p.character.resources.hp.current=0;assert.equal(w.pvpConsentAction(p.id,true).ok,false);
  p.character.resources.hp.current=1;assert.equal(w.pvpConsentAction(p.id,true).ok,true);
  assert.equal(p.combatVersion,ver);
  assert.equal(w.pvpConsentAction(p.id,'true').ok,false);
});

test('Zapis SQLite przenosi zgodę i faktyczne odliczanie przez wylogowanie',async()=>{
  const store=new AccountStore(':memory:');
  try{
    let t=at('2027-01-01T12:00:00+01:00');
    const w=world({wallClock:()=>t});
    const {record}=await store.register({login:'pvptest',password:'TestPassword123',nickname:'PvP Test',profession:'wojownik'});
    const p=w.join(record);
    assert.equal(w.pvpConsentAction(p.id,true).ok,true);
    assert.equal(w.pvpConsentAction(p.id,false).consent.remainingMs,30000);
    store.save(p);w.leave(p.id);
    t+=15000;
    const q=w.join((await store.login({login:'pvptest',password:'TestPassword123'})).record);
    assert.equal(q.id,p.id);assert.equal(w.snapshot(q.id).pvpConsent.remainingMs,15000);
    t+=15000;assert.equal(w.snapshot(q.id).pvpConsent.enabled,false);
  }finally{store.close();}
});

test('Protokół 15: klient nie narzuca stref, czasu, cudzej postaci ani terminu zgody',()=>{
  assert.equal(PROTOCOL_VERSION,15);
  const parse=x=>parseCommand(JSON.stringify(x));
  assert.deepEqual(parse({type:'pvpConsent',enabled:true,targetId:'other',disableAt:0,zone:'open'}),{type:'pvpConsent',enabled:true});
  assert.equal(parse({type:'pvpConsent',enabled:1}),null);
  assert.equal(parse({type:'zoneChange',mode:'open'}),null);
  assert.equal(parse({type:'engagePlayer',targetId:'x'}),null);
  assert.equal(allowsPvp('safe',{},{}),false);
  assert.equal(allowsPvp('open',{},{}),true);
});

test('Zegar testowy stref jest oddzielony od zegara zgody',()=>{
  let real=100000,zone=at('2027-01-01T16:59:50+01:00');
  const w=world({wallClock:()=>real,zoneClock:()=>zone}),p=w.join();p.mapKey='mapa002';
  w.pvpConsentAction(p.id,true);w.pvpConsentAction(p.id,false);
  zone+=60000;
  assert.equal(w.snapshot(p.id).mapZone.mode,'open');
  assert.equal(w.snapshot(p.id).pvpConsent.remainingMs,30000);
  real+=30000;assert.equal(w.snapshot(p.id).pvpConsent.enabled,false);
});

test('Komunikat zmierzchu jednokrotny, zmiana na świt, zakładki ustawień i licznik',()=>{
  const dusk=at('2027-01-01T17:00:00+01:00');
  const zone={mapKey:'mapa002',...zoneState('disputed',dusk-60000)};
  const first=zoneNotice(zone,null,null);assert.match(first.message,/strefy sporne/);
  assert.equal(zoneNotice(zone,zone,first.lastWarningAt).message,null);
  const night={mapKey:'mapa002',...zoneState('disputed',dusk)};
  assert.match(zoneNotice(night,zone,first.lastWarningAt).message,/zmierzch/);
  assert.equal(zoneNotice(night,night,first.lastWarningAt).message,null);
  const dawn={mapKey:'mapa002',...zoneState('disputed',at('2027-01-02T08:00:00+01:00'))};
  assert.match(zoneNotice(dawn,night,first.lastWarningAt).message,/świt/);
  assert.deepEqual(SETTINGS_TABS.map(x=>x[0]),['graphics','gameplay','social','controls']);
  assert.match(pvpConsentLabel({enabled:true,pending:true,remainingMs:29001}),/30 s/);
  assert.match(pvpConsentLabel({enabled:false,pending:false}),/WYŁ/);
  assert.match(pvpConsentLabel(null,true),/zapisywanie/);
});

test('Adapter klienta otrzymuje prywatną zgodę i wyświetla zmianę strefy tylko z poprawnego snapshotu',async()=>{
  const {default:OnlineScene}=await import('../src/multiplayer/OnlineScene.js');
  const log=[],colors=[];
  const scene={chatPanel:{addMessage(_n,body){log.push(body);}},hudBar:{setZone(z){colors.push(z.mode);}},odswiezZgodePvP(){}};
  const client=Object.assign(Object.create(OnlineScene.prototype),{scene,mapZone:null,lastZoneWarningAt:null,pvpConsent:null,pvpConsentPending:null});
  const dusk=at('2027-01-01T17:00:00+01:00'),self={mapKey:'mapa002'};
  const snap={mapZone:{mapKey:'mapa002',...zoneState('disputed',dusk-20000)},pvpConsent:{enabled:true,pending:true,remainingMs:20000}};
  client.applyZoneSnapshot(snap,self);client.applyZoneSnapshot(snap,self);
  assert.equal(log.length,1);assert.deepEqual(colors,['disputed','disputed']);
  assert.deepEqual(client.pvpConsent,snap.pvpConsent);
  client.applyZoneSnapshot({mapZone:{...snap.mapZone,mapKey:'mapa001',mode:'open'}},self);
  assert.equal(client.mapZone.mode,'disputed');
  client.applyZoneSnapshot({mapZone:{mapKey:'mapa002',...zoneState('disputed',dusk)}},self);
  assert.equal(client.mapZone.mode,'open');assert.equal(log.length,2);
  client.applyPvpConsentResult({ok:true,consent:{enabled:false,pending:false,remainingMs:0},message:'Zgoda zapisana'});
  assert.equal(client.pvpConsent.enabled,false);assert.equal(client.pvpConsentPending,null);
});

test('Transport klienta odbiera potwierdzenie PvP dopiero po zalogowaniu i wysyła tylko intencję',async()=>{
  const {default:MultiplayerClient}=await import('../src/multiplayer/MultiplayerClient.js');
  class FakeSocket{
    constructor(){this.readyState=1;this.bufferedAmount=0;this.handlers={};this.sent=[];}
    addEventListener(name,fn){this.handlers[name]=fn;}
    receive(m){this.handlers.message({data:JSON.stringify(m)});}
    send(s){this.sent.push(JSON.parse(s));}
    close(){this.readyState=3;}
  }
  const results=[],client=new MultiplayerClient({url:'ws://test.invalid/',WebSocketImpl:FakeSocket,onPvpConsentResult:m=>results.push(m)});
  const result={type:'pvpConsentResult',ok:true,consent:{enabled:true,pending:false,remainingMs:0},message:'Zapisano.'};
  client.socket.receive(result);assert.equal(results.length,0);
  assert.equal(client.send({type:'pvpConsent',enabled:true}),false);
  client.socket.receive({type:'welcome',version:PROTOCOL_VERSION,selfId:'self',character:{}});
  assert.equal(client.send({type:'pvpConsent',enabled:true}),true);
  assert.deepEqual(client.socket.sent,[{type:'pvpConsent',enabled:true}]);
  client.socket.receive(result);assert.deepEqual(results,[result]);client.close();
});


test('Kropka HUD i nazwa lokacji używają tego samego koloru strefy, bez zmian współrzędnych',async()=>{
  const {default:HUDBar}=await import('../src/ui/HUDBar.js');
  const hud=Object.assign(Object.create(HUDBar.prototype),{
    zoneDot:{style:{}},locationName:{style:{}},locationCoords:{},location:{},
  });
  hud.setLocation({name:'Mapa testowa',coords:'12,34',text:'Mapa testowa 12,34'});
  for(const [mode,zone] of Object.entries(PVP_ZONES)){
    hud.setZone({mode,mapKey:'mapa002'});
    assert.equal(hud.zoneDot.style.display,'block');
    assert.equal(hud.zoneDot.style.backgroundColor,zone.color);
    assert.equal(hud.zoneDot.style.color,zone.color);
    assert.equal(hud.locationName.style.color,zone.color);
    assert.equal(hud.location.title,'Mapa testowa 12,34 · '+zone.label);
    assert.equal(hud.locationData.text,'Mapa testowa 12,34');
    assert.equal(hud.locationCoords.textContent,'12,34');
  }
  hud.setZone(null);
  assert.equal(hud.zoneDot.style.display,'none');
  assert.equal(hud.locationName.style.color,'#f3e7d0');
  assert.equal(hud.location.title,'Mapa testowa 12,34');
});

const night=at('2027-01-01T22:00:00+01:00');
const daylight=at('2027-01-01T12:00:00+01:00');
const duel=(options={})=>{
  const w=world({wallClock:()=>night,random:()=>.9,...options}),a=w.join(),b=w.join();
  Object.assign(a,{mapKey:'mapa002',x:200,y:200});Object.assign(b,{mapKey:'mapa002',x:232,y:200});
  const engage=()=>w.command(a.id,{type:'engagePlayer',targetId:b.id},w.now);
  return {w,a,b,engage};
};
const attackCmd=(p,fields={})=>({type:'combatAttack',fightId:p.combat.id,turn:p.combat.fight.turns,...fields});
const owner=g=>g.players.find(p=>g.actorIds.get(p.id)===g.fight.turn);
test('9B: parser przyjmuje wyłącznie ID celu, ignoruje próby narzucenia trybu, poziomu i miejsca',()=>{
  const {a}=duel();
  assert.deepEqual(parseCommand(JSON.stringify({type:'engagePlayer',targetId:a.id,mode:'quick',level:200,zone:'open',x:0})),
    {type:'engagePlayer',targetId:a.id});
  for(const id of [null,1,'bad',{}])assert.equal(parseCommand(JSON.stringify({type:'engagePlayer',targetId:id})),null);
});
test('9B: serwer blokuje zieloną, żółtą bez dwóch zgód, zbyt duży dystans, ścianę i własną drużynę',()=>{
  let t=daylight;
  const {w,a,b,engage}=duel({wallClock:()=>t});
  a.mapKey=b.mapKey='mapa001';assert.equal(engage(),false);
  a.mapKey=b.mapKey='mapa002';assert.equal(engage(),false);
  w.pvpConsentAction(a.id,true);assert.equal(engage(),false);
  w.pvpConsentAction(b.id,true);
  b.x=400;assert.equal(engage(),false);b.x=232;
  b.mapKey='mapa001';assert.equal(engage(),false);b.mapKey='mapa002';
  const map=w.maps.get('mapa002');map.staticObstacles.push({x:215,y:190,width:2,height:50});
  assert.equal(engage(),false);map.staticObstacles.pop();
  assert.equal(w.command(a.id,{type:'engagePlayer',targetId:a.id},0),false);
  b.combat={};assert.equal(engage(),false);b.combat=null;
  b.lootDelivery={pending:[{}]};assert.equal(engage(),false);b.lootDelivery=null;
  b.character.resources.hp.current=0;assert.equal(engage(),false);b.character.resources.hp.current=120;
  assert.equal(w.party.invite(a.id,b.id,0),true);
  assert.equal(w.party.respond(b.id,w.party.invites.get(b.id).token,true,0),true);
  assert.equal(engage(),false);assert.match(w.pvpCombat.rejection(a,b),/własnej drużyny/);
  w.party.remove(a.id);assert.equal(engage(),true);
});
test('9B: czerwona bez zgody, kamraci nie są odporni, obie strony mają własny widok i 10 sekund',async()=>{
  const {w,a,b,engage}=duel();
  a.character.social={friends:[{id:b.id,confirmed:true}]};b.character.social={friends:[{id:a.id,confirmed:true}]};
  a.input='up';b.route=[{x:264,y:200}];
  assert.equal(engage(),true);
  const g=a.combat.pvp;
  assert.equal(g,b.combat.pvp);assert.equal(a.input,null);assert.deepEqual(b.route,[]);
  assert.equal(w.snapshot(a.id).players.find(p=>p.id===b.id).busy,true);
  for(const [self,enemy] of [[a,b],[b,a]]){
    const packet=w.combat.packet(self,0),s=packet.state;
    assert.equal(s.pvp,true);assert.equal(s.id,g.id);assert.equal(s.turnTimeMs,10000);
    assert.equal(s.deadlineInMs,10000);assert.equal(s.canGroupAuto,false);
    assert.equal(s.actors.player.nickname,self.nickname);assert.equal(s.actors.monster.nickname,enemy.nickname);
    assert.equal(s.actors.monster.texture,'hero');assert.equal(s.actors.monster.hpPercent,100);
    for(const key of ['resources','combatStats','profession','inventory','equipment','id'])assert.equal(Object.hasOwn(s.actors.monster,key),false);
    assert.equal(s.actors.player.resources.hp.max,self.character.resources.hp.max);
    assert.equal(s.formations.player[0].id,'player');assert.equal(s.formations.player[0].team,'player');
    assert.equal(s.formations.monster[0].id,'monster');assert.equal(s.formations.monster[0].team,'monster');
    assert.equal(s.playerTarget,'monster');
    const {default:OnlineFightView}=await import('../src/multiplayer/OnlineFightView.js');
    assert.equal(new OnlineFightView(s).pvp,true);
  }
  assert.notEqual(w.combat.packet(a,0).state.turn,w.combat.packet(b,0).state.turn);
  assert.equal(w.command(a.id,{type:'go',x:500,y:500},0),false);
  assert.equal(w.command(a.id,{type:'engagePlayer',targetId:b.id},0),false);
  assert.equal(w.pvpConsentAction(a.id,true).ok,false);
  const c=w.join();c.mapKey='mapa002';c.x=220;c.y=200;
  assert.equal(w.command(c.id,{type:'engagePlayer',targetId:a.id},0),false);
  assert.equal(c.combat,null);
});
test('9B: kolejka tur, brak szybkiej walki, walidacja ID/turn/skill/target/deadline',()=>{
  const {w,a,b,engage}=duel();assert.equal(engage(),true);
  const g=a.combat.pvp,first=owner(g),second=first===a?b:a;
  for(const p of [a,b]){
    assert.equal(w.command(p.id,{type:'combatAuto',fightId:g.id,enabled:true},0),false);
    assert.equal(w.command(p.id,{type:'combatGroupAuto',fightId:g.id},0),false);
    assert.equal(w.command(p.id,{type:'combatFinish',fightId:g.id},0),false);
  }
  assert.equal(w.command(second.id,attackCmd(second),0),false);
  assert.equal(w.command(first.id,attackCmd(first,{fightId:'wrong'}),0),false);
  assert.equal(w.command(first.id,attackCmd(first,{turn:42}),0),false);
  assert.equal(w.command(first.id,attackCmd(first,{targetIds:['player']}),0),false);
  assert.equal(w.command(first.id,attackCmd(first,{skillId:'fake'}),0),false);
  assert.equal(w.command(first.id,attackCmd(first),0),true);
  assert.equal(g.fight.turns,1);assert.equal(g.deadline,10350);
  assert.equal(w.command(owner(g).id,attackCmd(owner(g),{skillId:'fake'}),349),false);
  assert.equal(w.command(owner(g).id,attackCmd(owner(g)),10350),false);
  w.tick(10350);assert.equal(g.fight.turns,2);
  assert.equal(g.missed.get(g.actorIds.get(second.id)),1);
  const s=w.combat.packet(b,w.now).state,entry=s.log.find(e=>e.type==='attack');
  if(entry)assert.equal(entry.attackerId,entry.attacker===b.nickname?'player':'monster');
});
test('9B: po trzech pominiętych własnych turach automat, bez hurtowego kończenia PvP, ręczny powrót',()=>{
  const {w,a,b,engage}=duel();assert.equal(engage(),true);
  const g=a.combat.pvp,f=g.fight;
  for(const p of [a,b])Object.assign(p.character.resources.hp,{current:10000,max:10000});
  const inactive=owner(g),sid=g.actorIds.get(inactive.id);
  while((g.missed.get(sid)??0)<3){
    const p=owner(g);
    if(p===inactive)w.tick(g.deadline);
    else assert.equal(w.command(p.id,attackCmd(p),g.readyAt),true);
    assert.ok(f.turns<100);
  }
  assert.equal(g.auto.has(sid),true);assert.equal(g.auto.size,1);
  assert.equal(w.combat.packet(inactive,w.now).state.auto,true);
  const before=f.turns;w.tick(w.now);assert.equal(f.turns,before);
  assert.equal(w.command(inactive.id,{type:'combatAuto',fightId:g.id,enabled:false},w.now),true);
  assert.equal(g.auto.has(sid),false);assert.equal(g.missed.get(sid),0);
  assert.equal(w.command(inactive.id,{type:'combatAuto',fightId:g.id,enabled:true},w.now),false);
});
test('9B: przewaga poziomu wyłącznie w PvP, rośnie od 8, działa dla magii i fizycznego krytyka',async()=>{
  const {pvpLevelBonus}=await import('../src/world/PvpRules.js');
  const {GroupFight}=await import('../src/combat/CombatEngine.js');
  assert.deepEqual(pvpLevelBonus(20,13),{chance:0,multiplier:0});
  assert.deepEqual(pvpLevelBonus(20,12),{chance:2,multiplier:.07});
  assert.deepEqual(pvpLevelBonus(120,50),{chance:80,multiplier:4});
  assert.deepEqual(pvpLevelBonus(50,120),{chance:0,multiplier:0});
  const a=PlayerStats.createCharacter('A','wojownik'),b=PlayerStats.createCharacter('B','mag');
  a.level=120;b.level=50;
  for(const type of ['physical','magic']){
    const pvp=new GroupFight([structuredClone(a)],[structuredClone(b)],()=>.7,{pvp:true});
    const pve=new GroupFight([structuredClone(a)],[structuredClone(b)],()=>.7);
    const x=pvp.rollPart('player','monster',type),y=pve.rollPart('player','monster',type);
    assert.equal(x.crit,true);assert.equal(y.crit,false);assert.equal(x.multiplier-y.multiplier,4);
  }
});
test('9B: zwycięstwo/porażka z perspektywy obu stron, bez EXP/łupu, odrodzenie na zielonej',()=>{
  let t=night;const {w,a,b,engage}=duel({wallClock:()=>t});
  const xp=a.character.experience,items=structuredClone(b.character.inventory);
  assert.equal(engage(),true);const g=a.combat.pvp,winner=owner(g),loser=winner===a?b:a;
  loser.character.resources.hp.current=1;
  // Losowy remis i zwykły atak bez uniku. Pojedynek dwóch wojowników.
  assert.equal(w.command(winner.id,attackCmd(winner),0),true);
  assert.equal(w.combat.packet(winner,0).state.result,'win');
  assert.equal(w.combat.packet(loser,0).state.result,'loss');
  assert.equal(a.character.experience,xp);assert.deepEqual(b.character.inventory,items);
  assert.equal(w.combat.packet(winner,0).lootView,null);
  assert.equal(loser.recoveryUntilEpoch,t+180000);
  assert.equal(loser.character.pvpRecovery,true);
  assert.equal(w.command(winner.id,{type:'combatFinish',fightId:g.id},1),true);
  assert.equal(w.command(loser.id,{type:'combatFinish',fightId:g.id},1),true);
  assert.equal(winner.combat,null);assert.equal(loser.mapKey,'mapa001');assert.equal(loser.combat,null);assert.ok(w.recovery.active(loser));
  assert.equal(w.command(loser.id,{type:'move',direction:'right'},2),false);
  w.tick(29999);assert.equal(loser.character.resources.hp.current,0);
  w.tick(30000);assert.equal(loser.character.resources.hp.current,loser.character.resources.hp.max);
  assert.equal(w.command(loser.id,{type:'move',direction:'right'},30000),true);
  w.tick(179999);assert.equal(loser.combat,null);assert.ok(w.recovery.active(loser));
  t+=180000;w.tick(180000);assert.equal(loser.combat,null);assert.equal(loser.character.pvpRecovery,undefined);
  assert.equal(loser.character.resources.hp.current,loser.character.resources.hp.max);
});
test('9B: relog nie anuluje walki; zachowany stan i timeout, offline przegrany trafia do bazy',()=>{
  const {w,a,b,engage}=duel();assert.equal(engage(),true);
  const g=a.combat.pvp,first=owner(g),second=first===a?b:a;
  const record={character:structuredClone(second.character),mapKey:second.mapKey,x:second.x,y:second.y};
  w.leave(second.id);assert.equal(w.offlinePlayers.get(second.id),second);assert.equal(second.combat.pvp,g);
  const resumed=w.join(record);assert.equal(resumed,second);assert.equal(resumed.combat.id,g.id);
  w.leave(second.id);second.character.resources.hp.current=1;
  assert.equal(w.command(first.id,attackCmd(first),0),true);
  w.tick(1);assert.equal(w.offlinePlayers.has(second.id),false);
  assert.equal(second.mapKey,'mapa001');assert.equal(second.combat,null);assert.ok(w.recovery.active(second));
  assert.equal(w.groupCombat.dirty.has(first.id),true);assert.equal(w.groupCombat.dirty.has(second.id),true);
});
test('9B: trwającej walki nie przerywa świt; zakończony wynik nie blokuje gracza bez końca',()=>{
  let t=night;const {w,a,b,engage}=duel({wallClock:()=>t});assert.equal(engage(),true);
  t=daylight;assert.equal(w.mapZone(a.mapKey).mode,'disputed');
  const g=a.combat.pvp,first=owner(g),second=first===a?b:a;second.character.resources.hp.current=1;
  assert.equal(w.command(first.id,attackCmd(first),0),true);assert.equal(g.settled,true);
  w.tick(60000);assert.equal(first.combat,null);assert.equal(second.combat,null);assert.ok(w.recovery.active(second));
  assert.equal(second.mapKey,'mapa001');assert.equal(w.pvpCombat.fights.size,0);
});
test('9B: X wybiera pobliskiego, jawnie wskazanego gracza albo najbliższego, bez łamania zasięgu',async()=>{
  const {nearbyPvpTarget}=await import('../src/world/PvpRules.js');
  const self={id:'a',mapKey:'mapa002',x:10,y:10},b={id:'b',mapKey:self.mapKey,x:40,y:10},c={id:'c',mapKey:self.mapKey,x:20,y:10};
  assert.equal(nearbyPvpTarget(self,[self,b,c]).id,'c');assert.equal(nearbyPvpTarget(self,[b,c],'b').id,'b');
  assert.equal(nearbyPvpTarget(self,[{...c,busy:true},b]).id,'b');
  assert.equal(nearbyPvpTarget(self,[{...b,x:1000}], 'b'),null);
});
test('9B: zapis SQLite zachowuje bezpieczne odrodzenie PvP i pozostały czas po restarcie',async()=>{
  const store=new AccountStore(':memory:');
  try{
    let t=night;const options={wallClock:()=>t,random:()=>.9};
    const w=world(options);
    const a=w.join((await store.register({login:'pvpa',password:'TestPassword123',nickname:'PvP AAA',profession:'wojownik'})).record);
    const b=w.join((await store.register({login:'pvpb',password:'TestPassword123',nickname:'PvP BBB',profession:'wojownik'})).record);
    Object.assign(a,{mapKey:'mapa002',x:200,y:200});Object.assign(b,{mapKey:'mapa002',x:232,y:200});
    assert.equal(w.command(a.id,{type:'engagePlayer',targetId:b.id},0),true);
    const g=a.combat.pvp,winner=owner(g),loser=winner===a?b:a;
    loser.character.resources.hp.current=1;
    assert.equal(w.command(winner.id,attackCmd(winner),0),true);
    store.saveMany([a,b]);
    t+=60000;
    const record=(await store.login({login:loser===a?'pvpa':'pvpb',password:'TestPassword123'})).record;
    const fresh=world(options),p=fresh.join(record);
    assert.equal(p.mapKey,'mapa001');
    assert.equal(fresh.snapshot(p.id).recovery.remainingMs,120000);assert.equal(fresh.snapshot(p.id).recovery.unconsciousMs,0);
    fresh.tick(120000);
    assert.equal(p.combat,null);assert.equal(p.character.pvpRecovery,undefined);
    assert.equal(p.character.resources.hp.current,p.character.resources.hp.max);
  }finally{store.close();}
});

const formParty=(w,leader,...members)=>{
  for(const p of members){
    assert.equal(w.party.invite(leader.id,p.id,w.now),true);
    assert.equal(w.party.respond(p.id,w.party.invites.get(p.id).token,true,w.now),true);
  }
};
const addNear=(w,x=240,y=200)=>Object.assign(w.join(),{mapKey:'mapa002',x,y});
test('9C: 2v2 na żółtej mapie, zgoda inicjatorów, brak późniejszych dołączeń i własna perspektywa',()=>{
  const {w,a,b,engage}=duel({wallClock:()=>daylight}),a2=addNear(w,220),b2=addNear(w,260),far=addNear(w,1800),late=addNear(w,1900),busy=addNear(w,280);
  formParty(w,a,a2,far);formParty(w,b,b2,late,busy);
  busy.combat={id:'inna-walka'};
  w.pvpConsentAction(a.id,true);w.pvpConsentAction(b.id,true);
  assert.equal(w.snapshot(a2.id).pvpConsent.enabled,false);assert.equal(w.snapshot(b2.id).pvpConsent.enabled,false);
  assert.equal(engage(),true);const g=a.combat.pvp;
  assert.equal(g.group,true);assert.equal(g.players.length,4);
  assert.deepEqual(new Set(g.players),new Set([a,a2,b,b2]));
  assert.equal(far.combat,null);assert.equal(late.combat,null);
  far.x=205;late.x=206;
  assert.equal(w.command(far.id,{type:'engagePlayer',targetId:b.id},0),false);
  assert.equal(w.command(late.id,{type:'engagePlayer',targetId:a.id},0),false);
  assert.equal(g.players.length,4);
  for(const [p,ally,enemies] of [[a,a2,[b,b2]],[a2,a,[b,b2]],[b,b2,[a,a2]],[b2,b,[a,a2]]]){
    const s=w.combat.packet(p,0).state;
    assert.equal(s.group,true);assert.equal(s.actors.player.nickname,p.nickname);
    assert.equal(s.actors['player:2'].nickname,ally.nickname);
    assert.ok(s.actors['player:2'].resources.hp);
    assert.equal(s.actors['player:2'].combatStats,undefined);
    assert.deepEqual(new Set(s.formations.monster.map(o=>s.actors[o.id].nickname)),new Set(enemies.map(q=>q.nickname)));
    assert.ok(s.formations.monster.every(o=>o.team==='monster'&&s.actors[o.id].resources===undefined));
    assert.equal(s.canGroupAuto,false);assert.equal(s.turnTimeMs,10000);
    assert.equal(w.command(p.id,{type:'combatGroupAuto',fightId:g.id},0),false);
    assert.equal(w.command(p.id,{type:'combatAuto',fightId:g.id,enabled:true},0),false);
  }
});
test('9C: 6v6, 12 stabilnych ID, odwzorowanie celu i tury z obu stron',()=>{
  const {w,a,b,engage}=duel(),left=[a],right=[b];
  for(let i=0;i<5;i++){left.push(addNear(w,200+i*12,232));right.push(addNear(w,232+i*12,264));}
  formParty(w,a,...left.slice(1));formParty(w,b,...right.slice(1));
  assert.equal(engage(),true);const g=a.combat.pvp;
  assert.equal(g.fight.tieOrder.length,12);
  for(const p of g.players){
    const s=w.combat.packet(p,0).state;
    assert.equal(Object.keys(s.actors).length,12);
    assert.equal(s.actors.player.nickname,p.nickname);assert.equal(s.formations.player.length,6);assert.equal(s.formations.monster.length,6);
    assert.equal(s.formations.player.filter(x=>x.line===1).length,3);
  }
  const first=owner(g),s=w.combat.packet(first,0).state;
  assert.equal(s.turn,'player');
  const target=s.playerReachableTargets[0]??s.playerTarget;
  assert.equal(w.command(first.id,{type:'combatTarget',fightId:g.id,targetId:'player:2'},0),false);
  assert.equal(w.command(first.id,{type:'combatTarget',fightId:g.id,targetId:target},0),true);
  assert.equal(w.combat.packet(first,0).state.playerTarget,target);
  assert.equal(w.command(first.id,attackCmd(first,{targetIds:['player:2']}),0),false);
  assert.equal(w.command(first.id,attackCmd(first,{targetIds:[target]}),0),true);
  for(const p of g.players){
    const view=w.combat.packet(p,0).state,entry=view.log.find(e=>e.type==='attack');
    if(entry){assert.equal(view.actors[entry.attackerId].nickname,entry.attacker);assert.equal(view.actors[entry.targetId].nickname,entry.target);}
  }
});
test('9C: poległy przed końcem grupowego PvP wraca natychmiast, po 30 s może chodzić, kopia na arenie martwa',()=>{
  const {w,a,b,engage}=duel(),a2=addNear(w,210),b2=addNear(w,245);
  formParty(w,a,a2);formParty(w,b,b2);assert.equal(engage(),true);
  const g=a.combat.pvp,f=g.fight,killer=owner(g);
  const target=f.enemies(f.turn).find(id=>f.canReach(f.turn,id));
  const victim=g.players.find(p=>g.actorIds.get(p.id)===target);
  victim.character.resources.hp.current=1;
  const s=w.combat.packet(killer,0).state,viewTarget=Object.keys(s.actors).find(id=>s.actors[id].nickname===victim.nickname);
  assert.equal(w.command(killer.id,attackCmd(killer,{targetIds:[viewTarget]}),0),true);
  assert.equal(g.settled,false);assert.equal(victim.mapKey,'mapa001');
  assert.equal(w.snapshot(victim.id).players.find(p=>p.id===victim.id).unconscious,true);
  assert.equal(w.snapshot(killer.id).players.some(p=>p.id===victim.id),false);
  assert.equal(w.combat.packet(victim,0).state.fallen,true);
  assert.equal(w.command(victim.id,{type:'combatFinish',fightId:g.id},0),true);
  assert.equal(victim.combat,null);assert.equal(w.command(victim.id,{type:'move',direction:'right'},1),false);
  w.tick(29999);assert.equal(victim.character.resources.hp.current,0);
  w.tick(30000);assert.equal(victim.character.resources.hp.current,victim.character.resources.hp.max);
  assert.equal(w.recovery.active(victim),true);assert.equal(w.command(victim.id,{type:'move',direction:'right'},30000),true);
  assert.equal(f.isAlive(target),false);
  const map=w.maps.get('mapa001');Object.assign(victim,{x:map.portal.x+40,y:map.portal.y+8});
  assert.equal(w.transition(victim,map),false);assert.equal(victim.mapKey,'mapa001');
  const wolf=w.monsters.get('mapa001:wilk:1');
  assert.equal(w.command(victim.id,{type:'engageMonster',id:wolf.id,mode:'manual'},30001),false);
  w.tick(180000);assert.equal(w.recovery.active(victim),false);
  Object.assign(victim,{x:map.portal.x+40,y:map.portal.y+8});
  assert.equal(w.transition(victim,map),true);assert.equal(victim.mapKey,'mapa002');
});
test('9C: odrodzenie zachowuje zegar i stan nieprzytomności przez restart i relog',async()=>{
  let t=night;const options={wallClock:()=>t,random:()=>.9};
  const {w,a,b,engage}=duel(options);assert.equal(engage(),true);
  const g=a.combat.pvp,first=owner(g),dead=first===a?b:a;
  dead.character.resources.hp.current=1;assert.equal(w.command(first.id,attackCmd(first),0),true);
  const record={character:structuredClone(dead.character),mapKey:dead.mapKey,x:dead.x,y:dead.y,recoveryUntilEpoch:dead.recoveryUntilEpoch};
  t+=15000;const fresh=world(options),p=fresh.join(record);
  assert.equal(fresh.snapshot(p.id).recovery.unconsciousMs,15000);
  assert.equal(fresh.snapshot(p.id).recovery.remainingMs,165000);
  fresh.tick(15000);assert.equal(p.character.resources.hp.current,p.character.resources.hp.max);
  const x=p.x;assert.equal(fresh.command(p.id,{type:'move',direction:'right'},15000),true);fresh.tick(15050);assert.ok(p.x>x);
});

test('9C poprawka: 2v1, kliknięcia od pierwszej ms tury, jedno wykonanie, bez czekania na timeout',()=>{
  const {w,a,b,engage}=duel(),a2=addNear(w,220);
  formParty(w,a,a2);assert.equal(engage(),true);
  const g=a.combat.pvp,f=g.fight;
  for(const p of g.players)Object.assign(p.character.resources.hp,{current:100000,max:100000});
  const turns=new Set();
  for(let i=0;i<18;i++){
    const p=owner(g),turn=f.turns,cmd=attackCmd(p);
    turns.add(p.id);
    // Zawsze klik od razu; po pierwszym kroku następny ruch jest
    // wysłany podczas 350 ms przerwy animacji.
    const now=w.now;
    assert.equal(w.command(p.id,{...cmd,skillId:'fake'},now),false);
    assert.equal(w.command(p.id,cmd,now),true);
    if(i>0){
      assert.equal(f.turns,turn);
      assert.equal(w.combat.packet(p,now).state.actionReceived,true);
      assert.equal(w.command(p.id,cmd,now),false);
      w.tick(g.readyAt-1);assert.equal(f.turns,turn);
      w.tick(g.readyAt);
    }
    assert.equal(f.turns,turn+1);
    assert.equal(w.command(p.id,cmd,w.now),false);
    assert.equal(g.missed.get(g.actorIds.get(p.id)),0);
    assert.equal(g.deadline-g.readyAt,10000);
  }
  assert.equal(turns.size,3);
  assert.equal(g.auto.size,0);
});
test('9C poprawka: wybór celu nie wysyła wszystkim nowego stanu i nie zmienia kolejki',()=>{
  const {w,a,b,engage}=duel(),a2=addNear(w,220);
  formParty(w,a,a2);assert.equal(engage(),true);
  const g=a.combat.pvp,view=w.combat.packet(b,0).state;
  const target=view.formations.monster.find(x=>x.id!==view.playerTarget).id;
  w.groupCombat.dirty.clear();
  const versions=g.players.map(p=>p.combatVersion);
  const cmd={type:'combatTarget',fightId:g.id,targetId:target};
  assert.equal(w.command(b.id,cmd,0),true);
  assert.equal(w.combat.packet(b,0).state.playerTarget,target);
  assert.equal(w.groupCombat.dirty.size,0);
  assert.deepEqual(g.players.map(p=>p.combatVersion),versions.map((v,i)=>g.players[i]===b?v+1:v));
  assert.equal(w.command(b.id,cmd,0),true);
  assert.equal(b.combatVersion,versions[g.players.indexOf(b)]+1);
  assert.equal(g.fight.turns,0);
});
test('9C poprawka: klient przyjmuje klik mimo wczesnego zegara/0 sekund i blokuje duplikat do odpowiedzi',async()=>{
  const {default:OnlineScene}=await import('../src/multiplayer/OnlineScene.js');
  const sent=[],events=[];
  const fight={id:'fight',pvp:true,turn:'player',turns:1,result:null,auto:false,isStunned:()=>false,canUseSkill:()=>true};
  let wall=100;const scene={combat:fight,time:{now:10},combatStepAt:350,combatWindow:{deadline:10350},
    combatPanel:{showPendingAttack(){events.push('sent');},updateTurnClock(){events.push('ack');},renderFight(){events.push('render');}}};
  const adapter=Object.assign(Object.create(OnlineScene.prototype),{scene,combatClock:()=>wall,net:{send(c){sent.push(c);return true;}}});
  assert.equal(adapter.attack(),true);
  assert.equal(adapter.attack(),false);assert.equal(sent.length,1);
  adapter.applyCombatActionResult({fightId:fight.id,turn:1,ok:true});
  assert.equal(adapter.pendingAttack.accepted,true);
  assert.equal(adapter.attack(),false);
  fight.turns++;
  wall=10400;
  assert.equal(adapter.combatNow(),10400);assert.equal(scene.time.now,10);
  assert.equal(adapter.attack(),true);
  adapter.applyCombatActionResult({fightId:fight.id,turn:1,ok:false});
  assert.equal(adapter.hasPendingAttack(),true);
  adapter.applyCombatActionResult({fightId:fight.id,turn:2,ok:false});
  assert.equal(adapter.hasPendingAttack(),false);
  assert.equal(adapter.attack(),true);
  assert.deepEqual(events,['sent','ack','sent','render','sent']);
});

test('9C poprawka: trzy rzeczywiste połączenia WebSocket, potwierdzenie i stan po szybkim kliknięciu', {timeout:15000},async t=>{
  const {startMultiplayer}=await import('../server/index.js');
  const {WebSocket}=await import('ws');
  const {once}=await import('node:events');
  const {SOCKET_PATH}=await import('../src/multiplayer/Protocol.js');
  const app=startMultiplayer({maps:new Map(['mapa001','mapa002'].map(key=>[key,new WorldMap(tiled(),{key})])),
    port:0,dbPath:':memory:',wallClock:()=>night,random:()=>.5});
  t.after(()=>app.close());
  await once(app.server,'listening');
  const address='ws://127.0.0.1:'+app.server.address().port+SOCKET_PATH;
  async function waitFor(fn){
    const until=performance.now()+4000;
    while(performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,5));}
    assert.fail('Brak oczekiwanej wiadomości WebSocket.');
  }
  async function connect(i){
    const ws=new WebSocket(address,{origin:'http://localhost:5173'});
    t.after(()=>ws.terminate());
    const messages=[];
    ws.on('message',raw=>messages.push(JSON.parse(raw.toString())));
    const find=pred=>messages.find(pred);
    const send=msg=>ws.send(JSON.stringify(msg));
    await waitFor(()=>find(m=>m.type==='authRequired'));
    send({type:'register',login:'testturn'+i,password:'TestPassword123',nickname:'TuraGracz'+i,profession:'wojownik'});
    const welcome=await waitFor(()=>find(m=>m.type==='welcome'));
    return {ws,messages,find,send,id:welcome.selfId};
  }
  const peers=await Promise.all([connect(1),connect(2),connect(3)]);
  const [a,b,c]=peers.map((peer,i)=>Object.assign(app.world.players.get(peer.id),{mapKey:'mapa002',x:200+i*15,y:200}));
  for(const p of [a,b,c])Object.assign(p.character.resources.hp,{current:100000,max:100000});
  formParty(app.world,a,b);
  peers[0].send({type:'engagePlayer',targetId:c.id});
  const first=await waitFor(()=>peers[0].find(m=>m.type==='combatState'&&m.state?.pvp));
  const fightId=first.state.id,actors=new Set();
  for(let turn=0;turn<9;turn++){
    const current=await waitFor(()=>peers.find(peer=>peer.find(m=>m.type==='combatState'&&m.state?.id===fightId&&m.state.turns===turn&&m.state.turn==='player')));
    actors.add(current.id);
    const cmd={type:'combatAttack',fightId,turn,skillId:null};
    current.send(cmd);
    const answer=await waitFor(()=>current.find(m=>m.type==='combatActionResult'&&m.turn===turn));
    assert.equal(answer.ok,true);
    if(turn===1){
      current.send(cmd);
      await waitFor(()=>current.find(m=>m.type==='combatActionResult'&&m.turn===turn&&!m.ok));
    }
    await Promise.all(peers.map(peer=>waitFor(()=>peer.find(m=>m.type==='combatState'&&m.state?.id===fightId&&m.state.turns===turn+1))));
  }
  assert.equal(actors.size,3);
  assert.equal(a.combat.fight.turns,9);
  assert.equal(a.combat.pvp.auto.size,0);
});

test('Nieprzytomność: małe gwiazdki tworzone raz, animowane i usuwane po przebudzeniu',async()=>{
  const {default:UnconsciousStars,starOrbit}=await import('../src/ui/UnconsciousStars.js');
  const shapes=[];
  const scene={cameras:{main:{}},przeniesDoKamery(){},add:{star(){
    const shape={setPosition(x,y){this.x=x;this.y=y;return this;},
      setAlpha(a){this.alpha=a;return this;},setRotation(){return this;},
      setDepth(){return this;},setVisible(){return this;},destroy(){this.destroyed=true;}};
    shapes.push(shape);return shape;
  }}};
  const effect=new UnconsciousStars(scene),sprite={x:100,y:100,displayHeight:48,depth:148,visible:true};
  effect.update(sprite,true,0);
  assert.equal(shapes.length,3);
  const x=shapes[0].x;
  effect.update(sprite,true,300);
  assert.equal(shapes.length,3);assert.notEqual(shapes[0].x,x);
  assert.ok(starOrbit(sprite,0,0).x>sprite.x);
  effect.update(sprite,false,400);
  assert.ok(shapes.every(s=>s.destroyed));assert.equal(effect.effects.size,0);
  effect.update(sprite,true,500);effect.clear();assert.equal(effect.effects.size,0);
});
test('Nieprzytomność: przyciemnienie tylko własnego okna gry, również na arenie, bez przyciemniania rekonwalescencji',async()=>{
  const {default:HUDBar}=await import('../src/ui/HUDBar.js');
  const el=()=>({style:{}});
  const m={x:320,y:5,width:900,height:600};
  const s={multiplayerMode:true,cameras:{main:m},onlineScene:{recovery:{remainingMs:180000,unconsciousMs:30000}}};
  const hud=Object.assign(Object.create(HUDBar.prototype),{scene:s,el:el(),location:el(),
    recoveryLabel:el(),unconsciousShade:el(),buttons:new Map()});
  hud.update();
  assert.equal(hud.unconsciousShade.style.opacity,'1');
  assert.equal(hud.unconsciousShade.style.left,'320px');
  assert.equal(hud.unconsciousShade.style.width,'900px');
  assert.match(hud.recoveryLabel.textContent,/30 s/);
  s.combatPanel={};hud.update();
  assert.equal(hud.unconsciousShade.style.opacity,'1');assert.equal(hud.recoveryLabel.style.display,'block');
  s.combatPanel=null;s.onlineScene.recovery.unconsciousMs=0;hud.update();
  assert.equal(hud.unconsciousShade.style.opacity,'0');assert.match(hud.recoveryLabel.textContent,/Rekonwalescencja/);
  s.onlineScene.recovery=null;hud.update();
  assert.equal(hud.recoveryLabel.style.display,'none');assert.equal(hud.unconsciousShade.style.opacity,'0');
});
