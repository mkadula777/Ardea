import test from 'node:test';
import assert from 'node:assert/strict';
import PlayerStats, { PROFESSIONS } from '../src/player/PlayerStats.js';
import InventorySystem from '../src/items/InventorySystem.js';
import { TurnFight, armorReduction } from '../src/combat/CombatEngine.js';

const actor = (name, overrides={}) => ({
  name, level: 50, resources: { hp: { current: 2000, max: 2000 } },
  baseStats: { physicalDamage: 1000, physicalDamageMin: 1000, physicalDamageMax: 1000,
    magicDamage: 0, armor: 0, magicResistance: 0, dodge: 0,
    attackSpeed: 1, criticalChance: 0, criticalMultiplier: 1.5, ...overrides }
});
const rng = (...values) => () => values.shift() ?? 0.99;

test('Pięć profesji, poziom i punkty umiejętności od 15', () => {
  assert.equal(Object.keys(PROFESSIONS).length, 5);
  for (const id of Object.keys(PROFESSIONS)) {
    const c = PlayerStats.createCharacter(id,id);
    PlayerStats.addExperience(c, 50*13*14);
    assert.equal(c.level,14);
    assert.equal(c.skillPoints,0);
    PlayerStats.addExperience(c,1400);
    assert.equal(c.level,15);
    assert.equal(c.skillPoints,1);
    assert.equal(c.statPoints,42);
    assert.ok(PlayerStats.getStats(c).attackSpeed > 0);
  }
});
test('Mana i energia odnawiają się po walce; HP pozostaje', () => {
  const c=PlayerStats.createCharacter('Mag','mag');
  c.resources.hp.current=10; c.resources.mana.current=0;
  PlayerStats.restoreCombatResources(c);
  assert.equal(c.resources.hp.current,10);
  assert.equal(c.resources.mana.current,c.resources.mana.max);
});
test('Redukcja pancerza zależna od poziomu atakującego', () => {
  assert.equal(armorReduction(1000,50),0.5);
  assert.equal(armorReduction(0,50),0);
  assert.ok(armorReduction(1000,100)<0.5);
});
test('Blok fizyczny i magiczny po redukcji pancerza', () => {
  for (const magic of [false,true]) {
    const a=actor('A',magic?{physicalDamage:0,magicDamage:1000,magicDamageMin:1000,magicDamageMax:1000}:{}); 
    const b=actor('B',{armor:1000,magicResistance:1000,block:40});
    b.attackRange=magic?'ranged':'melee'; // bez ruchu podejścia
    const f=new TurnFight(a,b,rng(0,0.9,0.5,0.9,0));
    assert.equal(f.turn,'player');
    assert.ok(f.attack('player'));
    assert.equal(b.resources.hp.current,1750);
    assert.equal(f.log.at(-1).blocked,true);
    assert.equal(f.log.at(-1).reduction,500);
    assert.equal(f.log.at(-1).blockReduction,250);
  }
});
test('Unik obowiązuje także przy ataku magicznym', () => {
  const a=actor('Mag',{physicalDamage:0,magicDamage:1000});
  const b=actor('B',{dodge:50}); b.attackRange='ranged';
  const f=new TurnFight(a,b,rng(0,0));
  f.attack('player');
  assert.equal(b.resources.hp.current,2000);
  assert.equal(f.log.at(-1).dodge,true);
});
test('Oddzielne szanse i mnożniki krytyka oraz obsługa starego EQ', () => {
  const c=PlayerStats.createCharacter('Mag','mag');
  c.equipmentBonuses={criticalChance:3,magicCriticalChance:12,magicCriticalMultiplier:0.25};
  const s=PlayerStats.getStats(c);
  assert.equal(s.physicalCriticalChance,8);
  assert.equal(s.magicCriticalChance,20);
  assert.equal(s.magicCriticalMultiplier,1.75);
  assert.equal(s.physicalCriticalMultiplier,1.5);
  assert.equal(s.criticalChance,20);
});
test('Magiczny krytyk korzysta z magicznej mocy i szansy', () => {
  const a=actor('Mag',{physicalDamage:0,magicDamage:1000,magicDamageMin:1000,magicDamageMax:1000,
    physicalCriticalChance:0,magicCriticalChance:50,physicalCriticalMultiplier:1.5,magicCriticalMultiplier:1.8});
  const b=actor('B'); b.attackRange='ranged';
  const f=new TurnFight(a,b,rng(0,0.9,0.5,0.1,0.9));
  f.attack('player');
  assert.equal(b.resources.hp.current,200);
});
test('Podejście jest jednorazowe i kosztuje jedną akcję', () => {
  const a=actor('Wojownik',{attackSpeed:2});
  const b=actor('Mag',{attackSpeed:1,physicalDamage:0,magicDamage:0}); b.attackRange='ranged';
  const f=new TurnFight(a,b,rng(0));
  assert.equal(f.turn,'player');
  f.attack('player');
  assert.equal(f.approaches.player,1);
  assert.equal(b.resources.hp.current,2000);
  f.attack(f.turn);
  assert.equal(f.attacks.player,1);
  assert.equal(f.approaches.player,1);
});
test('Obie profesje wręcz mogą bić od pierwszej akcji', () => {
  const f=new TurnFight(actor('A'),actor('B'),rng(0));
  f.attack('player');
  assert.equal(f.attacks.player,1);
  assert.equal(f.approaches.player,0);
});
test('SA zmienia proporcję akcji; remisy wybierają losową stronę', () => {
  const a=actor('A',{attackSpeed:2.5,physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0});
  const b=actor('B',{attackSpeed:2,physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0});
  const f=new TurnFight(a,b,rng(0.9));
  const order=[];
  for(let i=0;i<45;i++){order.push(f.turn); f.attack(f.turn);}
  assert.equal(f.attacks.player,25);
  assert.equal(f.attacks.monster,20);
  assert.ok(order.some((x,i)=>i>0&&x===order[i-1]));
});
test('Blok gracza wymaga tarczy, zdejmowanie usuwa jego bonus', () => {
  const c=PlayerStats.createCharacter('Pal','paladyn');
  const inv=new InventorySystem(c);
  const e=inv.add('wood_shield');
  assert.ok(inv.equip(e.page,e.index).ok);
  assert.equal(PlayerStats.getStats(c).block,5);
  assert.ok(inv.unequip('weaponLeft').ok);
  assert.equal(PlayerStats.getStats(c).block,0);
});

import {learnSkill,unlearnSkill,remainingPoints,selectBuild,skillInfo} from '../src/skills/SkillSystem.js';
const atLevel=(id,level=25)=>{
  const c=PlayerStats.createCharacter(id,id);
  PlayerStats.addExperience(c,50*(level-1)*level);
  PlayerStats.restoreResources(c);
  return c;
};
const learn=(c,id,n=1)=>{
  for(let i=0;i<n;i++)assert.ok(learnSkill(c,id),id+' pkt '+i);
  return c;
};
const nextFor=(f,side)=>{
  for(let i=0;i<20&&!f.result&&f.turn!==side;i++)f.attack(f.turn);
  assert.equal(f.turn,side);
};

test('Punkty umiejętności: blokada przed 15, zgodność profesji, trzy osobne zestawy',()=>{
  const c=atLevel('mag',14);
  assert.equal(learnSkill(c,'fireball'),false);
  PlayerStats.addExperience(c,1400);
  assert.equal(c.skillPoints,1);
  assert.equal(learnSkill(c,'power_strike'),false);
  assert.equal(learnSkill(c,'fireball'),true);
  assert.equal(remainingPoints(c),0);
  assert.equal(learnSkill(c,'thunder'),false);
  selectBuild(c,1);assert.equal(remainingPoints(c),1);
  assert.equal(learnSkill(c,'thunder'),true);
  selectBuild(c,0);
  assert.equal(c.skills.fireball,1);
  assert.equal(c.skills.thunder,undefined);
  unlearnSkill(c,'fireball');assert.equal(remainingPoints(c),1);
});
test('Pasywki przeliczają statystyki tylko z aktywnego buildu, nie leczą',()=>{
  const c=atLevel('paladyn');
  const hp=c.resources.hp.current;
  learn(c,'vitality',2);learn(c,'reflex');
  PlayerStats.updateResources(c);
  assert.ok(c.resources.hp.max>hp);
  assert.equal(c.resources.hp.current,hp);
  assert.ok(PlayerStats.getStats(c).attackSpeed>.95);
  selectBuild(c,1);PlayerStats.updateResources(c);
  assert.equal(c.resources.hp.max,hp);
  assert.equal(c.resources.hp.current,hp);
});
test('Walka nie pozwala zużyć niepoznanej umki, a koszt i bonus są naliczane tylko raz',()=>{
  const c=atLevel('mag');learn(c,'fireball',2);
  const target=actor('Cel',{attackSpeed:.5,physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0});target.attackRange='ranged';
  const f=new TurnFight(c,target,()=>.99);
  const cost=f.getSkill('player','fireball').cost,initial=c.resources.mana.current;
  const before=target.resources.hp.current;
  assert.equal(f.attack('player','thunder'),false);
  assert.equal(f.turns,0);
  assert.ok(f.attack('player','fireball'));
  assert.equal(c.resources.mana.current,initial-cost);
  assert.ok(target.resources.hp.current<before);
  assert.equal(f.skillUses.player,1);
  nextFor(f,'player');
  c.resources.mana.current=0;
  const currentTurn=f.turns;
  assert.equal(f.attack('player','fireball'),false);
  assert.equal(f.turns,currentTurn);
  assert.ok(f.attack('player'));
  assert.equal(c.resources.mana.current,0);
});
test('Zestaw umiejętności jest zamrożony na czas walki',()=>{
  const c=atLevel('mag');learn(c,'fireball');
  const target=actor('Cel',{attackSpeed:.5});
  const f=new TurnFight(c,target,()=>.99);
  selectBuild(c,1);learn(c,'thunder');
  assert.ok(f.getSkill('player','fireball'));
  assert.equal(f.getSkill('player','thunder'),null);
});
test('Odnowa zużywa jeden ruch i działa raz na walkę',()=>{
  const c=atLevel('mag');learn(c,'recover',3);
  const b=actor('Cel',{physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0,attackSpeed:.1});
  b.attackRange='ranged';
  const f=new TurnFight(c,b,()=>.99);
  assert.ok(!f.canUseSkill('player','recover'));
  c.resources.mana.current=0;
  const info=f.getSkill('player','recover');
  const recovered=Math.round(info.recovery*c.resources.mana.max);
  assert.ok(f.attack('player','recover'));
  assert.equal(c.resources.mana.current,recovered);
  assert.equal(f.turns,1);
  assert.equal(f.attacks.player,0);
  c.resources.mana.current=0;
  nextFor(f,'player');
  assert.equal(f.attack('player','recover'),false);
});
test('Przed podejściem nie można użyć ataku wręcz; koszt nie przepada',()=>{
  const c=atLevel('wojownik');learn(c,'power_strike');
  const b=actor('Cel',{attackSpeed:.5,physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0});b.attackRange='ranged';
  const f=new TurnFight(c,b,()=>.99);
  const energy=c.resources.energy.current;
  assert.equal(f.attack('player','power_strike'),false);
  assert.equal(c.resources.energy.current,energy);
  assert.ok(f.attack('player'));
  assert.equal(f.approaches.player,1);
  nextFor(f,'player');
  assert.ok(f.attack('player','power_strike'));
  assert.ok(c.resources.energy.current<energy);
});
test('Tarcza Paladyna absorbuje, leczy i wygasa po dwóch jego ruchach',()=>{
  const c=atLevel('paladyn');learn(c,'protective_shield');
  c.baseStats.attackSpeed=2;PlayerStats.restoreResources(c);
  const b=actor('Cel',{physicalDamage:100,physicalDamageMin:100,physicalDamageMax:100,attackSpeed:1.9});
  const f=new TurnFight(c,b,()=>.99);
  const hp=c.resources.hp.max,absorb=f.getSkill('player','protective_shield').absorb;
  assert.ok(f.attack('player','protective_shield'));
  const mana=c.resources.mana.current;
  assert.equal(f.turn,'monster');
  assert.ok(f.attack('monster'));
  assert.equal(c.resources.hp.current,hp-Math.max(0,100-2*absorb));
  assert.equal(f.log.at(-1).absorbed,absorb);
  assert.equal(c.resources.mana.current,mana);
  nextFor(f,'player');f.attack('player');
  assert.ok(f.effects.player.shield);
  nextFor(f,'player');f.attack('player');
  assert.equal(f.effects.player.shield,undefined);
});
test('Święte uderzenie zawiera dwa typy obrażeń, podwójne cięcie dwa trafienia',()=>{
  for(const [id,skill] of [['paladyn','holy_strike'],['skrytobojca','double_cut']]){
    const c=atLevel(id);learn(c,skill);
    const b=actor('Cel',{attackSpeed:.5});
    const f=new TurnFight(c,b,()=>.99);
    assert.ok(f.attack('player',skill));
    const hits=f.log.filter(e=>e.type==='attack');
    assert.equal(f.turns,1);
    if(id==='paladyn')assert.deepEqual(hits[0].parts.map(p=>p.type),['physical','magic']);
    else assert.equal(hits.length,2);
  }
});
test('Trucizna bazowa pozostaje, bonus umiejętności wygasa po ruchach celu',()=>{
  const c=atLevel('lucznik');learn(c,'poison_arrow');
  c.equipmentBonuses.poisonDamage=20;
  const b=actor('Cel',{hp:10000,attackSpeed:1,physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0});
  b.attackRange='ranged';b.resources.hp={current:10000,max:10000};
  const f=new TurnFight(c,b,()=>.99);
  assert.ok(f.attack('player','poison_arrow'));
  assert.equal(f.poison.monster.base,20);
  assert.ok(f.poison.monster.bonus>0);
  const n=f.poison.monster.remaining;
  for(let i=0;i<n;i++){nextFor(f,'monster');f.attack('monster');}
  assert.equal(f.poison.monster.remaining,0);
  assert.equal(f.poison.monster.bonus,0);
  assert.equal(f.poison.monster.base,20);
  nextFor(f,'monster');const hp=b.resources.hp.current;f.attack('monster');
  assert.equal(b.resources.hp.current,hp-20);
});
test('Spowolnienie przesuwa oczekujący ruch i znika po dwóch ruchach celu',()=>{
  const c=atLevel('mag');learn(c,'thunder');
  const b=actor('Cel',{attackSpeed:.8,physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0});
  b.attackRange='ranged';
  const f=new TurnFight(c,b,()=>.99);
  const old=f.nextMonster;
  assert.ok(f.attack('player','thunder'));
  assert.ok(f.nextMonster>old);
  assert.ok(f.effects.monster.slow);
  for(let i=0;i<2;i++){nextFor(f,'monster');f.attack('monster');}
  assert.equal(f.effects.monster.slow,undefined);
});
test('Ogłuszenie nie może odebrać dwóch kolejnych ruchów celu',()=>{
  const c=atLevel('wojownik');learn(c,'stun_strike');
  c.baseStats.attackSpeed=1.5;
  c.resources.energy.max=c.resources.energy.current=1000;
  const b=actor('Cel',{attackSpeed:1.4,physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0});
  // Wszystkie rzuty ogłuszenia udane; unik przeciwnika ma 0%.
  const f=new TurnFight(c,b,()=>0);
  assert.ok(f.attack('player','stun_strike'));
  assert.ok(f.isStunned('monster'));
  nextFor(f,'monster');f.attack('monster');
  assert.equal(f.attacks.monster,0);
  assert.ok(f.effects.monster.stunImmune);
  nextFor(f,'player');f.attack('player','stun_strike');
  assert.ok(!f.isStunned('monster'));
  nextFor(f,'monster');f.attack('monster');
  assert.equal(f.attacks.monster,1);
});
test('Włączenie automatu zwiększa liczbę użyć umiejętności, zwykłe ruchy nadal działają',()=>{
  const c=atLevel('mag');learn(c,'fireball',3);learn(c,'recover',3);
  const b=actor('Cel',{physicalDamage:0,physicalDamageMin:0,physicalDamageMax:0,attackSpeed:.8});
  b.attackRange='ranged';b.resources.hp={current:10000,max:10000};
  const f=new TurnFight(c,b,()=>.99,{log:false});
  for(let i=0;i<30&&!f.result;i++)f.autoAttack(f.turn);
  assert.ok(f.skillUses.player>0);
  assert.ok(f.usedRecovery.player);
  assert.ok(f.attacks.player>f.skillUses.player-1);
  assert.ok(c.resources.mana.current>=0);
});
test('Leczenie jest umiejętnością Paladyna, ograniczoną do maksymalnego HP',()=>{
  const pal=atLevel('paladyn');learn(pal,'heal');
  const mag=atLevel('mag');
  assert.equal(learnSkill(mag,'heal'),false);
  pal.resources.hp.current=pal.resources.hp.max-10;
  const target=actor('Cel',{attackSpeed:.5});
  const f=new TurnFight(pal,target,()=>.99);
  const mana=pal.resources.mana.current;
  assert.ok(f.attack('player','heal'));
  assert.equal(pal.resources.hp.current,pal.resources.hp.max);
  assert.equal(pal.resources.mana.current,mana-f.getSkill('player','heal').cost);
});
test('Unik nie zwraca kosztu umiejętności i nie nakłada trucizny',()=>{
  const c=atLevel('lucznik');learn(c,'poison_arrow');
  const b=actor('Cel',{attackSpeed:.5,dodge:50});b.attackRange='ranged';
  const f=new TurnFight(c,b,()=>0);
  const mana=c.resources.energy.current;
  assert.ok(f.attack('player','poison_arrow'));
  assert.equal(c.resources.energy.current,mana-f.getSkill('player','poison_arrow').cost);
  assert.equal(f.poison.monster.bonus,0);
  assert.equal(b.resources.hp.current,b.resources.hp.max);
});
test('Miażdżący cios osłabia tylko pancerz fizyczny, nie magiczny',()=>{
  const c=atLevel('wojownik');learn(c,'crush');
  const b=actor('Cel',{attackSpeed:.5,armor:200,magicResistance:200});
  const f=new TurnFight(c,b,()=>.99);
  assert.ok(f.attack('player','crush'));
  assert.ok(f.effects.monster.armorDown);
  assert.equal(f.monsterStats.magicResistance,200);
  assert.equal(f.monsterStats.armor,200);
});

