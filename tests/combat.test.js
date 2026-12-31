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
