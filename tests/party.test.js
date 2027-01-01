import test from 'node:test';
import assert from 'node:assert/strict';
import {WorldMap} from '../server/WorldMap.js';
import {WorldSession} from '../server/WorldSession.js';
import {AccountStore} from '../server/AccountStore.js';
import {ChatHistory} from '../server/ChatHistory.js';
import ChatTranscript from '../src/multiplayer/ChatTranscript.js';
import OnlineFightView from '../src/multiplayer/OnlineFightView.js';
import {parseCommand} from '../src/multiplayer/Protocol.js';
import {createCharacterState} from '../src/game/CharacterState.js';
import {learnSkill} from '../src/skills/SkillSystem.js';
import {groupExperience} from '../server/WorldGroupCombat.js';

const tiled=()=>({width:75,height:75,tilewidth:32,tileheight:32,layers:[{type:'objectgroup',name:'kolizje',objects:[]}]});
const maps=()=>new Map(['mapa001','mapa002'].map(key=>[key,new WorldMap(tiled(),{key})]));
const world=()=>new WorldSession(maps(),{random:()=>.5,wallClock:()=>100000});
const add=(w,n=1)=>Array.from({length:n},()=>w.join());
const monster=w=>w.monsters.get('mapa001:wilk:1');
const near=(w,...ps)=>ps.forEach((p,i)=>Object.assign(p,{mapKey:'mapa001',x:monster(w).x-60-i*12,y:monster(w).y}));
const group=(w,a,...bs)=>{for(const b of bs){
  assert.ok(w.command(a.id,{type:'partyInvite',targetId:b.id},w.now));
  const i=w.party.view(b.id).invite;assert.ok(i);
  assert.ok(w.command(b.id,{type:'partyRespond',token:i.token,accept:true},w.now));
}};
const befriend=(w,a,b,time=w.now,byNick=false)=>{
  assert.ok(w.command(a.id,byNick?{type:'friendAddByNick',nickname:b.nickname}:{type:'friendAdd',targetId:b.id},time));
  const pending=w.party.view(b.id).friendInvite;assert.ok(pending);
  assert.ok(w.command(b.id,{type:'friendRespond',token:pending.token,accept:true},time));
};
const engage=(w,p)=>w.command(p.id,{type:'engageMonster',id:monster(w).id},w.now);
const action=(w,p,type,extra={})=>w.command(p.id,{type,fightId:p.combat?.id,...extra},w.now);
const run=(w,predicate,limit=3000)=>{for(let i=0;i<limit;i++){if(predicate())return w.now;w.tick(w.now+50);}assert.fail('Warunek nie osiągnięty');};
const count=(p,id)=>p.inventory.pages.flat().filter(e=>e?.id===id).reduce((n,e)=>n+e.quantity,0);
const relevel=(p,profession,level)=>{const {character,inventory}=createCharacterState({id:p.id,nickname:p.nickname,profession,level});p.character=character;p.inventory=inventory;};
const progress=(p,action,fields={})=>({type:'progression',requestId:1,version:p.combatVersion,action,...fields});