import { skillSummary } from '../src/skills/SkillSystem.js';
import { combatLogLines, LOG_COLORS } from '../src/ui/CombatLog.js';

test('Grom losuje 50–150% wyłącznie bonusu, a nie ataku bazowego',()=>{
  for(const [roll,power] of [[0,50],[.5,100],[.819,132],[.99999,150]]){
    const c=learn(atLevel('mag'),'thunder');
    const b=actor('Cel',{attackSpeed:.1});b.attackRange='ranged';
    const f=new TurnFight(c,b,rng(0,.99,roll,.5,.99,.99));
    Object.assign(f.playerStats,{magicDamageMin:100,magicDamageMax:100,magicCriticalChance:0});
    const info=f.getSkill('player','thunder');
    assert.equal(info.name,'Grom z nieba');
    assert.match(skillSummary(info),/50–150%/);
    assert.ok(f.attack('player','thunder'));
    const hit=f.log.find(e=>e.type==='attack');
    assert.equal(hit.skillPowerPercent,power);
    assert.equal(hit.baseDamage,100);
    assert.equal(hit.skillBonus,Math.round(info.bonus*power/100));
    assert.equal(hit.raw,100+hit.skillBonus);
    assert.equal(hit.damage,hit.raw);
    assert.ok(f.effects.monster.slow);
    const display=combatLogLines(hit);
    assert.ok(display.some(l=>l.parts.some(p=>p.text===String(hit.skillBonus)&&p.color===LOG_COLORS.thunder)));
    assert.ok(!display.flatMap(l=>l.parts).some(p=>p.text.includes('Wylosowana moc')));
    assert.ok(!display.flatMap(l=>l.parts).some(p=>p.text===power+'%'));
  }
});
test('Ognisty podmuch: baza i bonus, następnie krytyk, pancerz i blok',()=>{
  const c=learn(atLevel('mag'),'fireball');
  const b=actor('Cel',{attackSpeed:.1,magicResistance:500,block:40});b.attackRange='ranged';
  const f=new TurnFight(c,b,rng(0,.99,.5,0,0));
  Object.assign(f.playerStats,{magicDamageMin:100,magicDamageMax:100,magicCriticalChance:50,magicCriticalMultiplier:2});
  const info=f.getSkill('player','fireball');
  assert.equal(info.name,'Ognisty podmuch');
  assert.ok(f.attack('player','fireball'));
  const hit=f.log.find(e=>e.type==='attack');
  assert.equal(hit.baseDamage,100);
  assert.equal(hit.skillBonus,info.bonus);
  assert.equal(hit.afterCrit,hit.raw*2);
  assert.equal(hit.reduction,hit.raw);
  assert.equal(hit.damage,Math.round(hit.raw/2));
  assert.equal(hit.skillPowerPercent,undefined);
  const lines=combatLogLines(hit);
  assert.ok(lines.some(l=>l.parts.map(p=>p.text).join('')==='Atak: 100 + '+info.bonus+' = '+hit.raw));
  assert.ok(lines.some(l=>l.parts.some(p=>p.text===String(info.bonus)&&p.color===LOG_COLORS.fire)));
  assert.equal(lines.flatMap(l=>l.parts).filter(p=>p.color===LOG_COLORS.fire).length,1);
});
test('Mieszany i podwójny cios dzielą bonus bez podwójnego zaokrąglania',()=>{
  for(const [profession,skill] of [['paladyn','holy_strike'],['skrytobojca','double_cut']]){
    const c=learn(atLevel(profession),skill,profession==='skrytobojca'?2:1);
    const b=actor('Cel',{attackSpeed:.1});b.resources.hp={current:20000,max:20000};
    const f=new TurnFight(c,b,()=>.99);
    assert.ok(f.attack('player',skill));
    const hits=f.log.filter(e=>e.type==='attack');
    const bonus=f.getSkill('player',skill).bonus;
    assert.equal(hits.reduce((sum,h)=>sum+h.skillBonus,0),bonus);
    for(const h of hits){
      assert.equal(h.baseDamage+h.skillBonus,h.raw);
      if(h.parts)assert.equal(h.parts.reduce((sum,p)=>sum+p.skillBonus,0),bonus);
    }
  }
});
test('Fizyczne liczby srebrne, trucizna zielona, tekst neutralny',()=>{
  const f=new TurnFight(actor('A'),actor('B'),rng(0,.99,.5,.99,.99));
  f.attack('player');
  const hit=f.log.at(-1),lines=combatLogLines(hit);
  assert.equal(hit.skillBonus,0);
  assert.equal(hit.baseDamage,1000);
  const steel=lines.flatMap(l=>l.parts).filter(p=>p.color===LOG_COLORS.physical);
  assert.deepEqual(steel.map(p=>p.text),['1000']);
  const c=learn(atLevel('lucznik'),'poison_arrow');
  const b=actor('Cel',{attackSpeed:.1});b.attackRange='ranged';
  const p=new TurnFight(c,b,()=>.99);
  assert.ok(p.attack('player','poison_arrow'));
  const poison=p.log.find(e=>e.type==='attack');
  assert.deepEqual(combatLogLines(poison).flatMap(l=>l.parts).filter(s=>s.color===LOG_COLORS.poison).map(s=>s.text),[String(poison.skillBonus)]);
  p.poisonTick('monster');
  const tick=p.log.at(-1);
  assert.equal(tick.effect,'poison');
  assert.deepEqual(combatLogLines(tick).flatMap(l=>l.parts).filter(s=>s.color===LOG_COLORS.poison).map(s=>s.text),[String(tick.damage)]);
});
test('Unik Gromu nie losuje bonusu ani nie nakłada spowolnienia',()=>{
  const c=learn(atLevel('mag'),'thunder');
  const b=actor('Cel',{attackSpeed:.1,dodge:50});b.attackRange='ranged';
  let calls=0;
  const f=new TurnFight(c,b,()=>{calls++;return 0;});
  assert.ok(f.attack('player','thunder'));
  assert.equal(calls,2);
  assert.equal(f.log.at(-1).dodge,true);
  assert.equal(f.log.at(-1).skillPowerPercent,undefined);
  assert.equal(f.effects.monster.slow,undefined);
});

import CombatPanel, { resourceBarState } from '../src/ui/CombatPanel.js';
test('Pasek many i energii wybiera poprawny zasób i pokazuje bieżącą pulę',()=>{
  const resources={mana:{current:100,max:200},energy:{current:80,max:200}};
  for(const profession of ['mag','paladyn']){
    assert.deepEqual(resourceBarState(profession,resources),{key:'mana',fraction:.5,text:'Mana: 100/200 · 50%'});
  }
  for(const profession of ['wojownik','lucznik','skrytobojca']){
    assert.deepEqual(resourceBarState(profession,resources),{key:'energy',fraction:.4,text:'Energia: 80/200 · 40%'});
  }
});
test('Pasek zasobu: zero, limit maksymalny i brak zasobu',()=>{
  assert.equal(resourceBarState('mag',{mana:{current:0,max:200}}).fraction,0);
  assert.equal(resourceBarState('mag',{mana:{current:200,max:200}}).fraction,1);
  assert.equal(resourceBarState('mag',{mana:{current:205,max:200}}).fraction,1);
  assert.equal(resourceBarState('mag',{mana:{current:-5,max:200}}).fraction,0);
  assert.deepEqual(resourceBarState('mag',{}),{key:'mana',fraction:0,text:'Mana: 0/0 · 0%'});
});

test('Pasek animuje zmianę zasobu, ale nie restartuje animacji co odświeżenie',()=>{
  const changes=[],label={text:'',width:100,setScale(){return this;},setText(v){this.text=v;return this;}};
  const fill={setScale(x,y){changes.push(['scale',x,y]);return this;}};
  const panel={resourceBar:{key:'mana',label,fill,bg:{width:290},fraction:null},
    scene:{tweens:{killTweensOf(){changes.push(['kill']);},add(t){changes.push(['animate',t.scaleX,t.duration]);}}}};
  const update=current=>CombatPanel.prototype.updateResourceBar.call(panel,'mag',{mana:{current,max:200}});
  update(200);update(100);update(100);update(0);update(100);
  assert.deepEqual(changes,[['kill'],['scale',1,1],['kill'],['animate',.5,160],
    ['kill'],['animate',0,160],['kill'],['animate',.5,160]]);
  assert.equal(label.text,'Mana: 100/200 · 50%');
});

import { GroupFight, MAX_TEAM_SIZE, MAX_LINE_SIZE } from '../src/combat/CombatEngine.js';

