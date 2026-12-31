import PlayerStats, { PROFESSIONS } from '../src/player/PlayerStats.js';
import InventorySystem from '../src/items/InventorySystem.js';
import { TurnFight } from '../src/combat/CombatEngine.js';
import {learnSkill, remainingPoints, skillsFor} from '../src/skills/SkillSystem.js';

const args = Object.fromEntries(process.argv.slice(2).map(arg => {
  const match = /^--([a-z]+)(?:=(.*))?$/.exec(arg);
  if (!match) throw new Error('Użyj --opcja=wartość. Np. --level=50.');
  return [match[1], match[2] ?? true];
}));
if (args.help) {
  console.log('npm run simulate -- --a=wojownik --b=mag --level=50 --fights=10000 --seed=42 [--starter] [--skills]');
  console.log('Bez --a i --b: wszystkie pary łącznie z lustrzanymi.');
  process.exit(0);
}
for (const key of Object.keys(args)) {
  if (!['a','b','level','fights','seed','starter','skills'].includes(key)) throw new Error('Nieznana opcja: '+key);
}
function int(key, defaultValue, min, max) {
  const value = Number(args[key] ?? defaultValue);
  if (!Number.isInteger(value) || value < min || value > max) throw new Error('Niepoprawne --'+key);
  return value;
}
const fights = int('fights', 10000, 1, 100000);
const level = int('level', 1, 1, 200);
const seed = int('seed', 42, 0, 4294967295);
const ids = Object.keys(PROFESSIONS);
for (const key of ['a','b']) if (args[key] !== undefined && !ids.includes(args[key]))
  throw new Error('Nieznana profesja: '+args[key]+'. Dostępne: '+ids.join(', '));
if ((args.a === undefined) !== (args.b === undefined)) throw new Error('Podaj obie profesje (--a i --b).');

// Deterministyczne losowanie, dzięki któremu dwie wersje balansu można
// porównać na identycznych ustawieniach i ziarnie.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const starterMain = {
  wojownik: 'iron_sword', paladyn: 'iron_sword', lucznik: 'hunting_bow',
  mag: 'novice_wand', skrytobojca: 'iron_dagger'
};
function make(id) {
  const c = PlayerStats.createCharacter(PROFESSIONS[id].name, id);
  if (level > 1) PlayerStats.addExperience(c, 50 * (level - 1) * level);
  // Pula atrybutów celowo pozostaje nierozdana. Testujemy bazę profesji.
  if (args.starter) {
    const inv = new InventorySystem(c);
    // Istniejące przedmioty demonstracyjne – jeszcze nie z docelowego budżetu.
    const items = ['iron_cap','leather_vest','hide_boots','bronze_ring',starterMain[id]];
    if (['wojownik','paladyn'].includes(id)) items.push('wood_shield');
    if (id === 'mag') items.push('cloudy_orb');
    for (const item of items) {
      const add = inv.add(item);
      const equip = add.ok && inv.equip(add.page, add.index);
      if (!equip?.ok) throw new Error('Nie udało się założyć '+item);
    }
  }
  if(args.skills){
    // Wstępny build testowy, rzeczywiście wydaje tylko dostępne punkty.
    // Priorytet: atak główny, pozostałe ataki, odnowa i pasywne.
    const active=skillsFor(id).filter(s=>s.group==='active').map(s=>s.id);
    const passive=skillsFor(id).filter(s=>s.group==='passive').map(s=>s.id);
    const plan=[active[0],active[1],active[0],active[2], 'recover','vitality',
      active[0],active[1],'reflex',active[2],'recover',...passive];
    while(remainingPoints(c)>0){
      let learned=0;
      for(const skill of plan)if(learnSkill(c,skill))learned++;
      if(!learned)break;
    }
  }
  PlayerStats.restoreResources(c);
  return c;
}
function duelPair(a, b) {
  // Tworzenie postaci tylko raz, by nie powtarzać niepotrzebnych obliczeń EQ.
  const one = make(a), two = make(b);
  const random = seededRandom(seed);
  let wins = 0, losses = 0, unresolved = 0, duration = 0, long = 0, hpWinner = 0, skillA=0, skillB=0;
  for (let i=0; i<fights; i++) {
    PlayerStats.restoreResources(one);
    PlayerStats.restoreResources(two);
    const fight = new TurnFight(one, two, random, { log: false });
    while (!fight.result && fight.turns < 200) {
      if(args.skills) fight.autoAttack(fight.turn);
      else fight.attack(fight.turn);
    }
    skillA+=fight.skillUses.player;skillB+=fight.skillUses.monster;
    if (fight.result === 'win') wins++;
    else if (fight.result === 'loss') losses++;
    else unresolved++;
    duration += fight.turns;
    if (fight.turns > 10) long++;
    if (fight.result) {
      const hp = (fight.result==='win' ? one : two).resources.hp;
      hpWinner += 100 * hp.current / hp.max;
    }
  }
  const pct = x => (100*x/fights).toFixed(1)+'%';
  return {
    A: PROFESSIONS[a].name, B: PROFESSIONS[b].name, 'Wygrane A': pct(wins),
    'Wygrane B': pct(losses), 'Śr. ruchów łącznie': (duration/fights).toFixed(1),
    '>10 ruchów': pct(long), 'HP zwycięzcy': wins+losses ? (hpWinner/(wins+losses)).toFixed(1)+'%' : '—',
    ...(args.skills?{'Umki A / walkę':(skillA/fights).toFixed(2),'Umki B / walkę':(skillB/fights).toFixed(2)}:{}),
    'Limit 200': unresolved
  };
}
const pairs = args.a ? [[args.a,args.b]] : ids.flatMap((a,i)=>ids.slice(i).map(b=>[a,b]));
console.log('ARDEA – test mechaniki pojedynku ('+(args.skills?'z umiejętnościami':'bez umiejętności')+', bez docelowego EQ)');
if(args.skills)console.log('Automat: robocze buildy, rzeczywiste koszty, efekty i pasywki.');
console.log(`Poziom: ${level}; ${fights} walk na parę; seed: ${seed}; EQ: ${args.starter?'testowe startowe':'brak'}`);
console.log('Ruch = pojedyncza akcja jednej postaci, wliczając podejście. To NIE jest pełny balans gry.');
console.table(pairs.map(([a,b])=>duelPair(a,b)));