test('Zaproszenie jest prywatne, wymaga tokenu, można odrzucić, wygasa po 30 sekundach',()=>{
  const w=world(),[a,b,c]=add(w,3);
  assert.ok(w.command(a.id,{type:'partyInvite',targetId:b.id},0));
  const {token}=w.party.view(b.id).invite;
  assert.equal(w.snapshot(c.id).partyState.invite,null);
  assert.equal(w.command(c.id,{type:'partyRespond',token,accept:true},0),false);
  assert.ok(w.command(b.id,{type:'partyRespond',token,accept:false},0));
  assert.equal(w.party.party(a.id),null);
  assert.equal(w.command(a.id,{type:'partyInvite',targetId:b.id},10),false);
  assert.ok(w.command(a.id,{type:'partyInvite',targetId:b.id},30000));
  const next=w.party.view(b.id).invite.token;
  assert.equal(w.command(b.id,{type:'partyRespond',token:next,accept:true},60000),false);
});
test('Maksymalnie 6 członków, tylko lider zaprasza i usuwa, lider przekazywany po wyjściu',()=>{
  const w=world(),[a,b,c,d,e,f,g]=add(w,7);group(w,a,b,c,d,e,f);
  assert.equal(w.party.party(a.id).ids.length,6);
  assert.equal(w.command(a.id,{type:'partyInvite',targetId:g.id},0),false);
  assert.equal(w.command(b.id,{type:'partyKick',targetId:c.id},0),false);
  assert.ok(w.command(a.id,{type:'partyKick',targetId:c.id},0));
  assert.equal(w.command(b.id,{type:'partyInvite',targetId:g.id},0),false);
  assert.ok(w.command(a.id,{type:'partyLeave'},0));
  assert.equal(w.party.party(b.id).leader,b.id);
  group(w,b,g);assert.equal(w.party.party(g.id).leader,b.id);
});
test('Skład przy ataku jest zamknięty; inna mapa i gracz poza zasięgiem nie dołączą',()=>{
  const w=world(),[a,b,c,d,e]=add(w,5);near(w,a,b,c,d,e);group(w,a,b,c,d);c.mapKey='mapa002';d.x=2200;d.y=2200;
  assert.ok(engage(w,b));const g=b.combat.group;
  assert.deepEqual(g.allies.map(q=>q.id),[b.id,a.id]);
  assert.equal(c.combat,null);assert.equal(d.combat,null);assert.equal(e.combat,null);
  near(w,c,d);
  assert.equal(engage(w,c),false);assert.equal(engage(w,d),false);assert.equal(engage(w,e),false);
  assert.equal(w.command(a.id,{type:'partyInvite',targetId:e.id},w.now),false);
  assert.equal(w.command(b.id,{type:'partyLeave'},w.now),false);
  assert.equal(monster(w).engagedBy,g.id);assert.equal(g.allies.length,2);
});
test('Każdy uczestnik widzi siebie jako player i tylko własne statystyki, sojusznik zasoby, wróg procent',()=>{
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);engage(w,a);
  const pa=w.combat.packet(a,0),pb=w.combat.packet(b,0);
  assert.equal(pa.state.id,pb.state.id);
  for(const [p,other,packet] of [[a,b,pa],[b,a,pb]]){
    const v=new OnlineFightView(JSON.parse(JSON.stringify(packet.state)));
    assert.equal(v.actor('player').nickname,p.nickname);
    assert.ok(v.actor('player').combatStats);
    assert.equal(v.actor('player:2').nickname,other.nickname);assert.ok(v.actor('player:2').resources.hp);assert.equal(v.actor('player:2').combatStats,undefined);
    assert.equal(v.actor('monster').resources,undefined);assert.equal(v.hpView('monster').current,100);
    assert.equal(v.teams.player.length,2);
  }
  assert.equal(pa.state.canGroupAuto,true);assert.equal(pb.state.canGroupAuto,false);
});
test('Ręczne tury należą do właściwego gracza, zła tura i cudza walka nie przechodzą',()=>{
  const w=world(),[a,b,c]=add(w,3);near(w,a,b,c);group(w,a,b);engage(w,a);
  const g=a.combat.group,f=g.fight;
  run(w,()=>f.turn.startsWith('player')&&w.now>=g.readyAt);
  const who=g.allies.find(q=>g.actorIds.get(q.id)===f.turn),other=who===a?b:a;
  const n=f.turns;
  assert.equal(action(w,other,'combatAttack',{turn:n,skillId:null}),false);
  assert.equal(w.command(c.id,{type:'combatAttack',fightId:g.id,turn:n,skillId:null},w.now),false);
  assert.equal(action(w,who,'combatAttack',{turn:n+1,skillId:null}),false);
  assert.equal(action(w,who,'combatAttack',{turn:n,skillId:null,targetIds:['player']}),false);
  assert.ok(action(w,who,'combatAttack',{turn:n,skillId:null,targetIds:['monster']}));
  assert.equal(f.turns,n+1);
});
test('Lider uruchamia auto wszystkim, członek może wyłączyć tylko własne auto',()=>{
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);engage(w,b);
  const g=a.combat.group;
  assert.equal(action(w,b,'combatGroupAuto'),false);
  assert.ok(action(w,a,'combatGroupAuto'));assert.equal(g.auto.size,2);
  assert.ok(action(w,b,'combatAuto',{enabled:false}));assert.equal(g.auto.size,1);
  assert.equal(w.combat.packet(b,w.now).state.auto,false);assert.equal(w.combat.packet(a,w.now).state.auto,true);
});
test('Nieobecny lider nie steruje walką; inicjator może kierować uczestniczącą grupą',()=>{
  const w=world(),[a,b,c]=add(w,3);near(w,a,b,c);group(w,a,b,c);a.mapKey='mapa002';engage(w,b);
  assert.equal(b.combat.group.leader,b.id);assert.equal(a.combat,null);assert.ok(action(w,b,'combatGroupAuto'));
});
test('Wspólny autoatakuje potwora tylko raz, rozdziela EXP i łup bez duplikacji',()=>{
  const w=world(),[a,b,c]=add(w,3);near(w,a,b,c);group(w,a,b);engage(w,a);
  const g=a.combat.group,f=g.fight;
  f.actor('monster').loot=[{id:'health_small',quantity:2,chance:100}];
  const before=count(a,'health_small')+count(b,'health_small');
  assert.ok(action(w,a,'combatGroupAuto'));run(w,()=>g.resolved);
  assert.equal(f.result,'win');assert.equal(a.character.experience,7);assert.equal(b.character.experience,7);assert.equal(c.character.experience,0);
  assert.equal(count(a,'health_small')+count(b,'health_small'),before+2);
  for(let i=0;i<20;i++)w.tick(w.now+50);
  assert.equal(count(a,'health_small')+count(b,'health_small'),before+2);
  assert.equal(monster(w).active,false);assert.ok(action(w,a,'combatFinish'));assert.ok(action(w,b,'combatFinish'));
});
test('Podgląd zakończonej walki nie zmienia się po wyjściu innego gracza',()=>{
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);engage(w,a);action(w,a,'combatGroupAuto');
  run(w,()=>a.combat.group.resolved);
  const before=JSON.stringify(w.combat.packet(b,w.now).state.actors['player:2'].resources);
  assert.ok(action(w,a,'combatFinish'));a.character.resources.hp.current=1;
  assert.equal(JSON.stringify(w.combat.packet(b,w.now).state.actors['player:2'].resources),before);
});
test('Władca: rzeczywisty model głosowania, prywatne wybory, zatwierdzenie i pojedynczy zwycięzca',()=>{
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);engage(w,a);
  const g=a.combat.group,f=g.fight;f.actor('monster').type='lord';f.actor('monster').loot=[{id:'wood_charm',quantity:1,chance:100}];
  const before=count(a,'wood_charm')+count(b,'wood_charm');action(w,a,'combatGroupAuto');run(w,()=>g.settled);
  assert.equal(g.resolved,false);
  assert.equal(w.combat.packet(a,w.now).lootView.voting,true);
  assert.equal(action(w,a,'combatFinish'),false);
  assert.equal(action(w,a,'lootVote',{round:1,index:0,wants:false}),false);
  assert.ok(action(w,a,'lootVote',{round:0,index:0,wants:false}));
  assert.equal(w.combat.packet(a,w.now).lootView.entries[0].choice,false);
  assert.equal(w.combat.packet(b,w.now).lootView.entries[0].choice,null);
  assert.ok(action(w,a,'lootConfirm',{round:0}));assert.equal(action(w,a,'lootVote',{round:0,index:0,wants:true}),false);
  assert.ok(action(w,b,'lootConfirm',{round:0}));assert.equal(g.resolved,true);
  assert.equal(count(a,'wood_charm')+count(b,'wood_charm'),before+1);
  assert.equal(w.combat.packet(a,w.now).lootView.notWon.length,1);assert.equal(w.combat.packet(b,w.now).lootView.awarded[0].id,'wood_charm');
});
test('Brak miejsca w torbie zwycięzcy grupowego rozliczany po 20 s, nie blokuje pozostałych po podziale',()=>{
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);
  while(b.inventory.freeSlots())assert.ok(b.inventory.add('iron_cap').ok);
  engage(w,a);const g=a.combat.group;
  g.fight.actor('monster').loot=[{id:'wood_charm',quantity:1,chance:100}];
  action(w,a,'combatGroupAuto');run(w,()=>g.resolved);
  assert.equal(b.lootDelivery.pending.length,1);
  assert.equal(action(w,b,'combatFinish'),false);assert.ok(action(w,a,'combatFinish'));
  w.tick(b.lootDelivery.deadline);
  assert.equal(b.lootDelivery.pending.length,0);assert.equal(b.lootDelivery.lost.length,1);assert.ok(action(w,b,'combatFinish'));
});
test('Rozłączenie automatyzuje gracza, nie zwalnia potwora, powrót zachowuje ten sam skład',()=>{
  const w=world(),[a,b,c]=add(w,3);near(w,a,b,c);group(w,a,b);engage(w,a);const g=a.combat.group,id=b.id;
  const record={character:structuredClone(b.character),x:b.x,y:b.y,mapKey:b.mapKey};
  w.leave(id);assert.equal(w.players.has(id),false);assert.equal(w.offlinePlayers.get(id),b);
  assert.equal(monster(w).engagedBy,g.id);assert.ok(g.auto.has(g.actorIds.get(id)));
  assert.equal(engage(w,c),false);
  assert.equal(w.join(record),b);assert.equal(w.offlinePlayers.has(id),false);assert.equal(b.combat.group,g);
  assert.ok(action(w,b,'combatAuto',{enabled:false}));assert.ok(action(w,a,'combatGroupAuto'));
  run(w,()=>g.resolved);assert.equal(g.allies.length,2);
});
test('Rozłączeni gracze kończą walkę bez zatrzymania świata, zapis pozostaje do rozliczenia',()=>{
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);engage(w,a);const g=a.combat.group;
  w.leave(a.id);w.leave(b.id);run(w,()=>w.groupCombat.groups.size===0);
  assert.equal(g.fight.result,'win');assert.equal(w.offlinePlayers.size,0);assert.equal(a.character.experience,7);
  assert.ok(w.groupCombat.dirty.has(a.id));assert.ok(w.groupCombat.dirty.has(b.id));
});
test('Pominięcie trzech tur PvE uruchamia auto indywidualnie, 8 s pozostaje bez zmian',()=>{
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);engage(w,a);const g=a.combat.group,f=g.fight;
  f.actor('monster').resources.hp.current=f.actor('monster').resources.hp.max=100000;
  f.stats('monster').physicalDamage=0;f.stats('monster').physicalDamageMin=0;f.stats('monster').physicalDamageMax=0;
  assert.equal(g.deadline-g.readyAt,8000);
  action(w,b,'combatAuto',{enabled:true});
  run(w,()=>g.auto.has(g.actorIds.get(a.id)),4000);
  assert.equal(g.missed.get(g.actorIds.get(a.id)),3);assert.ok(action(w,a,'combatAuto',{enabled:false}));
  assert.equal(g.missed.get(g.actorIds.get(a.id)),0);
});
test('Serwerowy rozwój postaci: punkty, powtórki, profesja, trzy zestawy i blokada walki',()=>{
  const w=world(),[a,b]=add(w,2);relevel(a,'mag',15);near(w,a,b);
  const before=a.character.statPoints,stat=a.character.baseStats.intelligence,cmd=progress(a,'stat',{stat:'intelligence'});
  assert.ok(w.progressionAction(a.id,cmd).ok);assert.equal(a.character.statPoints,before-1);assert.equal(a.character.baseStats.intelligence,stat+1);
  assert.equal(w.progressionAction(a.id,cmd).stale,true);
  assert.equal(w.progressionAction(a.id,progress(a,'learn',{skillId:'power_strike',index:0})).ok,false);
  assert.ok(w.progressionAction(a.id,progress(a,'learn',{skillId:'fireball',index:2})).ok);
  assert.equal(w.progressionAction(a.id,progress(a,'learn',{skillId:'fireball',index:2})).ok,false);
  assert.ok(w.progressionAction(a.id,progress(a,'build',{index:2})).ok);assert.equal(a.character.activeSkillBuild,2);
  assert.equal(a.character.skills.fireball,1);assert.equal(b.character.skills.fireball,undefined);
  assert.ok(engage(w,a));assert.equal(w.progressionAction(a.id,progress(a,'stat',{stat:'strength'})).ok,false);
});
test('Protokół rozwoju, drużyn i głosowania odrzuca zmyślone pola i nie ufa tożsamości klienta',()=>{
  const w=world(),[a,b]=add(w,2);
  const parse=x=>parseCommand(JSON.stringify(x));
  assert.deepEqual(parse({type:'partyInvite',targetId:b.id,from:'intruz'}),{type:'partyInvite',targetId:b.id});
  assert.equal(parse({type:'partyInvite',targetId:'x'}),null);
  assert.deepEqual(parse({...progress(a,'stat',{stat:'strength'}),amount:99,character:{hp:99999}}),progress(a,'stat',{stat:'strength'}));
  assert.equal(parse(progress(a,'stat',{stat:'hp'})),null);assert.equal(parse(progress(a,'build',{index:3})),null);
  assert.equal(parse({type:'lootVote',fightId:a.id,index:0,round:0,wants:1}),null);
  assert.equal(parse({type:'combatAttack',fightId:a.id,turn:1,skillId:'heal',targetIds:['player','player']}),null);
});
test('Model czatu grupowego nie wycieka do ogólnego snapshotu i zachowuje mapy',()=>{
  const w=world(),[a,b,c]=add(w,3);group(w,a,b);const party=w.party.party(a.id).id,history=new ChatHistory({clock:()=>10000});
  const m=history.add(a,{channel:'Grupa',body:'tajne'},party);
  assert.deepEqual(history.snapshot('mapa001').messages,[]);
  assert.equal(history.snapshot('mapa002',party).messages[0].body,'tajne');
  const transcript=new ChatTranscript('mapa001',()=>10000);assert.equal(transcript.add(m),false);
  transcript.setParty(party);assert.ok(transcript.add(m));transcript.setMap('mapa002');assert.equal(transcript.messages().length,1);
  transcript.setParty(null);assert.equal(transcript.messages().length,0);
});
test('Zapis wielu uczestników i rozwój postaci w SQLite po ponownym odczycie',async()=>{
  const db=new AccountStore(':memory:');
  try{
    const w=world(),a=w.join((await db.register({login:'alpha',password:'test12345',nickname:'Alfa',profession:'mag'})).record);
    const b=w.join((await db.register({login:'bravo',password:'test12345',nickname:'Bravo',profession:'wojownik'})).record);
    relevel(a,'mag',15);const points=a.character.statPoints;assert.ok(w.progressionAction(a.id,progress(a,'stat',{stat:'intelligence'})).ok);
    assert.ok(w.progressionAction(a.id,progress(a,'learn',{skillId:'fireball',index:1})).ok);
    b.character.gold=123;db.saveMany([a,b]);
    assert.equal(db.materialize(a.accountId).character.statPoints,points-1);
    assert.equal(db.materialize(a.accountId).character.skillBuilds[1].ranks.fireball,1);
    assert.equal(db.materialize(b.accountId).character.gold,123);
    a.character.gold=99;assert.throws(()=>db.saveMany([a,{...b,id:'wrong-account-character'}]));
    assert.notEqual(db.materialize(a.accountId).character.gold,99);
  }finally{db.close();}
});
test('Roboczy podział EXP ogranicza powerleveling i nie daje bonusu grupowego',()=>{
  assert.equal(groupExperience([10,10],100),50);
  assert.equal(groupExperience([10,20],100),5);
  assert.equal(groupExperience([10,21],100),0);
});