const dummy=(name,{level=25,range='melee',hp=20000,speed=1,damage=100,...stats}={})=>{
  const c=actor(name,{attackSpeed:speed,physicalDamage:damage,physicalDamageMin:damage,physicalDamageMax:damage,...stats});
  c.level=level;c.attackRange=range;c.resources.hp={current:hp,max:hp};
  return c;
};
const groupNext=(f,id)=>{
  for(let i=0;i<200&&!f.result&&f.turn!==id;i++)assert.ok(f.autoAttack(f.turn));
  assert.equal(f.turn,id);
};
const lastHit=f=>f.log.filter(e=>e.type==='attack').at(-1);

test('Grupa: 1–6 uczestników, dwie linie po maksymalnie 3; 8 technicznie tylko jawnie',()=>{
  const front=Array.from({length:6},()=>dummy('Woj'));
  const rear=Array.from({length:6},()=>dummy('Mag',{range:'ranged'}));
  const f=new GroupFight(front,rear,()=>.5);
  assert.equal(MAX_TEAM_SIZE,6);
  assert.equal(MAX_LINE_SIZE,3);
  assert.equal(new Set(Object.keys(f.members)).size,12);
  for(const team of ['player','monster']){
    const slots=f.formation(team);
    assert.deepEqual([1,2].map(n=>slots.filter(s=>s.line===n).length),[3,3]);
    assert.equal(new Set(slots.map(s=>s.line+':'+s.slot)).size,slots.length);
    assert.ok(slots.every(s=>s.alive&&!s.advanced));
  }
  assert.throws(()=>new GroupFight([],rear),/1–6/);
  assert.throws(()=>new GroupFight(front,[...rear,dummy('7')]),/1–6/);
  assert.throws(()=>new GroupFight([front[0]],[front[0]]),/dwa razy/);
  const extended=new GroupFight(front,[...rear,dummy('7'),dummy('8')],()=>.5,{experimentalEight:true});
  assert.equal(extended.teams.monster.length,8);
  assert.equal(extended.lineCapacity,4);
});
test('Indywidualne podejście: zmiana celu darmowa, drugi wojownik nadal potrzebuje własnego kroku',()=>{
  const f=new GroupFight(
    [dummy('W1',{speed:3}),dummy('W2',{speed:2})],
    [dummy('Straż',{speed:.1}),dummy('Mag',{range:'ranged',speed:.1}),dummy('Łuk',{range:'ranged',speed:.1})],()=>.99);
  assert.equal(f.turn,'player');
  assert.equal(f.canReach('player','monster'),true);
  assert.equal(f.canReach('player','monster:2'),false);
  assert.ok(f.selectTarget('player','monster:2'));
  assert.ok(f.selectTarget('player:2','monster:3')); // gdy jest ruch W1
  assert.equal(f.turns,0);
  assert.equal(f.selectTarget('player','player:2'),false);
  assert.ok(f.attack('player'));
  assert.equal(f.approaches.player,1);
  assert.equal(f.attacks.player,0);
  assert.equal(f.log.at(-1).effect,'approach');
  assert.equal(f.log.at(-1).targetId,'monster:2');
  assert.deepEqual(f.formation('player').map(s=>s.advanced),[true,false]);
  assert.ok(f.canReach('player','monster:3'));
  assert.equal(f.canReach('player:2','monster:2'),false);
  assert.equal(f.turn,'player:2');
  assert.ok(f.attack('player:2'));
  assert.equal(f.approaches['player:2'],1);
  assert.equal(f.turn,'player');
  assert.ok(f.selectTarget('player','monster'));
  assert.ok(f.attack('player'));
  assert.equal(lastHit(f).targetId,'monster');
  groupNext(f,'player');
  assert.ok(f.attack('player',null,'monster:3'));
  assert.equal(f.approaches.player,1);
  assert.equal(lastHit(f).targetId,'monster:3');
});
test('Melee w drugiej linii własnej drużyny może od razu atakować dostępną przednią linię wroga',()=>{
  const own=Array.from({length:5},(_,i)=>dummy('W'+i,{speed:i===4?10:.1}));
  const f=new GroupFight(own,[dummy('Wrog',{speed:.1})],()=>.99);
  assert.equal(f.members['player:5'].line,2);
  assert.equal(f.turn,'player:5');
  assert.ok(f.canReach('player:5','monster'));
  assert.ok(f.attack('player:5'));
  assert.equal(f.approaches['player:5'],0);
  assert.equal(f.attacks['player:5'],1);
});
test('Automat preferuje dostępny cel, najniższy poziom, a przy remisie losuje',()=>{
  const f=new GroupFight([dummy('W',{speed:10})],[
    dummy('Ranged niski',{level:1,range:'ranged',speed:.1}),
    dummy('Wysoki',{level:35,speed:.1}),
    dummy('Równy A',{level:15,speed:.1}),
    dummy('Równy B',{level:15,speed:.1})
  ],()=>.99);
  assert.deepEqual(f.priorityTargets('player'),['monster:3','monster:4']);
  f.selectedTargets.player=null;f.random=()=>0;
  assert.equal(f.selectAutoTarget('player'),'monster:3');
  f.selectedTargets.player=null;f.random=()=>.999;
  assert.equal(f.selectAutoTarget('player'),'monster:4');
  assert.ok(f.selectTarget('player','monster')); // wybrany mag jest jeszcze niedostępny
  assert.ok(f.autoAttack('player'));
  assert.equal(lastHit(f).targetId,'monster:4');
  assert.equal(f.approaches.player,0);
});
test('Śmierć przedniej linii nie kończy grupy, nie zmienia pozycji i nie usuwa potrzeby kroku',()=>{
  const f=new GroupFight([dummy('W',{speed:10,damage:100})],[
    dummy('Straż',{hp:1,speed:.1}),dummy('Mag',{range:'ranged',speed:.1,hp:150})
  ],()=>.99);
  const oldSlot=f.formation('monster')[1];
  assert.ok(f.attack('player'));
  assert.equal(f.isAlive('monster'),false);
  assert.equal(f.result,null);
  assert.equal(f.formation('monster')[0].alive,false);
  assert.deepEqual(f.formation('monster')[1],oldSlot);
  assert.equal(f.selectTarget('player','monster'),false);
  assert.equal(f.attack('player',null,'monster'),false);
  assert.ok(f.autoAttack('player')); // teraz tylko tylny cel
  assert.equal(f.approaches.player,1);
  assert.equal(f.actor('monster:2').resources.hp.current,150);
  assert.ok(f.autoAttack('player'));
  assert.equal(f.actor('monster:2').resources.hp.current,50);
  assert.ok(f.autoAttack('player'));
  assert.equal(f.result,'win');
  assert.equal(f.turn,null);
  assert.equal(f.attacks.monster,0);
  assert.equal(f.log.filter(e=>e.effect==='death').length,2);
});
test('Śmierć pierwszego gracza nie kończy walki, jeśli jego sojusznik nadal żyje',()=>{
  const f=new GroupFight([dummy('Słaby',{hp:1,speed:.1,level:1}),dummy('Silny',{hp:1000,speed:.1,level:20})],
    [dummy('Wrog',{speed:10,damage:100})],()=>.99);
  assert.ok(f.attack('monster'));
  assert.equal(f.result,null);
  assert.deepEqual(f.living('player'),['player:2']);
  assert.ok(f.attack('monster'));
  assert.equal(lastHit(f).targetId,'player:2');
});
test('Śmierć od trucizny na początku własnego ruchu nie pozwala zadać ciosu ani zakończyć całej drużyny',()=>{
  const f=new GroupFight([dummy('A',{speed:3,hp:25}),dummy('B',{speed:1})],[dummy('Wróg',{speed:.1})],()=>.99);
  Object.assign(f.poison.player,{base:100,baseSourceLevel:25});
  const hp=f.actor('monster').resources.hp.current;
  assert.ok(f.attack('player'));
  assert.equal(f.result,null);
  assert.equal(f.isAlive('player'),false);
  assert.equal(f.attacks.player,0);
  assert.equal(f.actor('monster').resources.hp.current,hp);
  assert.equal(f.turn,'player:2');
});
test('Efekty grupowe: spowolnienie i trucizna dotyczą tylko danego celu i jego własnych ruchów',()=>{
  const c=learn(atLevel('mag'),'thunder');c.nickname='Mag';
  const f=new GroupFight([c,dummy('Sojusznik',{speed:.2,damage:0})],
    [dummy('Cel A',{speed:.3,range:'ranged',damage:0}),dummy('Cel B',{speed:.25,range:'ranged',damage:0})],()=>.99);
  assert.equal(f.turn,'player');
  assert.ok(f.attack('player','thunder','monster'));
  assert.equal(f.effects.monster.slow.remaining,2);
  assert.equal(f.effects['monster:2'].slow,undefined);
  Object.assign(f.poison.monster,{base:50,baseSourceLevel:25,bonus:30,bonusSourceLevel:25,remaining:2});
  // Mimo ruchów pozostałych postaci efekt celu nie wygasa.
  groupNext(f,'monster');
  assert.equal(f.effects.monster.slow.remaining,2);
  assert.equal(f.poison.monster.remaining,2);
  const hpB=f.actor('monster:2').resources.hp.current;
  assert.ok(f.attack('monster'));
  assert.equal(f.effects.monster.slow.remaining,1);
  assert.equal(f.poison.monster.remaining,1);
  assert.equal(f.actor('monster:2').resources.hp.current,hpB);
  assert.equal(f.poison['monster:2'].base,0);
  groupNext(f,'monster');
  assert.ok(f.attack('monster'));
  assert.equal(f.effects.monster.slow,undefined);
  assert.equal(f.poison.monster.bonus,0);
  assert.equal(f.poison.monster.base,50);
});
test('Podwójne cięcie nie przeskakuje na inny cel, jeśli pierwszy padnie od pierwszego trafienia',()=>{
  const c=learn(atLevel('skrytobojca'),'double_cut');
  const f=new GroupFight([c],[dummy('Słaby',{hp:1,speed:.1}),dummy('Drugi',{speed:.1})],()=>.99);
  const hp=f.actor('monster:2').resources.hp.current;
  const energy=c.resources.energy.current,cost=f.getSkill('player','double_cut').cost;
  assert.ok(f.attack('player','double_cut','monster'));
  assert.equal(f.result,null);
  assert.equal(f.log.filter(e=>e.type==='attack').length,1);
  assert.equal(f.actor('monster:2').resources.hp.current,hp);
  assert.equal(c.resources.energy.current,energy-cost);
});
test('Walka grupowa: istniejące umiejętności zachowują koszt, blokadę zasięgu i migawkę zestawu',()=>{
  const c=learn(atLevel('wojownik'),'power_strike');
  const f=new GroupFight([c],[dummy('Wróg',{speed:.1,range:'ranged'}),dummy('Drugi',{speed:.1,range:'ranged'})],()=>.99);
  const energy=c.resources.energy.current;
  const log=f.log.length;
  assert.equal(f.attack('player','power_strike','monster'),false);
  assert.equal(f.turns,0);
  assert.equal(c.resources.energy.current,energy);
  assert.equal(f.log.length,log);
  assert.ok(f.attack('player',null,'monster'));
  assert.equal(f.approaches.player,1);
  selectBuild(c,1);
  assert.ok(f.getSkill('player','power_strike'));
  assert.ok(f.attack('player','power_strike','monster:2'));
  assert.equal(c.resources.energy.current,energy-f.getSkill('player','power_strike').cost);
});
test('Kolejka SA w grupie: szybka postać ma więcej ruchów, remis nie losuje przy każdym odczycie',()=>{
  let calls=0;
  const f=new GroupFight([dummy('Szybki',{speed:2.5,damage:0}),dummy('Wolny',{speed:1,damage:0})],
    [dummy('Średni',{speed:2,damage:0})],()=>{calls++;return .99;});
  const initialCalls=calls;
  for(let i=0;i<20;i++)void f.turn;
  assert.equal(calls,initialCalls);
  let previous=0;
  for(let i=0;i<55;i++){
    assert.ok(f.attack(f.turn));
    assert.ok(f.clock+1e-9>=previous);
    previous=f.clock;
  }
  assert.equal(f.attacks.player,25);
  assert.equal(f.attacks['player:2'],10);
  assert.equal(f.attacks.monster,20);
});
test('Próba 1vs2, 1vs4, 1vs6, 4vs4, 6vs6: zakończenie, żywi uczestnicy i brak dodatkowych kroków',()=>{
  let state=42;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  for(const [a,b] of [[1,2],[1,4],[1,6],[4,4],[6,6]]){
    for(let i=0;i<100;i++){
      const team=(count)=>Array.from({length:count},(_,j)=>{
        const ids=['wojownik','mag','lucznik','paladyn','skrytobojca'];
        const c=atLevel(ids[(j+i)%ids.length]);
        const skill={wojownik:'power_strike',mag:'fireball',lucznik:'precise_shot',paladyn:'holy_strike',skrytobojca:'double_cut'}[c.profession];
        learn(c,skill);
        return c;
      });
      const f=new GroupFight(team(a),team(b),random,{log:false});
      while(!f.result&&f.turns<1000){
        assert.ok(f.isAlive(f.turn));
        assert.ok(f.autoAttack(f.turn));
      }
      assert.ok(f.result,a+'vs'+b+' nie zakończyło się');
      assert.equal(f.turn,null);
      assert.equal(f.living(f.result==='win'?'monster':'player').length,0);
      assert.ok(f.living(f.result==='win'?'player':'monster').length>0);
      assert.ok(Object.values(f.approaches).every(x=>x<=1));
      assert.equal(f.log.length,0);
    }
  }
});

test('Trucizna w grupie: różne źródła nie sumują i słabszy bonus nie przedłuża silniejszego',()=>{
  const strong=learn(atLevel('lucznik',50),'poison_arrow',7);
  const weak=learn(atLevel('lucznik',25),'poison_arrow');
  strong.equipmentBonuses.poisonDamage=100;
  weak.equipmentBonuses.poisonDamage=30;
  const f=new GroupFight([strong,weak],[dummy('Cel',{speed:.1,range:'ranged'})],()=>.99);
  const strongInfo=f.getSkill('player','poison_arrow');
  f.onHit('player','monster',strongInfo);
  assert.equal(f.poison.monster.base,100);
  assert.equal(f.poison.monster.bonus,strongInfo.poisonBonus);
  assert.equal(f.poison.monster.baseSourceLevel,50);
  f.poisonTick('monster');
  const remaining=f.poison.monster.remaining;
  f.onHit('player:2','monster',f.getSkill('player:2','poison_arrow'));
  assert.equal(f.poison.monster.base,100);
  assert.equal(f.poison.monster.bonus,strongInfo.poisonBonus);
  assert.equal(f.poison.monster.remaining,remaining);
  assert.equal(f.poison.monster.bonusSourceLevel,50);
});
test('Po śmierci celu automat raz losuje zastępstwo, podgląd zgadza się z następnym atakiem',()=>{
  const f=new GroupFight([dummy('W',{speed:10})],[
    dummy('Pierwszy',{level:1,hp:1,speed:.1}),dummy('A',{level:2,speed:.1}),dummy('B',{level:2,speed:.1})
  ],()=>.99);
  assert.equal(f.getTarget('player'),'monster');
  assert.ok(f.attack('player'));
  assert.equal(f.getTarget('player'),'monster:3');
  assert.equal(f.getTarget('player'),'monster:3');
  assert.equal(f.getTarget('monster'),null);
  assert.ok(f.attack('player'));
  assert.equal(lastHit(f).targetId,'monster:3');
});

import { arenaLayout, arenaHPMode } from '../src/ui/ArenaLayout.js';
import { healthBarState } from '../src/ui/CombatPanel.js';
import { createTestEnemies, testGroupSize } from '../src/combat/TestGroup.js';

test('Tryb testowy grupowy wymaga trybu testLvl i testMob; 2–6 osobnych jednostek bez nagród',()=>{
  const params=new URLSearchParams('testMob=1&testGroup=4');
  assert.equal(testGroupSize(params,null),0);
  assert.equal(testGroupSize(params,25),4);
  assert.equal(testGroupSize(new URLSearchParams('testGroup=4'),25),0);
  assert.equal(testGroupSize(new URLSearchParams('testMob=1&testGroup=7'),25),0);
  assert.equal(testGroupSize(new URLSearchParams('testMob=1&testGroup=2.5'),25),0);
  const enemies=createTestEnemies(25,4);
  assert.equal(enemies.length,4);
  assert.equal(enemies.filter(a=>a.attackRange==='melee').length,2);
  assert.equal(enemies.filter(a=>a.attackRange==='ranged').length,2);
  assert.ok(enemies.every(a=>a.experience===0&&a.loot.length===0));
  enemies[0].resources.hp.current=0;
  assert.ok(enemies[1].resources.hp.current>0);
});
test('Arena 1vs4 wyświetla dokładnie pozycje z silnika i osobne miejsca po podejściu',()=>{
  const f=new GroupFight([atLevel('wojownik')],createTestEnemies(25,4),()=>.99);
  const area={x:298,y:38,width:610,height:302};
  const slots=arenaLayout(f,area);
  assert.equal(slots.length,5);
  const own=slots.find(v=>v.id==='player');
  const enemies=slots.filter(v=>v.team==='monster');
  const front=enemies.filter(v=>v.line===1),back=enemies.filter(v=>v.line===2);
  assert.equal(front.length,2);
  assert.equal(back.length,2);
  assert.ok(front.every(v=>v.x<back[0].x));
  assert.ok(own.destX>own.x&&own.destX<area.x+area.width/2);
  assert.ok(front[0].x>area.x+area.width/2);
  assert.equal(front[0].x,front[1].x);
  assert.notEqual(front[0].y,front[1].y);
  assert.notEqual(front[0].destY,front[1].destY);
  f.actor('monster').resources.hp.current=0;
  assert.deepEqual(arenaLayout(f,area).map(v=>[v.id,v.x,v.y]),slots.map(v=>[v.id,v.x,v.y]));
});
test('Arena 8vs8: skrajne składy mieszczą 16 jednostek i nie nakładają środków pól po podejściu',()=>{
  for(const area of [{x:298,y:38,width:610,height:302},{x:6,y:35,width:510,height:232}]){
    for(const mode of ['melee','ranged']){
      const a=Array.from({length:8},(_,i)=>dummy('A'+i,{range:mode}));
      const b=Array.from({length:8},(_,i)=>dummy('B'+i,{range:mode}));
      const f=new GroupFight(a,b,()=>.99,{experimentalEight:true});
      const slots=arenaLayout(f,area,{compact:area.width<600});
      assert.equal(slots.length,16);
      for(const s of slots){
        for(const x of [s.x,s.destX])assert.ok(x-s.hitW/2>=area.x&&x+s.hitW/2<=area.x+area.width);
        assert.ok(s.hitTop>=area.y);
        assert.ok(s.hitBottom<=area.y+area.height);
      }
      const coordinates=slots.map(s=>s.destX+','+s.destY);
      assert.equal(new Set(coordinates).size,16);
      assert.equal(new Set(slots.map(s=>s.x+','+s.y)).size,16);
    }
  }
});
test('Pojedynek: animacja kroku zachowuje przestrzeń pomiędzy paskami HP',()=>{
  const f=new TurnFight(atLevel('wojownik'),atLevel('mag'),()=>.99);
  for(const compact of [false,true]){
    const a=arenaLayout(f,{x:10,y:30,width:compact?460:610,height:compact?170:302},{compact});
    assert.ok(a[0].destX>a[0].x);
    assert.ok(a[0].destX+a[0].hpW/2<a[1].x-a[1].hpW/2);
  }
});
test('Podejście przesuwa wszystkie elementy zawodnika razem i nie uruchamia drugiej animacji',()=>{
  const coordinates=[];
  const fighter={advanced:false,slot:{destX:220,destY:150},motion:{x:120,y:100},
    parts:[{obj:{setPosition:(x,y)=>coordinates.push([x,y])},dx:0,dy:8},
      {obj:{setPosition:(x,y)=>coordinates.push([x,y])},dx:-20,dy:30}]};
  const calls=[];
  const panel={positionFighter:CombatPanel.prototype.positionFighter,scene:{tweens:{
    killTweensOf(){calls.push('kill');},add(spec){calls.push('add');spec.targets.x=spec.x;spec.targets.y=spec.y;spec.onUpdate();}
  }}};
  CombatPanel.prototype.advanceFighter.call(panel,fighter);
  CombatPanel.prototype.advanceFighter.call(panel,fighter);
  assert.deepEqual(coordinates,[[220,158],[200,180]]);
  assert.deepEqual(calls,['kill','add']);
});
test('Kliknięcie żywego przeciwnika zmienia cel w silniku i odświeża przycisk; poległy nie jest wybieralny',()=>{
  const f=new GroupFight([dummy('W')],createTestEnemies(25,4),()=>.99);
  const calls=[];
  const panel={scene:{combat:f,combatReward:0},renderFight:(fight,reward)=>calls.push([fight.getTarget('player'),reward])};
  CombatPanel.prototype.selectEnemy.call(panel,{id:'monster:3'});
  assert.equal(f.getTarget('player'),'monster:3');
  assert.deepEqual(calls,[['monster:3',0]]);
  f.actor('monster:4').resources.hp.current=0;
  CombatPanel.prototype.selectEnemy.call(panel,{id:'monster:4'});
  assert.equal(f.getTarget('player'),'monster:3');
  assert.equal(calls.length,1);
});

import { createTestAllies, testAlliesSize } from '../src/combat/TestGroup.js';
import { turnWindow, selectionWindow, addSelection, secondsLeft } from '../src/combat/TurnClock.js';

test('6vs6 samych wojowników: każde miejsce bazowe i wysunięte ma osobny obszar',()=>{
  const a=Array.from({length:6},(_,i)=>dummy('A'+i));
  const b=Array.from({length:6},(_,i)=>dummy('B'+i));
  const f=new GroupFight(a,b,()=>.99);
  for(const area of [{x:242,y:38,width:666,height:342},{x:6,y:35,width:510,height:232}]){
    const slots=arenaLayout(f,area,{compact:area.width<600});
    assert.equal(slots.length,12);
    const rects=slots.flatMap(s=>[
      {id:s.id,x:s.x,y:s.y,d:s}, {id:s.id,x:s.destX,y:s.destY,d:s}
    ]);
    const bounds=r=>({left:r.x-r.d.hitW/2,right:r.x+r.d.hitW/2,
      top:r.y+r.d.hitTop-r.d.y,bottom:r.y+r.d.hitBottom-r.d.y});
    for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
      if(rects[i].id===rects[j].id)continue;
      const x=bounds(rects[i]),y=bounds(rects[j]);
      assert.ok(x.right<=y.left||y.right<=x.left||x.bottom<=y.top||y.bottom<=x.top,
        'Nakładanie '+rects[i].id+' / '+rects[j].id);
    }
    for(const id of f.tieOrder)f.approaches[id]=1;
    assert.equal(f.formation('player').filter(v=>v.advanced).length,6);
    assert.equal(f.formation('monster').filter(v=>v.advanced).length,6);
    assert.equal(new Set(arenaLayout(f,area).map(v=>v.destX+','+v.destY)).size,12);
  }
  assert.equal(testAlliesSize(new URLSearchParams('testAllies=6'),6),6);
  assert.equal(createTestAllies(25,6,{meleeOnly:true}).length,5);
});