test('G zaprasza tylko bliskich i zgodnych z prywatnością; lista znajomych jest prywatna',()=>{
  const w=world(),[a,b,c,d,e]=add(w,5);
  near(w,a,b,c,d);Object.assign(e,{x:a.x+500,y:a.y});
  assert.ok(w.command(b.id,{type:'partyPrivacy',mode:'friends'},0));
  assert.ok(w.command(c.id,{type:'partyPrivacy',mode:'none'},0));
  assert.ok(w.command(a.id,{type:'partyInviteNearby'},0));
  assert.equal(w.party.view(b.id).invite,null);assert.equal(w.party.view(c.id).invite,null);
  assert.equal(w.party.view(e.id).invite,null);
  const invite=w.party.view(d.id).invite;assert.ok(invite);assert.equal(invite.remainingMs,30000);
  assert.ok(w.command(d.id,{type:'partyRespond',token:invite.token,accept:false},1));
  assert.equal(w.command(a.id,{type:'partyInvite',targetId:d.id},29999),false);
  befriend(w,b,a,10);
  assert.deepEqual(w.party.view(b.id).friends.map(f=>f.id),[a.id]);assert.deepEqual(w.party.view(a.id).friends.map(f=>f.id),[b.id]);
  assert.ok(w.command(a.id,{type:'partyInviteNearby'},29999));
  assert.ok(w.party.view(b.id).invite);assert.equal(w.party.view(d.id).invite,null);
  assert.ok(w.command(a.id,{type:'partyInvite',targetId:d.id},30000));
  const revoked=w.party.view(b.id).invite.token;
  assert.ok(w.command(b.id,{type:'friendRemove',targetId:a.id},30000));
  assert.equal(w.party.view(b.id).invite,null);
  assert.equal(w.command(b.id,{type:'partyRespond',token:revoked,accept:true},30000),false);
});
test('Prywatność zaproszeń i kontakty są zapisywane w SQLite',async()=>{
  const db=new AccountStore(':memory:');
  try{
    const w=world(),a=w.join((await db.register({login:'friend_a',password:'test12345',nickname:'Alfa',profession:'mag'})).record),
      b=w.join((await db.register({login:'friend_b',password:'test12345',nickname:'Bravo',profession:'wojownik'})).record);
    w.contactStore=db;befriend(w,a,b,0,true);
    assert.ok(w.command(a.id,{type:'partyPrivacy',mode:'friends'},0));
    db.save(a);const record=db.materialize(a.accountId);
    assert.deepEqual(record.character.social,{partyPrivacy:'friends',friends:[{id:b.id,nickname:b.nickname,confirmed:true}]});
    assert.deepEqual(db.materialize(b.accountId).character.social.friends,[{id:a.id,nickname:a.nickname,confirmed:true}]);
    assert.ok(w.command(a.id,{type:'enemyAdd',targetId:b.id},0));
    db.save(a);assert.deepEqual(db.materialize(a.accountId).character.social,{partyPrivacy:'friends',friends:[],enemies:[{id:b.id,nickname:b.nickname}]});
    assert.deepEqual(db.materialize(b.accountId).character.social.friends,[]);
  }finally{db.close();}
});
test('LPM i PPM wymagają sąsiedztwa; szybka walka solo daje EXP tylko raz i kończy się w 500 ms symulowanego czasu',()=>{
  const w=world(),[a,b]=add(w,2);const m=monster(w);
  Object.assign(a,{mapKey:'mapa001',x:m.x-250,y:m.y});
  for(const mode of ['manual','quick'])assert.equal(w.command(a.id,{type:'engageMonster',id:m.id,mode},0),false);
  assert.equal(a.combat,null);assert.equal(a.route.length,0);near(w,a);
  assert.ok(w.command(a.id,{type:'engageMonster',id:m.id,mode:'quick'},0));assert.equal(a.combat.fight.auto,true);
  for(let t=50;t<=500&&!a.combat.fight.result;t+=50)w.tick(t);assert.equal(a.combat.fight.result,'win');assert.equal(a.character.experience,15);
  assert.equal(w.command(b.id,{type:'engageMonster',id:m.id,mode:'quick'},100),false);w.tick(100);
  assert.equal(a.character.experience,15);
});
test('PPM lidera automatyzuje całą drużynę, PPM zwykłego członka tylko własną postać',()=>{
  for(const leaderAttacks of [true,false]){
    const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);
    const p=leaderAttacks?a:b;
    assert.ok(w.command(p.id,{type:'engageMonster',id:monster(w).id,mode:'quick'},0));
    const g=p.combat.group;assert.equal(g.auto.size,leaderAttacks?2:1);
    assert.ok(g.auto.has(g.actorIds.get(p.id)));
    if(leaderAttacks){for(let t=50;t<=500&&!g.fight.result;t+=50)w.tick(t);assert.equal(g.fight.result,'win');assert.equal(a.character.experience,7);assert.equal(b.character.experience,7);}
  }
});
test('Protokół G, prywatność, znajomi i tryb ataku nie przyjmują parametrów klienta jako faktów',()=>{
  const w=world(),[a,b]=add(w,2),parse=x=>parseCommand(JSON.stringify(x));
  assert.deepEqual(parse({type:'partyInviteNearby',range:99999,from:b.id}),{type:'partyInviteNearby'});
  assert.equal(parse({type:'partyPrivacy',mode:'custom'}),null);
  assert.equal(parse({type:'friendAdd',targetId:'x'}),null);
  assert.deepEqual(parse({type:'friendAdd',targetId:b.id,nickname:'oszust'}),{type:'friendAdd',targetId:b.id});
  assert.deepEqual(parse({type:'engageMonster',id:monster(w).id,mode:'quick',damage:999}),{type:'engageMonster',id:monster(w).id,mode:'quick'});
  assert.equal(parse({type:'engageMonster',id:monster(w).id,mode:'god'}),null);
});
test('Kafelki i skróty: G, Z, S; X zarezerwowany, bez aktywacji podczas pisania',async()=>{
  const {HUD_TILES,HUD_TILE_SIZE,HUD_TILE_GAP,shortcutAction}=await import('../src/ui/HUDBar.js');
  const {CHAT_COLORS,isOwnChat}=await import('../src/ui/ChatPanel.js');
  assert.equal(HUD_TILES.length,8);assert.equal(HUD_TILE_SIZE*8+HUD_TILE_GAP*7,467);
  assert.deepEqual(HUD_TILES.map(x=>x[0]),['world','mini','friends','clan','skills','party','quests','settings']);
  const e=key=>({key,target:{tagName:'CANVAS'}});
  assert.equal(shortcutAction(e('g')),'invite');assert.equal(shortcutAction(e('v')),null);
  assert.equal(shortcutAction(e('s')),null);assert.equal(shortcutAction(e('s'),{combat:true}),'auto');
  assert.equal(shortcutAction(e('z'),{combat:true}),null);assert.equal(shortcutAction(e('z'),{combat:true,finished:true}),'finish');
  assert.equal(shortcutAction(e('x')),'pvpAttack');assert.equal(shortcutAction(e('x'),{combat:true}),null);assert.equal(shortcutAction(e('s'),{combat:true,pvp:true}),null);assert.equal(shortcutAction({...e('g'),target:{tagName:'INPUT'}}),null);
  assert.equal(shortcutAction({...e('s'),repeat:true},{combat:true}),null);
  assert.equal(shortcutAction(e('g'),{blocked:true}),null);
  assert.equal(CHAT_COLORS.Grupa,'#c0a0ed');assert.equal(CHAT_COLORS.Prywatny,'#e9ce60');
  assert.ok(isOwnChat({nick:'A',channel:'Grupa'},'A'));assert.equal(isOwnChat({nick:'A',channel:'Grupa'},'B'),false);
});