test('Paski HP: pełny dla 1–2, kompaktowy dla 3–4, pionowy dla 5–6; wybór według większej drużyny',()=>{
  assert.deepEqual([1,2,3,4,5,6,8].map(arenaHPMode),
    ['full','full','compact','compact','vertical','vertical','vertical']);
  const area={x:242,y:38,width:666,height:342};
  for(let n=1;n<=6;n++){
    const f=new GroupFight([dummy('A')],Array.from({length:n},(_,i)=>dummy('B'+i)),()=>.99);
    const before=arenaLayout(f,area);
    assert.ok(before.every(s=>s.hpMode===arenaHPMode(n)));
    for(const id of f.teams.monster.slice(1))f.actor(id).resources.hp.current=0;
    const after=arenaLayout(f,area);
    assert.deepEqual(after,before.map(s=>({...s,alive:s.id==='player'||s.id==='monster'})));
  }
});
test('Każda kombinacja 1–6 wręcz/dystans: osobne połowy i brak kolizji miejsc, także po podejściu',()=>{
  const units=(team,n,melee)=>Array.from({length:n},(_,i)=>dummy(team+i,{range:i<melee?'melee':'ranged'}));
  const areas=[
    {x:298,y:38,width:610,height:302},
    {x:242,y:38,width:666,height:342},
    {x:6,y:35,width:510,height:232},
    {x:6,y:35,width:430,height:232}
  ];
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)
    for(let ma=0;ma<=a;ma++)for(let mb=0;mb<=b;mb++){
      const f=new GroupFight(units('A',a,ma),units('B',b,mb),()=>.99,{log:false});
      for(const area of areas){
        const slots=arenaLayout(f,area,{compact:area.width<600});
        const mid=area.x+area.width/2;
        const boxes=[];
        for(const s of slots){
          assert.ok(s.hpW>4&&s.hpH>4&&s.visualW>0&&s.visualH>0);
          // Pełna strefa kliku obejmuje także przesunięty sprite,
          // pionowy pasek, podpis HP i całe imię.
          assert.ok(s.spriteX-s.visualW/2>=s.x-s.hitW/2);
          assert.ok(s.spriteX+s.visualW/2<=s.x+s.hitW/2);
          assert.ok(s.hpX-s.hpW/2>=s.x-s.hitW/2);
          assert.ok(s.hpX+s.hpW/2<=s.x+s.hitW/2);
          assert.ok(s.hpLabelX-s.hpLabelW/2>=s.x-s.hitW/2);
          assert.ok(s.hpLabelX+s.hpLabelW/2<=s.x+s.hitW/2);
          if(f.mode(s.id).range==='melee')assert.ok(s.team==='player'?s.destX>s.x:s.destX<s.x);
          for(const [x,y] of [[s.x,s.y],[s.destX,s.destY]]){
            const r={id:s.id,left:x-s.hitW/2,right:x+s.hitW/2,
              top:y+s.hitTop-s.y,bottom:y+s.hitBottom-s.y};
            assert.ok(r.left>=area.x-1e-8&&r.right<=area.x+area.width+1e-8);
            assert.ok(r.top>=area.y-1e-8&&r.bottom<=area.y+area.height+1e-8);
            assert.ok(s.team==='player'?r.right<=mid:r.left>=mid);
            boxes.push(r);
          }
        }
        // W pojedynku rezerwacja dla kroku też nie przecina drugiej połowy.
        for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
          const x=boxes[i],y=boxes[j];
          if(x.id!==y.id)assert.ok(x.right<=y.left||y.right<=x.left||x.bottom<=y.top||y.bottom<=x.top,
            'Nakładanie '+a+'vs'+b+' '+ma+'/'+mb+' '+x.id+' / '+y.id);
        }
      }
    }
});
test('Pionowy HP maleje od góry, poziomy od prawej; pełne liczby w podglądzie',()=>{
  for(const mode of ['full','compact','vertical']){
    for(const cur of [0,65,100]){
      const scales=[];
      const label={text:'',width:10,setScale(){return this;},setText(v){this.text=v;return this;}};
      const bar={mode,vertical:mode==='vertical',labelWidth:50,label,fill:{setScale:(x,y)=>scales.push([x,y])}};
      CombatPanel.prototype.updateHP(bar,{current:cur,max:100});
      assert.deepEqual(scales,[mode==='vertical'?[1,cur/100]:[cur/100,1]]);
      assert.equal(label.text,mode==='full'?cur+'% · '+cur+'/100':cur+'%');
      assert.equal(healthBarState({current:cur,max:100},mode).detail,cur+'/100 HP · '+cur+'%');
    }
  }
});
test('Paski pionowe mają zakotwiczenie w dolnej krawędzi i osobny napis procentowy',()=>{
  const objects=[];
  const shape=(x,y,w,h)=>({x,y,width:w,height:h,setOrigin(a,b){this.ox=a;this.oy=b;return this;},
    setStroke(){return this;}});
  const panel={compact:false,rect(x,y,w,h){const obj=shape(x,y,w,h);objects.push(obj);return obj;},
    text(x,y){return shape(x,y,0,0);}};
  const slot={hpX:50,hpY:60,hpW:10,hpH:40,hpMode:'vertical',hpLabelX:50,hpLabelY:85,hpLabelW:26,grouped:true};
  const hp=CombatPanel.prototype.hp.call(panel,slot);
  assert.equal(hp.fill.y,78);
  assert.equal(hp.fill.oy,1);
  assert.equal(hp.fill.height,36);
  assert.equal(hp.label.y,85);
});
test('Podgląd uczestnika: żywe HP, pełna nazwa i pozycja w granicach areny',()=>{
  const f=new GroupFight([dummy('Sojusznik')],[dummy('Wróg')],()=>.99);
  const area={x:10,y:30,width:610,height:302};
  const slot=arenaLayout(f,area)[0];
  const fighter={id:'player',slot,fullName:'Pełna nazwa · 25 lvl',motion:{x:slot.x,y:slot.y}};
  const tooltip={text:'',width:120,height:40,setText(value){this.text=value;return this;},
    setPosition(x,y){this.x=x;this.y=y;return this;},setVisible(value){this.visible=value;return this;}};
  const panel={arena:area,hoveredFighter:fighter,fighterTooltip:tooltip,scene:{combat:f}};
  CombatPanel.prototype.refreshFighterTooltip.call(panel);
  assert.equal(tooltip.visible,true);
  assert.match(tooltip.text,/Pełna nazwa/);
  assert.match(tooltip.text,/20000\/20000 HP/);
  f.actor('player').resources.hp.current=500;
  CombatPanel.prototype.refreshFighterTooltip.call(panel);
  assert.match(tooltip.text,/500\/20000 HP/);
  assert.ok(tooltip.x-tooltip.width/2>=area.x&&tooltip.y>=area.y);
  assert.ok(tooltip.x+tooltip.width/2<=area.x+area.width&&tooltip.y+tooltip.height<=area.y+area.height);
  panel.hoveredFighter=null;
  CombatPanel.prototype.refreshFighterTooltip.call(panel);
  assert.equal(tooltip.visible,false);
});

test('Klik działa na całym polu uczestnika, a podgląd HP nie pozwala wybrać nielegalnego celu',()=>{
  const f=new GroupFight([dummy('A')],Array.from({length:5},(_,i)=>dummy('B'+i)),()=>.99);
  const area={x:242,y:38,width:666,height:342};
  const calls=[];
  const shape=(x,y,w=30,h=48,label='')=>({
    x,y,width:w,height:h,displayWidth:w,text:label,events:{},
    setPosition(a,b){this.x=a;this.y=b;return this;},
    setOrigin(){return this;},setStrokeStyle(){return this;},setStroke(){return this;},
    setVisible(){return this;},setAlpha(){return this;},setTint(){return this;},
    setFlipX(){return this;},setScale(v){this.displayWidth=this.width*v;return this;},
    setText(v){this.text=v;this.width=v.length*5;return this;},
    setInteractive(){this.input={enabled:true};return this;},
    on(event,fn){this.events[event]=fn;return this;}
  });
  const scene={combat:f,textures:{exists:()=>true},
    add:{ellipse:shape,image:(x,y)=>shape(x,y,32,48),rectangle:shape},
    wybierzCelUmiejetnosci:id=>calls.push(['skill',id])};
  const panel={scene,add:o=>o,rect:shape,text:(x,y,v)=>shape(x,y,v.length*5,12,v),
    hp:CombatPanel.prototype.hp,fitSprite:CombatPanel.prototype.fitSprite,
    positionFighter:CombatPanel.prototype.positionFighter,setFighterAlive:CombatPanel.prototype.setFighterAlive,
    selectEnemy:unit=>calls.push(['attack',unit.id]),refreshFighterTooltip:()=>calls.push(['hover'])};
  const slots=arenaLayout(f,area);
  const own=CombatPanel.prototype.createFighter.call(panel,slots[0],f.actor('player'));
  const enemy=CombatPanel.prototype.createFighter.call(panel,slots[1],f.actor('monster'));
  const click=unit=>unit.hit.events.pointerdown({leftButtonDown:()=>true},0,0,{stopPropagation(){}});
  assert.equal(own.hit.width,slots[0].hitW);
  assert.equal(enemy.hit.height,slots[1].hitBottom-slots[1].hitTop);
  assert.ok(Math.abs(own.image.x-own.image.displayWidth/2-(own.hp.bg.x+own.hp.bg.width/2)-3)<1e-8);
  assert.ok(Math.abs(enemy.hp.bg.x-enemy.hp.bg.width/2-(enemy.image.x+enemy.image.displayWidth/2)-3)<1e-8);
  own.hit.events.pointerover();
  assert.equal(panel.hoveredFighter,own);
  click(own); // sojusznik ma podgląd, ale nie jest celem ataku
  click(enemy);
  scene.combatSelection={plan:{candidates:['player']}};
  own.selectable=true;enemy.selectable=false;
  click(own);click(enemy);
  CombatPanel.prototype.setFighterAlive.call(panel,own,false);
  assert.equal(own.hit.input.enabled,true);
  click(own); // poległy nadal ma podgląd, lecz nie można go wybrać
  own.hit.events.pointerout();
  assert.equal(panel.hoveredFighter,null);
  assert.deepEqual(calls,[['hover'],['attack','monster'],['skill','player'],['hover']]);
});

test('Deszcz ognia: wybór 2–4 celów wg rangi, koszt raz, osobne trafienia, 60% bazy i bonusu',()=>{
  const c=learn(atLevel('mag',40),'fire_rain',10);
  const f=new GroupFight([c],Array.from({length:6},(_,i)=>dummy('M'+i,{range:'ranged',speed:.1})),()=>.99);
  Object.assign(f.playerStats??f.stats('player'),{magicDamageMin:100,magicDamageMax:100,magicCriticalChance:0});
  const skill=f.getSkill('player','fire_rain');
  assert.equal(skill.maxTargets,4);
  for(const [rank,n] of [[1,2],[3,2],[4,3],[9,3],[10,4]])assert.equal(skillInfo(c,'fire_rain',rank).maxTargets,n);
  const plan=f.targetPlan('player','fire_rain');
  assert.equal(plan.required,4);
  assert.equal(plan.select,true);
  const mana=c.resources.mana.current;
  assert.equal(f.attack('player','fire_rain',['monster','monster']),false);
  assert.equal(c.resources.mana.current,mana);
  assert.equal(f.turns,0);
  const targets=['monster','monster:2','monster:4','monster:6'];
  const hp=f.actor('monster:3').resources.hp.current;
  assert.ok(f.attack('player','fire_rain',targets));
  assert.equal(c.resources.mana.current,mana-skill.cost);
  assert.equal(f.turns,1);
  assert.equal(f.skillUses.player,1);
  const hits=f.log.filter(e=>e.type==='attack');
  assert.deepEqual(hits.map(e=>e.targetId),targets);
  assert.equal(hits.filter(e=>e.skillCost).length,1);
  assert.ok(hits.every(e=>e.baseDamage===60&&e.skillBonus===Math.round(skill.bonus*.6)));
  assert.equal(f.actor('monster:3').resources.hp.current,hp);
});
test('Deszcz ognia i Salwa: gdy liczba celów nie przekracza limitu, natychmiastowy plan bez wyboru',()=>{
  for(const [prof,skill] of [['mag','fire_rain'],['lucznik','volley']]){
    const c=learn(atLevel(prof,40),skill,10);
    const f=new GroupFight([c],Array.from({length:3},(_,i)=>dummy('M'+i,{range:'ranged',speed:.1})),()=>.99);
    const plan=f.targetPlan('player',skill);
    assert.equal(plan.required,3);
    assert.equal(plan.select,false);
    assert.ok(f.attack('player',skill,f.fillTargets(plan)));
    assert.equal(f.log.filter(e=>e.type==='attack').length,3);
  }
});
test('AoE losuje unik niezależnie dla każdego i dobiera brakujące cele bez powtórek',()=>{
  const c=learn(atLevel('lucznik',40),'volley',4);
  const enemies=Array.from({length:4},(_,i)=>dummy('M'+i,{range:'ranged',speed:.1,dodge:i===0?50:0}));
  const f=new GroupFight([c],enemies,()=>0);
  const plan=f.targetPlan('player','volley');
  const selected=f.fillTargets(plan,['monster:4','monster']);
  assert.deepEqual(selected,['monster:4','monster','monster:2']);
  assert.ok(f.attack('player','volley',selected));
  const hits=f.log.filter(e=>e.type==='attack');
  assert.equal(hits[1].dodge,true);
  assert.ok(!hits[0].dodge&&!hits[2].dodge);
});
test('Prowokacja kosztuje ruch i zasób, wymusza cel, odświeża 2 ruchy i znika po śmierci źródła',()=>{
  const c=learn(atLevel('wojownik',40),'taunt',10);
  c.resources.energy.max=c.resources.energy.current=1000;
  const f=new GroupFight([c,dummy('Sojusznik',{speed:.1})],
    [dummy('A',{speed:.2,range:'ranged',damage:0}),dummy('B',{speed:.2,range:'ranged',damage:0})],()=>.99);
  const s=f.getSkill('player','taunt'),energy=c.resources.energy.current;
  assert.equal(s.maxTargets,4);
  assert.ok(f.attack('player','taunt',['monster','monster:2']));
  assert.equal(c.resources.energy.current,energy-s.cost);
  assert.equal(f.attacks.player,0);
  assert.equal(f.provoker('monster'),'player');
  assert.equal(f.selectTarget('monster','player:2'),false);
  assert.equal(f.effects.monster.taunt.remaining,2);
  groupNext(f,'player');
  assert.ok(f.attack('player','taunt',['monster','monster:2']));
  assert.equal(f.effects.monster.taunt.remaining,2);
  groupNext(f,'monster');
  assert.equal(f.attack('monster',null,'player:2'),false);
  assert.ok(f.attack('monster'));
  assert.equal(f.effects.monster.taunt.remaining,1);
  f.actor('player').resources.hp.current=0;
  f.recordDeath('player');
  assert.equal(f.provoker('monster'),null);
  assert.equal(f.provoker('monster:2'),null);
});
test('Prowokacja innego gracza nadpisuje poprzednią; AoE musi uwzględnić prowokującego',()=>{
  const mage=learn(atLevel('mag',40),'fire_rain',1);
  const a=learn(atLevel('wojownik',40),'taunt');
  const b=learn(atLevel('wojownik',40),'taunt');
  const f=new GroupFight([mage],[a,b,dummy('C')],()=>.99);
  f.effect('player','taunt','monster',2);
  f.effect('player','taunt','monster:2',2);
  const forced=f.targetPlan('player','fire_rain');
  assert.deepEqual(forced.forced,['monster:2']);
  assert.equal(f.attack('player','fire_rain',['monster','monster:3']),false);
  assert.ok(f.attack('player','fire_rain',['monster:2','monster:3']));
  assert.deepEqual(f.log.filter(e=>e.type==='attack').map(e=>e.targetId),['monster:2','monster:3']);
});
test('Paladyn leczy rannego sojusznika i rzuca tarczę na niego, także w drugiej linii',()=>{
  const c=learn(learn(atLevel('paladyn',40),'heal'),'protective_shield');
  c.resources.mana.current=c.resources.mana.max=1000;
  const a=dummy('Ranny',{range:'ranged',hp:1000,speed:.1});a.resources.hp.current=100;
  const f=new GroupFight([c,a],[dummy('Wróg',{speed:.1,damage:100})],()=>.99);
  const heal=f.getSkill('player','heal');
  assert.equal(f.targetPlan('player','heal').select,false);
  assert.deepEqual(f.targetPlan('player','heal').candidates,['player:2']);
  assert.equal(f.attack('player','heal','monster'),false);
  assert.ok(f.attack('player','heal',['player:2']));
  assert.equal(a.resources.hp.current,100+heal.heal);
  groupNext(f,'player');
  const shield=f.getSkill('player','protective_shield');
  assert.ok(f.attack('player','protective_shield','player:2'));
  assert.equal(f.effects['player:2'].shield.value,shield.absorb);
  assert.equal(f.effects.player.shield,undefined);
  groupNext(f,'player:2');
  assert.ok(f.attack('player:2'));
  assert.equal(f.effects['player:2'].shield.remaining,1);
});
test('Wybór celów trwa najwyżej 5 s i nigdy nie wydłuża ruchu poza 8 s',()=>{
  const turn=turnWindow(1000);
  assert.equal(turn.deadline,9000);
  const plan={candidates:['a','b','c'],forced:['a'],required:2,select:true};
  const early=selectionWindow(1500,turn,plan,'taunt'),late=selectionWindow(7500,turn,plan,'taunt');
  assert.equal(early.deadline,6500);
  assert.equal(late.deadline,9000);
  assert.equal(secondsLeft(late.deadline,8001),1);
  assert.deepEqual(late.selected,['a']);
  assert.equal(addSelection(late,'a'),false);
  assert.equal(addSelection(late,'x'),false);
  assert.ok(addSelection(late,'b'));
  assert.deepEqual(late.selected,['a','b']);
  assert.ok(addSelection(late,'b'));
  assert.deepEqual(late.selected,['a']);
});
test('Prowokacja wygasa po 2 ruchach sprowokowanego, nie po ruchach innych jednostek',()=>{
  const c=learn(atLevel('wojownik',40),'taunt');
  const f=new GroupFight([c,dummy('B',{speed:3,damage:0})],
    [dummy('A',{speed:.8,damage:0}),dummy('C',{speed:.7,damage:0})],()=>.99);
  groupNext(f,'player');
  assert.ok(f.attack('player','taunt','monster'));
  assert.equal(f.effects.monster.taunt.remaining,2);
  groupNext(f,'monster');
  assert.equal(f.effects.monster.taunt.remaining,2);
  assert.ok(f.attack('monster'));
  assert.equal(f.effects.monster.taunt.remaining,1);
  groupNext(f,'monster');
  assert.ok(f.attack('monster'));
  assert.equal(f.provoker('monster'),null);
});
test('Prowokowany wojownik wykonuje krok tylko raz; później atakuje prowokującego z tyłu',()=>{
  const f=new GroupFight([dummy('W',{speed:10})],[
    dummy('Straż',{speed:.1}),dummy('Mag',{range:'ranged',speed:.1})
  ],()=>.99);
  f.effect('player','taunt','monster:2',2);
  assert.equal(f.getTarget('player'),'monster:2');
  assert.ok(f.attack('player'));
  assert.equal(f.approaches.player,1);
  assert.equal(f.provoker('player'),'monster:2');
  assert.ok(f.attack('player'));
  assert.equal(lastHit(f).targetId,'monster:2');
  assert.equal(f.provoker('player'),null);
  assert.equal(f.approaches.player,1);
});