test('Kompaktowy panel grupy nie blokuje ruchu; zaproszenie ma osobne odliczanie i wysyła wyłącznie token',async()=>{
  const {default:PartyPanel}=await import('../src/ui/PartyPanel.js');
  const oldDoc=globalThis.document,oldWindow=globalThis.window;
  const make=tag=>({tag,style:{},children:[],listeners:{},textContent:'',append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},setAttribute(){},addEventListener(ev,fn){this.listeners[ev]=fn;},remove(){}});
  globalThis.document={createElement:make};globalThis.window={addEventListener(){},removeEventListener(){}};
  try{
    const root=make('root'),sent=[],s={cameras:{main:{x:360,y:0,width:920,height:600}},game:{canvas:{focus(){}}}};
    const p=new PartyPanel(s,root,m=>{sent.push(m);return true;});
    p.update({party:null,friends:[],privacy:'all',invite:{token:'token',nickname:'Alfa',remainingMs:29900}},[], 'self');
    assert.equal(p.popup.style.display,'block');assert.equal(p.popup.style.left,'820px');assert.equal(p.popup.style.top,'300px');
    assert.equal(p.inviteNick.textContent,'Alfa');assert.equal(p.timerLabel.textContent,'Pozostało 30 s');
    assert.notEqual(s.partyPanelOpen,true);
    p.toggle('party');assert.equal(p.panel.style.display,'block');assert.notEqual(s.partyPanelOpen,true);
    p.toggle('party');assert.equal(p.panel.style.display,'none');
    p.yes.listeners.click();assert.deepEqual(sent,[{type:'partyRespond',token:'token',accept:true}]);assert.equal(p.popup.style.display,'none');
    p.tick();assert.equal(p.popup.style.display,'none');
    p.update({party:null,friends:[],privacy:'all',invite:{token:'other',nickname:'Beta',remainingMs:0}},[],'self');
    assert.equal(p.popup.style.display,'none');p.destroy();
  }finally{if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;}
});

test('Lokacja i koordynaty mają jeden format, schowek dostaje pełną nieuciętą nazwę',async()=>{
  const {locationInfo,copyLocation,locationBox,minimapBox}=await import('../src/ui/HUDLocation.js');
  const map={tileWidth:32,tileHeight:32,width:80,height:80};
  const info=locationInfo(' Mroczny Las ',{x:1602,y:1578},map);
  assert.deepEqual(info,{name:'Mroczny Las',coords:'50,49',text:'Mroczny Las 50,49'});
  assert.equal(locationInfo('Mapa',{x:-14,y:9999},map).coords,'0,79');
  assert.equal(locationInfo('Mapa',null,map).text,'Mapa');
  const copies=[];
  assert.ok(await copyLocation(info.text,{clipboard:{async writeText(text){copies.push(text);}}}));
  assert.deepEqual(copies,['Mroczny Las 50,49']);
  assert.equal(await copyLocation('',{clipboard:{writeText(){throw Error('nie wywoływać');}}}),false);
  assert.equal(await copyLocation('Mapa 1,2',{clipboard:{async writeText(){throw Error('brak dostępu');}},doc:null}),false);
  const viewport={x:360,y:0,width:920,height:600};
  const mini=minimapBox(viewport),loc=locationBox(viewport,mini.width);
  assert.equal(mini.width,206);assert.equal(mini.x+mini.width,1280);assert.equal(mini.y,viewport.y);
  assert.ok(loc.x>=viewport.x+54+5&&loc.x+loc.maxWidth<mini.x);
});
test('Traper zachowuje identyfikator, dystans, sprzęt i komplet emblematów profesji',async()=>{
  const {default:PlayerStats,PROFESSIONS}=await import('../src/player/PlayerStats.js');
  const {PROFESSION_NAMES,itemDefinition,requirementError}=await import('../src/items/ItemCatalog.js');
  const {PROFESSION_ICONS}=await import('../src/ui/HUDIcons.js');
  const c=PlayerStats.createCharacter('Test','lucznik');
  assert.equal(c.profession,'lucznik');assert.equal(PROFESSIONS.lucznik.attackRange,'ranged');
  assert.equal(PlayerStats.getProfessionName(c),'Traper');assert.equal(PROFESSION_NAMES.lucznik,'Traper');
  assert.equal(requirementError(c,itemDefinition('hunting_bow')),'');
  assert.equal(Object.keys(PROFESSION_ICONS).length,5);
  assert.equal(PROFESSION_ICONS.lucznik,'bow');assert.equal(PROFESSION_ICONS.skrytobojca,'daggers');
});