import { runAutoBatch } from '../src/combat/AutoFight.js';
import { combatBackgroundCrop, COMBAT_BACKGROUND_ASSETS, DEFAULT_COMBAT_BACKGROUNDS } from '../src/ui/CombatBackgrounds.js';
import { readFileSync } from 'node:fs';

test('Szybki automat: identyczne akcje, log, HP, zasoby i wynik jak w AI wykonywanym po jednym ruchu',()=>{
  const seeded=()=>{let seed=123456;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);};
  for(const size of [1,4,6]){
    const make=()=>{
      const mage=learn(learn(atLevel('mag',40),'fire_rain',4),'thunder',3);
      const allies=[mage,...createTestAllies(40,size)];
      const enemies=size===1?[dummy('Wilk',{hp:1000,damage:120})]:createTestEnemies(40,size);
      const f=new GroupFight(allies,enemies,seeded());
      f.auto=true;
      return f;
    };
    const manual=make(),fast=make();
    while(!manual.result&&manual.turns<10000)assert.ok(manual.autoAttack(manual.turn));
    while(!fast.result&&fast.turns<10000){
      const batch=runAutoBatch(fast,{maxActions:13,budgetMs:Infinity,clock:()=>0});
      assert.ok(batch.actions>0&&batch.actions<=13&&!batch.blocked);
    }
    assert.ok(fast.result);
    assert.equal(fast.result,manual.result);
    assert.equal(fast.turns,manual.turns);
    assert.deepEqual(fast.log,manual.log);
    assert.deepEqual(fast.approaches,manual.approaches);
    for(const id of fast.tieOrder){
      assert.deepEqual(fast.actor(id).resources,manual.actor(id).resources);
      assert.equal(fast.skillUses[id],manual.skillUses[id]);
    }
    assert.equal(runAutoBatch(fast).actions,0);
  }
});
test('Automat: respektuje budżet czasu/liczbę akcji, pauzę i brak legalnego ruchu',()=>{
  const f=new GroupFight([dummy('A')],[dummy('B')],()=>.99);
  f.auto=true;
  let time=0;
  let batch=runAutoBatch(f,{maxActions:1000,budgetMs:8,clock:()=>time+=3});
  assert.equal(batch.actions,3);
  assert.equal(f.turns,3);
  batch=runAutoBatch(f,{maxActions:5,budgetMs:1000,clock:()=>0});
  assert.equal(batch.actions,5);
  f.auto=false;
  assert.equal(runAutoBatch(f).actions,0);
  assert.equal(f.turns,8);
  f.auto=true;
  f.autoAttack=()=>false;
  assert.equal(runAutoBatch(f).blocked,true);
  assert.equal(f.turns,8);
});
test('Tło leśnej polany znajduje się w public; kadrowanie zachowuje proporcje bez czarnych pasów',()=>{
  assert.equal(DEFAULT_COMBAT_BACKGROUNDS.mapa001,'combatForest');
  const bytes=readFileSync(new URL('../public'+COMBAT_BACKGROUND_ASSETS.combatForest,import.meta.url));
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
  assert.equal(width,1774);assert.equal(height,887);
  for(const [w,h] of [[610,302],[666,342],[510,232],[540,640]]){
    const c=combatBackgroundCrop(width,height,w,h);
    assert.ok(c.x>=0&&c.y>=0&&c.x+c.width<=width+1e-8&&c.y+c.height<=height+1e-8);
    assert.ok(Math.abs(c.width*c.scale-w)<1e-8);
    assert.ok(Math.abs(c.height*c.scale-h)<1e-8);
  }
});
test('Przy automacie podejście trafia natychmiast na pozycję końcową i zatrzymuje poprzednią animację',()=>{
  const fighter={advanced:true,slot:{destX:220,destY:150},motion:{x:120,y:100},parts:[]};
  const calls=[];
  const panel={positionFighter:u=>calls.push([u.motion.x,u.motion.y]),scene:{tweens:{
    killTweensOf(){calls.push('kill');},add(){assert.fail('Automat nie animuje kroku.');}
  }}};
  CombatPanel.prototype.advanceFighter.call(panel,fighter,true);
  CombatPanel.prototype.advanceFighter.call(panel,fighter,true);
  assert.deepEqual(calls,['kill',[220,150]]);
});
test('Pionowy HP jest za postacią z odstępem 3 px i procentem pod nogami obu drużyn',()=>{
  const f=new GroupFight([dummy('A')],Array.from({length:6},(_,i)=>dummy('B'+i)),()=>.99);
  const area={x:242,y:38,width:666,height:342};
  for(const slot of arenaLayout(f,area)){
    assert.equal(slot.hpMode,'vertical');
    assert.equal(slot.hpSide,slot.team==='player'?-1:1);
    assert.equal(Math.round((Math.abs(slot.hpX-slot.spriteX)-slot.visualW/2-slot.hpW/2)*1000),3000);
    assert.ok(slot.hpLabelY>slot.feetY);
  }
});
test('Długi log jest pełny, stronicowanie obejmuje każdy wpis bez tworzenia wszystkich obiektów naraz',()=>{
  const panel={
    logElements:[],logStart:0,logCount:0,entries:0,logY:4,scroll:0,logHistory:[],
    maxScroll(){return Math.max(0,this.logY-60);},
    setScroll(value){this.scroll=Math.max(0,Math.min(this.maxScroll(),value));},
    updateLogCaption(){},
    appendLog(value){this.logY+=15;this.logElements.push({value,destroy(){}});},
    replaceLogPage:CombatPanel.prototype.replaceLogPage,
    scrollHistory:CombatPanel.prototype.scrollHistory,
    syncLog:CombatPanel.prototype.syncLog
  };
  const fight={auto:true,log:Array.from({length:123},(_,i)=>i)};
  const original=[...fight.log];
  panel.syncLog(fight);
  assert.equal(panel.entries,123);assert.equal(panel.logStart,107);
  assert.equal(panel.logElements.length,16);
  const seen=new Set(panel.logElements.map(o=>o.value));
  for(let i=0;panel.logStart>0&&i<30;i++){
    panel.setScroll(0);panel.scrollHistory(-200);
    assert.ok(panel.logElements.length<=16);
    for(const o of panel.logElements)seen.add(o.value);
  }
  assert.equal(panel.logStart,0);assert.equal(seen.size,123);
  // Przy czytaniu starego fragmentu nowe wpisy nie przestawiają strony.
  fight.log.push(123,124);panel.syncLog(fight);
  assert.equal(panel.logStart,0);assert.equal(panel.logCount,125);
  for(let i=0;panel.entries<125&&i<30;i++){
    panel.setScroll(panel.maxScroll());panel.scrollHistory(200);
    assert.ok(panel.logElements.length<=16);
    for(const o of panel.logElements)seen.add(o.value);
  }
  assert.equal(panel.entries,125);assert.equal(seen.size,125);
  assert.deepEqual(fight.log.slice(0,123),original);
});

import { combatLayout } from '../src/ui/CombatLayout.js';
import { skillAvailability, combatAttackChoice } from '../src/ui/CombatSelection.js';
import { QuickUseClick, quickUsable, QUICK_USE_MS } from '../src/ui/QuickUseClick.js';

test('Nowy panel: arena rośnie, wszystkie akcje i kafelki mieszczą się bez nakładania',()=>{
  const rect=(x,y,w,h)=>({left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
  const noOverlap=(a,b)=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
  for(const w of [220,320,430,510,699,700,860,1004,1440])for(const h of [600,700,900])
    for(const grouped of [false,true]){
      const l=combatLayout(w,h,{grouped,largeBattle:grouped}),a=l.arena;
      const boxes=[l.status,l.resource,l.buttons.attack,l.buttons.auto,...l.tiles].map(r=>rect(r.x,r.y,r.w,r.h));
      boxes.push(rect(l.skillHeading.x,l.skillHeading.y,l.skillHeading.w,13));
      for(const b of boxes){
        assert.ok(b.left>=l.ax-1e-8&&b.right<=l.ax+l.aw+1e-8);
        assert.ok(b.top>=l.controlTop&&b.bottom<=l.controlTop+l.controlH);
      }
      for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)
        assert.ok(noOverlap(boxes[i],boxes[j]),JSON.stringify({w,h,grouped,i,j}));
      assert.ok(a.y+a.height<l.controlTop);
      assert.ok(l.buttons.attack.y<l.buttons.auto.y);
      if(w>=700&&h===600)assert.ok(a.height>=(grouped?342:302)+80);
      if(w>=510&&w<700&&h===600)assert.ok(a.height>(grouped?232:170));
    }
});
test('Nowa arena 6vs6: także po podejściu wszystkie 12 miejsc jest rozłącznych',()=>{
  const f=new GroupFight(Array.from({length:6},(_,i)=>dummy('A'+i)),
    Array.from({length:6},(_,i)=>dummy('B'+i)),()=>.99);
  for(const w of [510,620,740,880,1004,1400]){
    const l=combatLayout(w,600,{grouped:true,largeBattle:true});
    const slots=arenaLayout(f,l.arena,{compact:l.compact});
    assert.equal(slots.length,12);
    const boxes=slots.flatMap(s=>[[s.x,s.y],[s.destX,s.destY]].map(([x,y])=>({
      id:s.id,left:x-s.hitW/2,right:x+s.hitW/2,top:y+s.hitTop-s.y,bottom:y+s.hitBottom-s.y
    })));
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j];
      if(a.id!==b.id)assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
    }
  }
});
test('Wybór umki nie wykonuje ataku; brak zasobu zachowuje zaznaczenie i nie wysyła zwykłego ataku',()=>{
  const c=learn(atLevel('mag'),'fireball'),b=actor('Cel',{attackSpeed:.1});
  b.resources.hp={current:20000,max:20000};b.attackRange='ranged';
  const f=new TurnFight(c,b,()=>.99),calls=[];
  const mana=f.actor('player').resources.mana,skill=f.getSkill('player','fireball');
  mana.current=skill.cost;
  const panel={selectedSkill:null,scene:{combat:f,atakGracza:id=>calls.push(id)},renderFight(){}};
  const choose=id=>CombatPanel.prototype.chooseSkill.call(panel,id);
  const attack=()=>CombatPanel.prototype.pressAttack.call(panel);
  const logSize=f.log.length;
  assert.ok(skillAvailability(f,'fireball').usable);
  choose('fireball');
  assert.equal(panel.selectedSkill,'fireball');assert.equal(f.log.length,logSize);assert.deepEqual(calls,[]);
  attack();assert.deepEqual(calls,['fireball']);
  mana.current=0;
  assert.equal(skillAvailability(f,'fireball').reason,'Masz za mało many.');
  assert.equal(combatAttackChoice(f,'fireball').enabled,false);
  attack();assert.deepEqual(calls,['fireball']);assert.equal(panel.selectedSkill,'fireball');
  choose('thunder');assert.equal(panel.selectedSkill,'fireball'); // niepoznana umka
  mana.current=skill.cost;
  attack();assert.deepEqual(calls,['fireball','fireball']);
  mana.current=0;
  choose('fireball');assert.equal(panel.selectedSkill,null);
  attack();assert.deepEqual(calls,['fireball','fireball',null]);
  f.auto=true;choose('fireball');attack();assert.equal(calls.length,3);
});
test('Magiczny atak bazowy, krytyk i wynik są niebieskie; fizyczny i trucizna mają odrębne kolory',()=>{
  const f=new TurnFight(learn(atLevel('mag'),'fireball'),actor('Cel',{attackSpeed:.1}),()=>.99);
  assert.ok(f.attack('player'));
  const entry=f.log.find(e=>e.type==='attack');
  const colored=combatLogLines(entry).flatMap(l=>l.parts).filter(p=>p.color===LOG_COLORS.magic);
  assert.ok(colored.some(p=>p.text===String(entry.raw)));
  assert.ok(colored.some(p=>p.text===String(entry.damage)));
  assert.notEqual(LOG_COLORS.magic,LOG_COLORS.poison);
});
test('Dwuklik mikstury: jeden activate, pojedynczy klik, inny slot i zmiana stosu',()=>{
  const click=new QuickUseClick(),a={kind:'bag'},b={kind:'bag'},entry={id:'health_small',quantity:8},point={x:20,y:30};
  assert.ok(quickUsable(a,{heal:30}));assert.ok(!quickUsable(a,{slot:'armor'}));
  assert.equal(click.click(a,entry,point,0),'wait');
  assert.equal(click.take(QUICK_USE_MS-1),null);
  assert.equal(click.click(a,entry,point,100),'use');
  assert.equal(click.take(1000),null);
  assert.equal(click.click(a,entry,point,2000),'wait');
  assert.equal(click.take(2300).target,a);
  click.click(a,entry,point,3000);
  assert.equal(click.click(b,entry,point,3100),'wait');
  assert.equal(click.click(b,{...entry,quantity:7},point,3110),'wait');
  click.clear();assert.equal(click.take(4000),null);
});