test('Kompani: pozycja między mapami, status i relacja są prywatne; wrogowie nie udostępniają kordów',async()=>{
  const {socialRelation}=await import('../src/ui/MapPlayerAura.js');
  const w=world(),[a,b,c]=add(w,3);
  befriend(w,a,b,0);
  b.mapKey='mapa002';b.x=1602;b.y=1562;
  let v=w.snapshot(a.id).partyState;
  assert.equal(v.friends[0].online,true);
  assert.deepEqual(v.friends[0].location,{name:'Mapa 002',coords:'50,49',text:'Mapa 002 50,49'});
  assert.deepEqual(v.friends[0].appearance,{texture:'hero',frame:0});
  assert.equal(socialRelation(v,b.id),'companion');
  assert.equal(socialRelation(w.snapshot(b.id).partyState,a.id),'companion');
  assert.equal(socialRelation(w.snapshot(c.id).partyState,b.id),null);
  b.mapKey='mapa001';
  assert.ok(w.command(a.id,{type:'enemyAdd',targetId:b.id},0));
  v=w.snapshot(a.id).partyState;
  assert.equal(v.friends.length,0);assert.equal(v.enemies[0].location,undefined);
  assert.equal(socialRelation(v,b.id),'enemy');assert.equal(socialRelation(w.snapshot(b.id).partyState,a.id),null);befriend(w,a,b,30000);
  assert.equal(w.party.view(a.id).enemies.length,0);
  w.players.delete(b.id);
  v=w.party.view(a.id);
  assert.equal(v.friends[0].online,false);assert.equal(v.friends[0].location,undefined);
  assert.ok(w.command(a.id,{type:'friendRemove',targetId:b.id},30000));
  assert.equal(socialRelation(w.party.view(a.id),b.id),null);
});
test('Prywatny czat adresowany do postaci: walidacja, historia obu stron, brak wycieku i wygasanie',()=>{
  const w=world(),[a,b,c]=add(w,3);let now=1000;
  const h=new ChatHistory({clock:()=>now});
  const m=parseCommand(JSON.stringify({type:'chat',channel:'Prywatny',targetId:b.id,body:' Test ',senderId:c.id}));
  assert.deepEqual(m,{type:'chat',channel:'Prywatny',targetId:b.id,body:'Test'});
  const row=h.addPrivate(a,b,m);
  assert.equal(row.senderId,a.id);assert.equal(row.recipientId,b.id);
  assert.equal(h.snapshot('mapa001',null,a.id).messages.length,1);
  assert.equal(h.snapshot('mapa002',null,b.id).messages.length,1);
  assert.equal(h.snapshot('mapa001',null,c.id).messages.length,0);
  assert.equal(h.snapshot('mapa001').messages.length,0);
  const t=new ChatTranscript('mapa001',()=>now);t.setSelf(c.id);assert.equal(t.add(row),false);
  t.setSelf(a.id);assert.ok(t.add(row));t.setMap('mapa002');assert.equal(t.messages()[0].recipientNickname,b.nickname);
  t.setSelf(b.id);assert.equal(t.messages().length,0);assert.ok(t.add(row));
  now+=600001;assert.equal(h.snapshot('mapa001',null,a.id).messages.length,0);
  assert.equal(t.messages().length,0);
  assert.equal(parseCommand(JSON.stringify({type:'enemyAdd',targetId:'x'})),null);
  assert.deepEqual(parseCommand(JSON.stringify({type:'enemyAdd',targetId:b.id})),{type:'enemyAdd',targetId:b.id});
});
test('Przypięte panele: zmiana rozdzielczości, względna pozycja, granice i zachowanie ustawień',async()=>{
  const {DockablePanel,dockPosition}=await import('../src/ui/DockablePanel.js');
  const m={x:360,y:0,width:920,height:600},anchor=(map,w)=>({x:map.x+map.width-w,y:map.y});
  assert.deepEqual(dockPosition(m,206,240,anchor,{pinned:true}),{x:1074,y:0});
  assert.deepEqual(dockPosition(m,206,240,anchor,{pinned:false,rx:2,ry:-1}),{x:1074,y:0});
  const n=()=>({style:{display:'block',width:'206px'},offsetWidth:206,offsetHeight:240,listeners:{},setAttribute(){},addEventListener(e,f){this.listeners[e]=f;}});
  const root={offsetWidth:1280,offsetHeight:600,getBoundingClientRect:()=>({width:1920,height:900})};
  const panel=n(),handle=n(),pin=n(),store=new Map(),orig=globalThis.localStorage;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
  try{
    const options={root,panel,handle,pin,key:'test',getMap:()=>m,anchor};
    const dock=new DockablePanel(options);dock.layout();dock.toggle();
    assert.equal(dock.state.pinned,false);assert.equal(panel.style.left,'1074px');
    handle.listeners.pointerdown({button:0,pointerId:1,clientX:1600,clientY:20,preventDefault(){},stopPropagation(){}});
    handle.listeners.pointermove({pointerId:1,clientX:1300,clientY:170,preventDefault(){},stopPropagation(){}});
    handle.listeners.pointerup({pointerId:1});
    assert.equal(panel.style.left,'874px');assert.equal(panel.style.top,'100px');
    const other=new DockablePanel({...options,handle:n(),pin:n()});
    assert.equal(other.state.pinned,false);other.layout();assert.equal(panel.style.left,'874px');
    m.width=500;other.layout();assert.ok(parseFloat(panel.style.left)+206<=m.x+m.width);
    other.toggle();assert.equal(panel.style.left,'654px');assert.equal(panel.style.top,'0px');
  }finally{if(orig===undefined)delete globalThis.localStorage;else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:orig});}
});