test('Wybrana umiejętność zachowuje złotą ramkę przy braku zasobu i jest wygaszona',()=>{
  const c=learn(atLevel('mag'),'fireball'),b=actor('Cel',{attackSpeed:.1});
  b.attackRange='ranged';const f=new TurnFight(c,b,()=>.99);
  const mana=f.actor('player').resources.mana,skill=f.getSkill('player','fireball');
  const label=()=>({setAlpha(a){this.alpha=a;},setText(t){this.text=t;}});
  const tile={def:{id:'fireball'},title:label(),cost:label(),bg:{input:{},setFillStyle(c){this.fill=c;},setStrokeStyle(w,c){this.stroke=c;}}};
  const panel={scene:{},selectedSkill:'fireball',skillButtons:[tile],setSkillHeading(){},refreshSkillTooltip(){}};
  mana.current=skill.cost;
  CombatPanel.prototype.refreshSkillButtons.call(panel,f,false);
  const fill=tile.bg.fill;
  assert.equal(tile.title.alpha,1);
  assert.equal(tile.bg.stroke,0xe8c46b);
  mana.current=0;
  CombatPanel.prototype.refreshSkillButtons.call(panel,f,false);
  assert.ok(tile.title.alpha<1);assert.notEqual(tile.bg.fill,fill);
  assert.equal(tile.bg.stroke,0xe8c46b);
  assert.equal(panel.selectedSkill,'fireball');
  assert.equal(tile.bg.input.enabled,true);
});

test('Przygotowanie kafelka podczas ruchu przeciwnika nie wydaje tury',()=>{
  const f={turn:'monster',result:null,auto:false,usedRecovery:{player:false},
    getSkill:()=>({id:'fireball',cost:5,resource:'mana',kind:'attack'}),
    actor:()=>({resources:{mana:{current:10,max:10}}}),skillReason:()=> 'Poczekaj na swój ruch.',
    canUseSkill:()=>false};
  const panel={selectedSkill:null,scene:{combat:f,atakGracza:()=>assert.fail('Atak w cudzej turze')},renderFight(){}};
  CombatPanel.prototype.chooseSkill.call(panel,'fireball');
  assert.equal(panel.selectedSkill,'fireball');
  assert.equal(skillAvailability(f,'fireball').selectable,true);
  assert.equal(skillAvailability(f,'fireball').usable,false);
  CombatPanel.prototype.pressAttack.call(panel);
});

import { combatTargetState } from '../src/ui/CombatTargets.js';
import { AURA_COLORS, AuraTextureCache, createFighterAura } from '../src/ui/FighterAura.js';

test('Sześć wojowników: jedna pionowa formacja z przesunięciem pół kratki, krok bez zmiany Y',()=>{
  const f=new GroupFight(Array.from({length:6},(_,i)=>dummy('A'+i)),
    Array.from({length:6},(_,i)=>dummy('B'+i)),()=>.99);
  const area={x:242,y:38,width:806,height:428};
  const slots=arenaLayout(f,area);
  for(const team of ['player','monster']){
    const row=slots.filter(s=>s.team===team).sort((a,b)=>a.y-b.y);
    assert.ok(row.every(s=>s.wideFormation&&s.visualH>=35&&s.y===s.destY));
    assert.equal(new Set(row.map(s=>s.y)).size,6);
    assert.equal(new Set(row.map(s=>s.x)).size,2);
    assert.equal(Math.max(...row.map(s=>s.x))-Math.min(...row.map(s=>s.x)),16);
    assert.deepEqual(row.map(s=>s.line),[1,2,1,2,1,2]);
    assert.ok(row.every(s=>team==='player'?s.destX>s.x:s.destX<s.x));
  }
  for(const id of f.tieOrder)f.approaches[id]=1;
  f.actor('monster:6').resources.hp.current=0;
  assert.deepEqual(arenaLayout(f,area).map(s=>[s.id,s.destX,s.destY]),slots.map(s=>[s.id,s.destX,s.destY]));
  assert.ok(arenaLayout(f,area,{classic:true}).every(s=>!s.wideFormation));
  assert.ok(arenaLayout(f,{...area,height:320}).every(s=>!s.wideFormation));
});

test('Nowa szeroka formacja: wszystkie kombinacje 1–6 wręcz/dystans bez kolizji pól i HP',()=>{
  const units=(team,n,melee)=>Array.from({length:n},(_,i)=>dummy(team+i,{range:i<melee?'melee':'ranged'}));
  const area={x:242,y:38,width:620,height:428},mid=area.x+area.width/2;
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)if(Math.max(a,b)>=5)
    for(let ma=0;ma<=a;ma++)for(let mb=0;mb<=b;mb++){
      const f=new GroupFight(units('A',a,ma),units('B',b,mb),()=>.99,{log:false});
      const slots=arenaLayout(f,area),boxes=[];
      for(const s of slots){
        assert.ok(s.wideFormation&&s.visualW>0&&s.visualH>=35);
        assert.ok(s.spriteX-s.visualW/2>=s.x-s.hitW/2-1e-8);
        assert.ok(s.spriteX+s.visualW/2<=s.x+s.hitW/2+1e-8);
        assert.ok(s.hpLabelX-s.hpLabelW/2>=s.x-s.hitW/2-1e-8);
        assert.ok(s.hpLabelX+s.hpLabelW/2<=s.x+s.hitW/2+1e-8);
        assert.ok(s.hpX-s.hpW/2>=s.x-s.hitW/2-1e-8);
        assert.ok(s.hpX+s.hpW/2<=s.x+s.hitW/2+1e-8);
        assert.equal(s.y,s.destY);
        for(const [x,y] of [[s.x,s.y],[s.destX,s.destY]]){
          const box={id:s.id,left:x-s.hitW/2,right:x+s.hitW/2,top:y+s.hitTop-s.y,bottom:y+s.hitBottom-s.y};
          assert.ok(box.top>=area.y&&box.bottom<=area.y+area.height);
          assert.ok(box.left>=area.x&&box.right<=area.x+area.width);
          assert.ok(s.team==='player'?box.right<=mid:box.left>=mid);
          boxes.push(box);
        }
      }
      for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
        const x=boxes[i],y=boxes[j];
        if(x.id!==y.id)assert.ok(x.right<=y.left||y.right<=x.left||x.bottom<=y.top||y.bottom<=x.top);
      }
    }
});

test('Aura wojownika: zasięg z silnika, wskazany daleki cel bez poświaty, krok odblokowuje atak',()=>{
  const c=learn(atLevel('wojownik',40),'power_strike');
  const f=new GroupFight([c],Array.from({length:6},(_,i)=>dummy('B'+i,{speed:.1})),()=>.99);
  const front=f.formation('monster').find(s=>s.line===1).id,back=f.formation('monster').find(s=>s.line===2).id;
  assert.ok(combatTargetState(f,front).aura);
  assert.equal(combatTargetState(f,back).aura,null);
  assert.match(combatTargetState(f,back).hint,/podejść/);
  assert.equal(combatTargetState(f,back).clickable,true);
  assert.ok(f.selectTarget('player',back));
  assert.ok(combatTargetState(f,back).chosen);
  assert.equal(combatTargetState(f,back).aura,null);
  assert.ok(f.attack('player'));
  assert.equal(f.approaches.player,1);
  assert.equal(combatTargetState(f,back).aura,'selected');
  f.actor(back).resources.hp.current=0;
  assert.equal(combatTargetState(f,back).aura,null);
  assert.equal(combatTargetState(f,back).clickable,false);
  f.auto=true;assert.equal(combatTargetState(f,front).aura,null);
});
test('Prowokacja: podświetla też tylną linię; wymuszony cel i pozostałe legalne cele według planu',()=>{
  const c=learn(atLevel('wojownik',40),'taunt',4);
  c.resources.energy.max=c.resources.energy.current=1000;
  const f=new GroupFight([c],Array.from({length:6},(_,i)=>dummy('B'+i,{speed:.1})),()=>.99);
  const back=f.formation('monster').find(s=>s.line===2).id;
  assert.equal(f.canReach('player',back),false);
  assert.equal(combatTargetState(f,back,{selectedSkill:'taunt'}).aura,'available');
  const plan=f.targetPlan('player','taunt');
  const selection=selectionWindow(0,turnWindow(0),plan,'taunt');
  assert.ok(addSelection(selection,back));
  assert.equal(combatTargetState(f,back,{selectedSkill:'taunt',selection}).aura,'selected');
  assert.ok(f.attack('player','taunt',f.fillTargets(plan,selection.selected)));
  assert.equal(f.provoker(back),'player');
  f.effect('player','taunt',back,2);
  const other=f.teams.monster.find(id=>id!==back);
  assert.equal(combatTargetState(f,other).aura,null);
  assert.equal(combatTargetState(f,other).clickable,false);
  assert.match(combatTargetState(f,other).hint,/Prowokacja/);
  const forcedPlan=f.targetPlan('player','taunt');
  assert.ok(forcedPlan.forced.includes(back));
  assert.equal(combatTargetState(f,back,{selectedSkill:'taunt'}).aura,'selected');
  assert.equal(combatTargetState(f,other,{selectedSkill:'taunt'}).aura,'available');
  c.resources.energy.current=0;
  assert.equal(combatTargetState(f,other,{selectedSkill:'taunt'}).aura,null);
});
test('Aura leczenia, tarczy i AoE respektuje plan celów, nie tylko drużynę i zasięg',()=>{
  const c=learn(learn(atLevel('paladyn',40),'heal'),'protective_shield');
  c.resources.mana.max=c.resources.mana.current=1000;
  const a=dummy('Ranny',{range:'ranged'});a.resources.hp.current=100;
  const f=new GroupFight([c,a],[dummy('Wróg')],()=>.99);
  assert.equal(combatTargetState(f,'player:2',{selectedSkill:'heal'}).aura,'available');
  assert.equal(combatTargetState(f,'player',{selectedSkill:'heal'}).aura,null);
  assert.match(combatTargetState(f,'player',{selectedSkill:'heal'}).hint,/pełne HP/);
  assert.equal(combatTargetState(f,'monster',{selectedSkill:'heal'}).aura,null);
  assert.equal(combatTargetState(f,'player',{selectedSkill:'protective_shield'}).aura,'available');
  const mage=learn(atLevel('mag',40),'fire_rain');
  const g=new GroupFight([mage],Array.from({length:4},()=>dummy('Wróg')),()=>.99);
  for(const id of g.teams.monster)assert.equal(combatTargetState(g,id,{selectedSkill:'fire_rain'}).aura,'available');
  g.effect('player','taunt','monster:2',2);
  assert.equal(combatTargetState(g,'monster:2',{selectedSkill:'fire_rain'}).aura,'selected');
});
test('Aura sylwetki: tekstury z maski klatki są współdzielone, emitują kontur i nie zmieniają pipeline sprite’a',()=>{
  const canvasCalls=[], created=[], removed=[], moved=[];
  const fakeCanvas=(width,height)=>{
    const ctx={globalAlpha:1,globalCompositeOperation:'source-over',
      drawImage(...args){canvasCalls.push([this.globalCompositeOperation,args]);},
      clearRect(){},fillRect(){}};
    return {width,height,getContext:()=>ctx};
  };
  const scene={textures:{
    createCanvas(key,w,h){const canvas=fakeCanvas(w,h),entry={key,canvas,refresh(){this.refreshed=true;}};
      created.push(entry);return entry;},
    remove(key){removed.push(key);}
  },children:{moveBelow(a,b){moved.push([a,b]);}},
    add:{image(x,y,texture){return {x,y,texture,visible:true,setOrigin(){return this;},
      setDisplaySize(w,h){this.displayWidth=w;this.displayHeight=h;return this;},
      setFlipX(v){this.flipX=v;return this;},setVisible(v){this.visible=v;return this;},
      setTexture(v){this.texture=v;return this;}};}}
  };
  const sprite={x:20,y:60,width:32,height:48,displayWidth:24,displayHeight:36,flipX:true,visible:true,
    texture:{key:'hero'},frame:{name:4,cutX:128,cutY:0,cutWidth:32,cutHeight:48,source:{image:{id:'sheet'}}},
    preFX:{setPadding(){assert.fail('Oryginalny sprite nie może używać FX');},
      addGlow(){assert.fail('Oryginalny sprite nie może używać FX');}}};
  const cache=new AuraTextureCache(scene,fakeCanvas);
  const a=createFighterAura(scene,sprite,x=>x,cache);
  const b=createFighterAura(scene,{...sprite,x:120},x=>x,cache);
  assert.equal(created.length,2,'jedna para tekstur dla tej samej klatki i skali');
  assert.ok(created.every(t=>t.refreshed));
  assert.ok(canvasCalls.some(([op,args])=>op==='destination-out'&&args.length===3));
  assert.ok(canvasCalls.some(([,args])=>args[0]===sprite.frame.source.image&&args[1]===128));
  const halo=a.objects[0];assert.equal(halo.y,42);assert.equal(halo.flipX,true);
  assert.equal(halo.visible,false);assert.equal(moved[0][1],sprite);
  a.set('available');assert.equal(halo.visible,true);assert.equal(halo.texture,created[0].key);
  a.set('selected');assert.equal(halo.texture,created[1].key);
  a.set(null);assert.equal(halo.visible,false);assert.equal(sprite.visible,true);
  assert.equal(b.objects[0].visible,false);
  cache.destroy();assert.deepEqual(removed,created.map(t=>t.key));
});