test('Zaproszenie po nicku działa między mapami, token należy do odbiorcy, brak zgody nie tworzy relacji',()=>{
  const w=world(),[a,b,c]=add(w,3);b.mapKey='mapa002';
  const cmd={type:'friendAddByNick',nickname:b.nickname.toUpperCase()};
  assert.ok(w.command(a.id,cmd,0));
  const invite=w.party.view(b.id).friendInvite;assert.ok(invite);
  assert.equal(w.party.view(c.id).friendInvite,null);
  assert.equal(w.party.view(a.id).friends.length,0);assert.equal(w.party.view(b.id).friends.length,0);
  assert.equal(w.command(c.id,{type:'friendRespond',token:invite.token,accept:true},5),false);
  assert.equal(w.command(a.id,cmd,10),false);
  assert.ok(w.command(b.id,{type:'friendRespond',token:invite.token,accept:false},20));
  assert.equal(w.party.view(a.id).friends.length,0);
  assert.equal(w.command(a.id,cmd,29999),false);
  assert.ok(w.command(a.id,cmd,30000));
  const next=w.party.view(b.id).friendInvite;
  assert.equal(w.command(b.id,{type:'friendRespond',token:next.token,accept:true},60000),false);
  befriend(w,a,b,60000,true);
  assert.equal(w.party.view(a.id).friends[0].mapKey,'mapa002');
  assert.equal(w.party.view(b.id).friends[0].id,a.id);
  assert.equal(w.command(a.id,{type:'partyInvite',targetId:b.id},60000),false); // drużyna nadal tylko na wspólnej mapie
  assert.ok(w.command(a.id,{type:'enemyAddByNick',nickname:b.nickname},60000));
  assert.equal(w.party.view(a.id).enemies[0].id,b.id);assert.equal(w.party.view(b.id).enemies.length,0);
  assert.equal(w.party.view(b.id).friends.length,0);
  assert.equal(parseCommand(JSON.stringify({type:'friendAddByNick',nickname:'   '})),null);
  assert.deepEqual(parseCommand(JSON.stringify({type:'enemyAddByNick',nickname:'  Ecan  Lestrange ',id:a.id})),{type:'enemyAddByNick',nickname:'Ecan Lestrange'});
});
test('Wroga offline można dodać po nicku z bazy; usunięcie kamrata offline usuwa wzajemną relację trwale',async()=>{
  const db=new AccountStore(':memory:');
  try{
    const w=world();w.contactStore=db;
    const a=w.join((await db.register({login:'friend_c',password:'test12345',nickname:'Cecyl',profession:'mag'})).record);
    const b=w.join((await db.register({login:'friend_d',password:'test12345',nickname:'Dorian',profession:'mag'})).record);
    befriend(w,a,b,0,true);w.leave(b.id);
    assert.ok(w.command(a.id,{type:'friendRemove',targetId:b.id},1));
    assert.deepEqual(db.materialize(b.accountId).character.social.friends,[]);
    assert.equal(w.command(a.id,{type:'friendAddByNick',nickname:'Dorian'},30000),false);
    assert.ok(w.command(a.id,{type:'enemyAddByNick',nickname:'dorian'},30000));
    assert.equal(w.party.view(a.id).enemies[0].online,false);
    assert.equal(db.materialize(a.accountId).character.social.enemies[0].id,b.id);
  }finally{db.close();}
});
test('UI: niezależne zaproszenia, poprawny typ akceptacji i dodawanie nicku z obu zakładek',async()=>{
  const {default:PartyPanel}=await import('../src/ui/PartyPanel.js');
  const oldDoc=globalThis.document,oldWindow=globalThis.window;
  const make=tag=>({tag,style:{},children:[],listeners:{},textContent:'',value:'',append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},setAttribute(){},addEventListener(ev,fn){this.listeners[ev]=fn;},remove(){}});
  globalThis.document={createElement:make};globalThis.window={addEventListener(){},removeEventListener(){}};
  try{
    const root=make('root'),sent=[],s={cameras:{main:{x:360,y:0,width:920,height:600}},game:{canvas:{focus(){}}}};
    const p=new PartyPanel(s,root,m=>{sent.push(m);return true;});
    const friendInvite={token:'fr',nickname:'Radomir',remainingMs:29900};
    p.update({party:null,friends:[],friendInvite},[],'self');
    assert.match(p.inviteText.textContent,/kamratów/);
    const invite={token:'grp',nickname:'Alfa',remainingMs:29900};
    p.update({party:null,friends:[],friendInvite,invite},[],'self'); // nie przełączamy pytania pod kursorem
    p.yes.listeners.click();assert.deepEqual(sent[0],{type:'friendRespond',token:'fr',accept:true});
    p.tick();assert.match(p.inviteText.textContent,/drużyny/);p.no.listeners.click();assert.deepEqual(sent[1],{type:'partyRespond',token:'grp',accept:false});
    p.open('friends');p.contactNick.value=' Radomir ';p.submitContact();
    assert.deepEqual(sent[2],{type:'friendAddByNick',nickname:'Radomir'});
    p.contactResult({ok:true,action:'friendAddByNick',message:'Wysłano'});assert.equal(p.contactNick.value,'');
    p.contactResult({ok:true,message:'Przyjęto'}); // powiadomienie asynchroniczne
    p.tabButtons.enemies.listeners.click();p.contactNick.value='Dorian';p.submitContact();
    assert.deepEqual(sent[3],{type:'enemyAddByNick',nickname:'Dorian'});
    assert.equal(p.contactsPanel.style.display,'flex');assert.notEqual(s.partyPanelOpen,true);p.destroy();
  }finally{if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;}
});

test('Stary jednostronny wpis wymaga zgody, nie pokazuje położenia ani nie daje uprawnień drużyny',async()=>{
  const {socialRelation}=await import('../src/ui/MapPlayerAura.js');
  const w=world(),[a,b]=add(w,2);
  a.character.social={partyPrivacy:'friends',friends:[{id:b.id,nickname:b.nickname}]};
  const v=w.party.view(a.id);
  assert.equal(v.friends[0].confirmed,false);assert.equal(v.friends[0].location,undefined);
  assert.equal(socialRelation(v,b.id),null);
  assert.equal(w.command(b.id,{type:'partyInvite',targetId:a.id},0),false);
  befriend(w,a,b,0,true);
  assert.equal(w.party.view(a.id).friends[0].confirmed,true);
  assert.equal(socialRelation(w.party.view(a.id),b.id),'companion');
  assert.ok(w.command(b.id,{type:'partyInvite',targetId:a.id},0));
});

test('Zaokrąglone ramki zachowują wymiary, narożniki i rozmiar po zmianie okna',async()=>{
  const {roundedPoints,roundedBox,resizeRoundedBox,SKIN}=await import('../src/ui/WindowSkin.js');
  const bounds=pts=>[Math.min(...pts.filter((_,i)=>!(i%2))),Math.min(...pts.filter((_,i)=>i%2)),Math.max(...pts.filter((_,i)=>!(i%2))),Math.max(...pts.filter((_,i)=>i%2))];
  for(const [w,h,r] of [[38,38,4],[356,596,9],[7,4,50],[338,14,3]]){
    const points=roundedPoints(w,h,r);assert.deepEqual(bounds(points),[0,0,w,h]);
    assert.ok(points.every(Number.isFinite));
  }
  assert.deepEqual(roundedPoints(3,4,0),[0,0,3,0,3,4,0,4]);
  let resizeCount=0;
  const scene={add:{polygon(x,y,pts,fill,alpha){
    const [,,width,height]=bounds(pts);
    return {scene,x,y,width,height,fillColor:fill,fillAlpha:alpha,isFilled:true,strokeColor:null,
      setFillStyle(color,a){this.fillColor=color;this.fillAlpha=a;return this;},
      setStrokeStyle(w,c,a){this.lineWidth=w;this.strokeColor=c;this.strokeAlpha=a;this.isStroked=true;return this;},
      setTo(next){resizeCount++;[,,this.width,this.height]=bounds(next);return this;}};
  }}};
  const bg=roundedBox(scene,180,300,356,596,0x765638,1,9);
  assert.ok(!SKIN.window.includes('inset 0 0')&&!SKIN.panel.includes('inset 0 0'));
  resizeRoundedBox(bg,356,696);resizeRoundedBox(bg,356,696);
  assert.equal(resizeCount,1);assert.deepEqual([bg.width,bg.height],[356,696]);
  const {Theme}=await import('../src/ui/Theme.js'),original=Theme.id;
  try{Theme.track(bg);Theme.set('parchment');assert.equal(bg.fillColor,0xc0b198);Theme.set('classic');assert.equal(bg.fillColor,0x493b2e);}
  finally{Theme.set(original);}
});

test('Drużyna dostaje wygląd członków z serwera, a wiersz rysuje portret postaci',async()=>{
  const {default:PartyPanel}=await import('../src/ui/PartyPanel.js');
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);
  const data=w.party.view(a.id);
  assert.ok(data.party.members.every(m=>m.appearance.texture==='hero'&&m.appearance.frame===0));
  const oldDoc=globalThis.document,oldWindow=globalThis.window,draws=[];
  let recordPortrait=false;const image={};
  const make=tag=>({tag,style:{},children:[],listeners:{},attrs:{},textContent:'',append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},setAttribute(k,v){this.attrs[k]=v;},addEventListener(ev,fn){this.listeners[ev]=fn;},remove(){},
    ...(tag==='canvas'?{getContext:()=>recordPortrait?({drawImage:(...args)=>draws.push(args)}):null}:{})});
  globalThis.document={createElement:make};globalThis.window={addEventListener(){},removeEventListener(){}};
  try{
    const root=make('root'),scene={cameras:{main:{x:360,y:0,width:920,height:600}},game:{canvas:{focus(){}}},textures:{get(key){assert.equal(key,'hero');return {get(frame){assert.equal(frame,0);return {cutWidth:32,cutHeight:48,cutX:0,cutY:0,source:{image}};}};}}};
    const p=new PartyPanel(scene,root,()=>true);p.update(data,[],a.id);recordPortrait=true;p.toggle('party');
    const rows=p.groupBody.children.slice(0,2);
    assert.ok(rows.every(r=>r.children[0].tag==='canvas'&&r.children[0].attrs['aria-label'].startsWith('Wygląd postaci')));
    assert.equal(draws.length,2);assert.ok(draws.every(args=>args[0]===image&&args[7]<=30&&args[8]<=38));p.destroy();
  }finally{if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;}
});

test('9C: poległy w grupie PvE jest od razu w osadzie, po 30 s może chodzić i nadal uczestniczy w nagrodach',()=>{
  const w=world(),[a,b]=add(w,2);near(w,a,b);group(w,a,b);engage(w,a);
  const g=a.combat.group,f=g.fight;f.setNext('monster',0);f.setNext('player',100);f.setNext('player:2',100);
  a.character.resources.hp.current=1;
  // Wymuś pierwszy cel bez zmiany mechaniki silnika.
  assert.equal(f.selectTarget('monster','player'),true);
  assert.equal(w.groupCombat.step(g,0,false,null,'player'),true);
  assert.equal(f.isAlive('player'),false);assert.ok(g.fallen.has(a.id));
  assert.equal(a.mapKey,'mapa001');assert.equal(w.snapshot(a.id).recovery.unconsciousMs,30000);
  assert.equal(w.combat.packet(a,0).state,null);
  // Wstrzymaj kolejną turę tak, by walka trwała dłużej niż nieprzytomność.
  g.readyAt=31000;g.deadline=39000;
  w.tick(30000);
  assert.equal(a.character.resources.hp.current,a.character.resources.hp.max);
  assert.equal(f.isAlive('player'),false);
  assert.equal(w.command(a.id,{type:'move',direction:'right'},30000),true);
  assert.equal(w.waitingForGroup(a),true);
  f.setNext('player:2',0);f.setNext('monster',101);f.actor('monster').resources.hp.current=1;
  w.tick(31000);
  assert.equal(action(w,b,'combatAttack',{turn:f.turns}),true);
  assert.equal(g.fight.result,'win');assert.equal(a.character.experience,7);
});