test('Aura bez tekstury: mocne warstwy wokół sylwetki także w WebGL, bez preFX',()=>{
  const sprite={x:20,y:60,width:32,height:48,visible:true,preFX:{addGlow(){assert.fail('Nie używamy efektów GPU');}}};
  const layers=[];
  const aura=createFighterAura({game:{renderer:{gl:{}}},add:{ellipse(x,y,w,h){
    const l={x,y,w,h,setVisible(v){this.visible=v;return this;},
      setFillStyle(c,a){this.color=c;this.alpha=a;return this;},
      setStrokeStyle(w,c,a){this.stroke={w,c,a};return this;}};
    layers.push(l);return l;
  }}},sprite,x=>x);
  aura.set('available');assert.equal(layers.length,3);
  assert.equal(layers[0].visible,false);
  assert.ok(layers.slice(1).every(l=>l.y===36&&l.h>48&&l.visible&&l.color===AURA_COLORS.available));
  assert.ok(layers[2].stroke.w>=2&&layers[2].stroke.a>=.9);
  aura.set('selected');assert.equal(layers[2].color,AURA_COLORS.selected);assert.equal(layers[0].visible,true);
  assert.ok(layers[0].h<=8&&layers[0].y===59);
  aura.set(null,true);assert.equal(layers[0].visible,true);assert.equal(layers[1].visible,false);
  aura.set(null);assert.ok(layers.every(l=>!l.visible));assert.ok(sprite.visible);
});

test('Awaria generowania aury usuwa pustą teksturę i nie przenosi się na walkę',()=>{
  const removed=[];
  const scene={textures:{createCanvas(key){return {canvas:{}};},remove(key){removed.push(key);}}};
  const cache=new AuraTextureCache(scene,()=>{throw new Error('Canvas niedostępny');});
  const sprite={texture:{key:'hero'},displayWidth:24,displayHeight:36,
    frame:{name:4,source:{image:{}},cutWidth:32,cutHeight:48,cutX:0,cutY:0}};
  assert.equal(cache.get(sprite,'available'),null);
  assert.equal(removed.length,1);
  assert.equal(cache.get(sprite,'available'),null);
  cache.destroy();assert.equal(removed.length,1);
});

test('Prowokacja rangi 1 pod wymuszeniem: tylko jeden faktyczny cel choć plan zna pozostałych',()=>{
  const c=learn(atLevel('wojownik',40),'taunt');
  c.resources.energy.max=c.resources.energy.current=1000;
  const f=new GroupFight([c],[dummy('A'),dummy('B'),dummy('C'),dummy('D')],()=>.99);
  f.effect('player','taunt','monster:4',2);
  const plan=f.targetPlan('player','taunt');
  assert.equal(plan.required,1);assert.deepEqual(plan.forced,['monster:4']);
  assert.ok(plan.candidates.includes('monster'));
  assert.equal(combatTargetState(f,'monster:4',{selectedSkill:'taunt'}).aura,'selected');
  assert.equal(combatTargetState(f,'monster',{selectedSkill:'taunt'}).aura,null);
});

import { paintDefeatedFrame } from '../src/ui/FighterAura.js';
import { combatStatsView, combatStatsLines } from '../src/combat/CombatStatsView.js';

test('Pokonana sylwetka: rzeczywista szarość zachowuje oryginalną alfę i kontrast',()=>{
  const data=new Uint8ClampedArray([255,180,30,255,90,35,180,128,100,255,30,0]);
  const ctx={drawImage(){},getImageData(){return {data};},putImageData(p){assert.equal(p.data,data);}};
  paintDefeatedFrame({width:3,height:1,getContext:()=>ctx},{
    source:{image:{}},cutX:0,cutY:0,cutWidth:3,cutHeight:1
  });
  assert.equal(data[0],data[1]);assert.equal(data[1],data[2]);
  assert.ok(data[0]>80&&data[0]<230);
  assert.equal(data[4],data[5]);assert.equal(data[5],data[6]);
  assert.deepEqual([data[3],data[7],data[11]],[255,128,0]);
  assert.deepEqual(Array.from(data.slice(8,11)),[100,255,30]);
});
test('Poległy zmienia teksturę raz, pozostaje w pełni widoczny, ma podgląd i nie jest klikalnym celem',()=>{
  const calls=[];
  const label=()=>({setAlpha(a){this.alpha=a;},setColor(c){this.color=c;}});
  const image={...label(),setTexture(...a){calls.push(a);return this;},
    setDisplaySize(w,h){this.width=w;this.height=h;return this;},
    setOrigin(){return this;},clearTint(){calls.push('clearTint');},setTint(t){this.tint=t;}};
  const fighter={image,name:label(),nameColor:'#b2dea3',level:label(),hp:{bg:label(),fill:label(),label:label()},
    hit:{input:{enabled:true}},originalVisual:{texture:'hero',frame:4,width:22,height:33,tint:0xdfed92},
    aura:{set(a){this.kind=a;}},selectable:true};
  const panel={auraTextures:{get(i,kind){assert.equal(kind,'defeated');return {key:'gray'};}}};
  const set=alive=>CombatPanel.prototype.setFighterAlive.call(panel,fighter,alive);
  set(true);set(false);set(false);
  assert.deepEqual(calls,[['gray'],'clearTint']);
  assert.equal(image.alpha,1);
  assert.equal(image.width,22);assert.equal(image.height,33);
  assert.equal(fighter.name.alpha,.92);
  assert.equal(fighter.aura.kind,null);assert.equal(fighter.selectable,false);
  assert.equal(fighter.hit.input.enabled,true);
  set(true);assert.deepEqual(calls.at(-1),['hero',4]);assert.equal(image.tint,0xdfed92);
});
test('Wróg ma tylko procent HP, sojusznik zasoby, a własna postać pełne statystyki',()=>{
  const c=dummy('A'),ally=dummy('Sojusznik'),b=dummy('Wróg',{damage:79,attackSpeed:1.15,armor:12,magicResistance:7,poisonDamage:4,dodge:5});
  ally.resources={hp:{current:500,max:20000},mana:{current:12,max:80},energy:{current:24,max:90}};
  b.resources.mana={current:91,max:173};b.resources.energy={current:15,max:150};
  const f=new GroupFight([c,ally],[b],()=>.99);
  const area={x:10,y:30,width:610,height:302},slots=arenaLayout(f,area);
  const tooltip={text:'',width:200,height:144,setText(value){this.text=value;return this;},
    setPosition(x,y){this.x=x;this.y=y;return this;},setVisible(value){this.visible=value;return this;}};
  const panel={arena:area,fighterTooltip:tooltip,scene:{combat:f}};
  const hover=(id,hint)=>{
    const slot=slots.find(s=>s.id===id);
    panel.hoveredFighter={id,slot,fullName:f.actor(id).name+' · 25 lvl',motion:{x:slot.x,y:slot.y},targetState:{hint}};
    CombatPanel.prototype.refreshFighterTooltip.call(panel);
    return tooltip.text;
  };
  b.resources.hp.current=6000;
  assert.equal(hover('monster','Dostępny cel.'),'Wróg · 25 lvl\nHP: 30%\nDostępny cel.');
  b.resources.hp.current=0;
  assert.equal(hover('monster'),'Wróg · 25 lvl\nHP: 0%\nPokonany');
  assert.ok(tooltip.visible&&tooltip.x-tooltip.width/2>=area.x&&tooltip.y>=area.y);
  assert.equal(hover('player:2'),'Sojusznik · 25 lvl\n500/20000 HP · 3%\nMana: 12/80\nEnergia: 24/90');
  assert.match(hover('player'),/Atak fiz.: 100/);
  assert.ok(combatStatsLines(combatStatsView(f,'player')).length>0);
});

test('Publiczny pasek HP nie zdradza dokładnego życia ani przez napis, ani przez ułamek skali',()=>{
  for(const [hp,expected] of [
    [{current:1,max:20000},1],
    [{current:12345,max:20000},62],
    [{current:19999,max:20000},99],
    [{current:20000,max:20000},100],
    [{current:0,max:20000},0]
  ]){
    assert.deepEqual(healthBarState(hp,'public'),{fraction:expected/100,text:expected+'%',detail:'HP: '+expected+'%'});
    for(const mode of ['full','compact','vertical']){
      const label={text:'',width:10,setScale(){return this;},setText(v){this.text=v;return this;}};
      const scales=[],bar={public:true,mode,vertical:mode==='vertical',labelWidth:50,label,fill:{setScale:(x,y)=>scales.push([x,y])}};
      CombatPanel.prototype.updateHP(bar,hp);
      assert.equal(label.text,expected+'%');
      assert.deepEqual(scales,[mode==='vertical'?[1,expected/100]:[expected/100,1]]);
    }
  }
});

test('Władca ma miejsce na rangę w formacji, zwykłe potwory nie potrzebują dodatkowego wiersza',()=>{
  const units=Array.from({length:6},(_,i)=>dummy('Wróg '+i));
  units[0].type='lord';
  const f=new GroupFight(Array.from({length:6},(_,i)=>dummy('A '+i)),units,()=>.5);
  for(const area of [{x:180,y:30,width:600,height:420},{x:160,y:30,width:580,height:310}]){
    const slots=arenaLayout(f,area);
    const boss=slots.find(s=>s.id==='monster');
    assert.ok(boss.rankY>boss.nameY);
    assert.ok(boss.rankY<=boss.feetY-boss.visualH+2);
    assert.ok(slots.every(s=>s.visualH>0&&s.hitTop>=area.y&&s.hitBottom<=area.y+area.height));
  }
});


test('Przycisk AUTO DRUŻYNY tylko dla dowódcy, pod pozostałymi akcjami, bez kolizji z umiejętnościami',()=>{
  const rect=r=>({left:r.x-r.w/2,right:r.x+r.w/2,top:r.y-r.h/2,bottom:r.y+r.h/2});
  const noOverlap=(a,b)=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
  for(const w of [220,320,430,510,699,700,860,1004,1440])for(const h of [600,700,900])
    for(const skillCount of [4,5,6,7]){
      const normal=combatLayout(w,h,{grouped:true,skillCount});
      const leader=combatLayout(w,h,{grouped:true,skillCount,groupAuto:true});
      assert.equal(normal.buttons.groupAuto,undefined);
      const {attack,auto,groupAuto}=leader.buttons;
      assert.equal(attack.x,groupAuto.x);assert.equal(auto.x,groupAuto.x);
      assert.ok(attack.y<auto.y&&auto.y<groupAuto.y);
      const boxes=[leader.status,leader.resource,attack,auto,groupAuto,...leader.tiles,
        {...leader.skillHeading,h:13}].map(rect);
      for(const b of boxes){
        assert.ok(b.left>=leader.ax-1e-8&&b.right<=leader.ax+leader.aw+1e-8);
        assert.ok(b.top>=leader.controlTop&&b.bottom<=leader.controlTop+leader.controlH);
      }
      for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)
        assert.ok(noOverlap(boxes[i],boxes[j]),JSON.stringify({w,h,skillCount,i,j}));
    }
});
