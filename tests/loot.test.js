import test from 'node:test';
import assert from 'node:assert/strict';
import {LootVote,LootDelivery,lootRollCount,rollLoot,highestRarity} from '../src/items/LootRules.js';
import {createCharacterState} from '../src/game/CharacterState.js';
import {monsterLabels,monsterRank} from '../src/monsters/MonsterRanks.js';
import {autoCloseLoot,sampleLoot} from '../src/ui/LootPanel.js';
import {combatLogLines} from '../src/ui/CombatLog.js';
import {RARITIES} from '../src/items/ItemCatalog.js';
import {parseCommand} from '../src/multiplayer/Protocol.js';
const loot=[{id:'wood_charm',quantity:1}];
test('Liczba losowań: 1 dla 1–2, +33% dla 3–4, +66% dla 5–6; bez trzeciego losowania',()=>{
  for(const n of [1,2])assert.equal(lootRollCount(n,()=>0),1);
  for(const n of [3,4]){
    assert.equal(lootRollCount(n,()=>.32999),2);assert.equal(lootRollCount(n,()=>.33),1);
  }
  for(const n of [5,6]){
    assert.equal(lootRollCount(n,()=>.65999),2);assert.equal(lootRollCount(n,()=>.66),1);
  }
  assert.throws(()=>lootRollCount(7),/1–6/);
  const table=[{id:'wood_charm',quantity:1,chance:100},{id:'iron_cap',quantity:1,chance:0}];
  assert.deepEqual(rollLoot(table,6,()=>0),[...loot,...loot]);
  assert.deepEqual(rollLoot([{id:'wood_charm',quantity:1,chance:1}],6,()=>.5),[]);
});
test('Zwykły i Alfa — losowanie bez głosów; Władca i Widmo — głos każdego gracza, w tym poległych',()=>{
  for(const rank of ['normal','alpha']){
    const v=new LootVote(loot,['a','b','polegly'],rank,0,()=>.999);
    assert.equal(v.voting,false);assert.equal(v.entries[0].winner,'polegly');
  }
  for(const rank of ['lord','phantom']){
    const v=new LootVote(loot,['a','b','polegly'],rank,0,()=>.999);
    assert.equal(v.voting,true);assert.equal(v.entries[0].winner,null);
    assert.equal(v.vote('intruz',0,true,0),false);
    assert.equal(v.vote('a',0,false,1),true);
    assert.equal(v.vote('a',0,true,2),true);
    assert.equal(v.vote('a',0,false,3),true);
    assert.equal(v.vote('b',0,false,3),true);
    assert.equal(v.resolve(19999),false);assert.equal(v.resolve(20000),true);
    assert.equal(v.entries[0].winner,'polegly');assert.equal(v.vote('polegly',0,false,20000),false);
    v.resolve(30000);assert.equal(v.entries[0].winner,'polegly');
  }
});
test('Wszyscy NIE CHCĘ = losuj wszystkich; przy wielu przedmiotach głosy są osobne',()=>{
  const v=new LootVote([...loot,{id:'iron_cap',quantity:1}],['a','b'],'lord',0,()=>.99);
  v.vote('a',0,false,1);v.vote('b',0,false,2);assert.equal(v.entries[0].winner,null);
  v.vote('a',1,true,3);v.vote('b',1,false,4);assert.equal(v.entries[1].winner,null);
  assert.equal(v.resolve(4),false);
  assert.equal(v.confirm('a',5),true);assert.equal(v.confirm('b',6),true);
  assert.equal(v.entries[0].winner,'b');assert.equal(v.entries[1].winner,'a');
  assert.equal(v.resolve(6),true);assert.equal(v.view('intruz',2),null);
  const solo=new LootVote(loot,['a'],'phantom',0,()=>0);
  assert.equal(solo.voting,false);assert.equal(solo.entries[0].winner,'a');
});
test('Zmiana i cofnięcie głosu, osobne zatwierdzenie, brak ujawniania cudzych decyzji',()=>{
  const v=new LootVote(loot,['a','b','c'],'lord',100,()=>0);
  assert.equal(v.confirm('intruz',101),false);
  assert.equal(v.vote('a',0,false,101),true);
  assert.equal(v.view('a',101).entries[0].choice,false);
  assert.equal(v.vote('a',0,true,102),true);
  assert.equal(v.view('a',102).entries[0].choice,true);
  assert.equal(v.vote('a',0,true,103),true);
  assert.equal(v.view('a',103).entries[0].choice,null);
  assert.equal(v.vote('a',-1,true,104),false);
  assert.equal(v.vote('a',0,'true',104),false);
  assert.equal(v.confirm('a',105),true);
  assert.equal(v.confirm('a',106),false);
  assert.equal(v.vote('a',0,false,107),false);
  assert.equal(v.view('a',107).confirmed,true);
  assert.equal(v.view('b',107).confirmed,false);
  assert.equal(v.view('b',107).confirmedCount,1);
  assert.equal(v.view('b',107).eligibleCount,3);
  assert.equal(v.vote('b',0,false,108),true);
  assert.equal(v.confirm('b',109),true);
  assert.equal(v.resolve(109),false);
  assert.equal(v.confirm('c',110),true);
  assert.equal(v.entries[0].winner,'a');
  assert.equal(v.vote('c',0,false,111),false);
});
test('Termin jest stały: sam głos nie rozstrzyga, brak odpowiedzi to CHCĘ, spóźnione polecenia odrzucone',()=>{
  const v=new LootVote(loot,['a','b'],'phantom',100,()=>0);
  v.vote('a',0,false,1000);v.vote('b',0,false,2000);
  assert.equal(v.resolve(2000),false);
  v.vote('b',0,false,20099);
  assert.equal(v.view('b',20099).entries[0].choice,null);
  assert.equal(v.view('b',20099).remainingMs,1);
  assert.equal(v.vote('b',0,false,20100),false);
  assert.equal(v.confirm('a',20100),false);
  assert.equal(v.entries[0].winner,'b');
  assert.equal(v.resolve(30000),true);
});
test('Wolne miejsca liczone w obu torbach; stos mieszczący się w pełnej torbie zostaje przyznany',()=>{
  const {inventory}=createCharacterState({starter:false});
  assert.equal(inventory.freeSlots(),72);inventory.add('health_small',1);
  while(inventory.freeSlots())inventory.add('iron_cap');
  const d=new LootDelivery('d',[{id:'health_small',quantity:1}],20000);
  assert.equal(d.process(inventory,0).awarded.length,1);assert.equal(inventory.freeSlots(),0);
  const e=new LootDelivery('e',loot,20000);
  assert.equal(e.process(inventory,0).changed,false);
  assert.ok(inventory.remove(0,1).ok);assert.equal(inventory.freeSlots(),1);
  assert.equal(e.process(inventory,20000).lost.length,1);assert.equal(inventory.freeSlots(),1);
  assert.equal(e.process(inventory,20001).changed,false);
});
test('Kolory rzadkości i autozamykanie: zwykły/unikat tak, epik/legenda/głosowanie/brak miejsca nie',()=>{
  const v={awarded:sampleLoot('unique'),pending:[],lost:[]};
  assert.equal(autoCloseLoot(v,true),true);assert.equal(autoCloseLoot(v,false),false);
  assert.equal(autoCloseLoot({...v,awarded:sampleLoot('all')},true),false);
  assert.equal(autoCloseLoot({...v,pending:loot},true),false);
  assert.equal(autoCloseLoot({...v,lost:loot},true),false);
  assert.equal(autoCloseLoot({...v,voting:true},true),false);
  assert.equal(highestRarity(sampleLoot('all')),'legendary');
  const line=combatLogLines({type:'system',effect:'loot',itemId:'wood_shield',quantity:1})[0];
  assert.equal(line.parts[0].text,'Zdobyto: ');assert.equal(line.parts[1].color,RARITIES.unique.text);
  assert.equal(RARITIES.unique.name,'Unikatowy');
});
test('Klasyfikacja i etykiety: zwykły bez rangi, grupa tylko gdy jest, Władca oraz Widmo z głosowaniem',()=>{
  assert.deepEqual(monsterLabels('normal',false),[]);
  assert.deepEqual(monsterLabels('alpha',true).map(l=>l.text),['Alfa','W grupie']);
  assert.deepEqual(monsterLabels('lord',false).map(l=>l.text),['Władca']);
  assert.equal(monsterRank('phantom').vote,true);assert.equal(monsterRank('alpha').vote,false);
  assert.notEqual(monsterRank('lord').color,monsterRank('phantom').color);
});
test('Klient wskazuje tylko slot do wyrzucenia/zniszczenia lub identyfikator przedmiotu na ziemi',()=>{
  const base={type:'inventory',requestId:1,version:2,action:'drop',page:0,index:1};
  assert.deepEqual(parseCommand(JSON.stringify({...base,quantity:999,id:'wood_charm',x:200})),base);
  assert.equal(parseCommand(JSON.stringify({...base,action:'destroy',page:2})),null);
  assert.equal(parseCommand(JSON.stringify({...base,action:'pickup',dropId:'fake'})),null);
});

test('Okno łupów: najwyższa rzadkość nadaje poświatę, brak miejsca blokuje zamknięcie i nie blokuje paneli bocznych',async()=>{
  const {default:LootPanel}=await import('../src/ui/LootPanel.js');
  const previous=globalThis.document;
  const element=tag=>({tag,style:{},children:[],textContent:'',append(...els){this.children.push(...els);},
    replaceChildren(...els){this.children=els;},setAttribute(){},addEventListener(){},remove(){}});
  globalThis.document={createElement:element};
  try{
    const root=element('root'),scene={events:{once(){}},cameras:{main:{x:200,y:0,width:880,height:600}},
      combatPanel:{arena:{x:180,y:35,width:680,height:400}},game:{canvas:{focus(){}}}};
    const panel=new LootPanel(scene,root);
    panel.setView({id:'abc',awarded:sampleLoot('all'),pending:[],lost:[],remainingMs:0});
    assert.equal(panel.el.style.display,'block');assert.ok(panel.el.style.boxShadow.includes('inset'));
    assert.equal(panel.el.style.left,'720px');assert.equal(panel.el.style.width,'340px');
    panel.dismiss();assert.equal(panel.el.style.display,'none');
    panel.setView({id:'def',awarded:[],pending:loot,lost:[],remainingMs:20000});
    assert.equal(panel.blocking,true);panel.dismiss();assert.equal(panel.el.style.display,'block');
    assert.match(panel.timer.textContent,/Brak miejsca w torbach/);
    const deadline=panel.deadline;
    panel.setView({id:'def',awarded:[],pending:loot,lost:[],remainingMs:20000});
    assert.equal(panel.deadline,deadline);
    panel.setView({id:'def',awarded:[],pending:[],lost:loot,remainingMs:0});
    assert.equal(panel.blocking,false);panel.dismiss();assert.equal(panel.el.style.display,'none');
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});

test('Tło całego okna ma odcień najwyższej własnej rangi, podczas głosowania pokazuje najwyższą stawkę',async()=>{
  const {lootWindowRarity,LOOT_SURFACES}=await import('../src/ui/LootPanel.js');
  const ranks=['common','unique','epic','legendary'];
  assert.equal(new Set(ranks.map(r=>LOOT_SURFACES[r].background)).size,4);
  for(const rarity of ranks){
    assert.equal(lootWindowRarity({awarded:sampleLoot(rarity)}),rarity);
    assert.ok(LOOT_SURFACES[rarity].background.includes('#'));
  }
  assert.equal(lootWindowRarity({awarded:sampleLoot('all')}),'legendary');
  assert.equal(lootWindowRarity({awarded:sampleLoot('common'),notWon:sampleLoot('legendary')}),'common');
  assert.equal(lootWindowRarity({awarded:[],pending:sampleLoot('epic')}),'epic');
  assert.equal(lootWindowRarity({voting:true,entries:sampleLoot('all')}),'legendary');
});

test('Panel animuje poświaty stosownie do rangi, pokazuje wybór i zatwierdzenie',async()=>{
  const {default:LootPanel,LOOT_SURFACES}=await import('../src/ui/LootPanel.js');
  const previous=globalThis.document;
  const element=tag=>({tag,style:{},children:[],textContent:'',handlers:{},attributes:{},
    append(...els){this.children.push(...els);},replaceChildren(...els){this.children=els;},
    setAttribute(k,v){this.attributes[k]=v;},addEventListener(ev,fn){this.handlers[ev]=fn;},remove(){}});
  const walk=el=>[el,...el.children.flatMap(walk)];
  globalThis.document={createElement:element};
  try{
    const panel=new LootPanel({events:{once(){}},cameras:{main:{x:200,y:0,width:880,height:600}}},element('root'));
    const entries=sampleLoot('all').map((e,index)=>({...e,index,choice:null}));
    for(const rarity of ['common','unique','epic','legendary']){
      panel.setView({id:rarity,awarded:sampleLoot(rarity),pending:[],lost:[],remainingMs:0});
      assert.equal(panel.el.style.background,LOOT_SURFACES[rarity].background);
      if(rarity==='epic')assert.match(panel.el.style.animation,/epic-pulse/);
      else if(rarity==='legendary'){
        assert.match(panel.el.style.animation,/gold-opening.*gold-pulse/);
        assert.match(panel.el.style.boxShadow,/inset.*inset/);
      }else assert.equal(panel.el.style.animation,'none');
    }
    assert.match(panel.effectsStyle.textContent,/prefers-reduced-motion: reduce/);
    const view={id:'vote',voting:true,entries,remainingMs:20000,confirmed:false,confirmedCount:4,eligibleCount:6};
    const votes=[];panel.vote=(index,wants)=>votes.push({index,wants});
    panel.setView(view);
    assert.equal(panel.el.style.background,LOOT_SURFACES.legendary.background);
    const yes=walk(panel.el).find(e=>e.tag==='button'&&e.textContent==='✓ CHCĘ');
    const no=walk(panel.el).find(e=>e.tag==='button'&&e.textContent==='✕ NIE CHCĘ');
    assert.equal(yes.style.background,'#3b693c');assert.equal(no.style.background,'#843c37');
    yes.handlers.click();no.handlers.click();
    assert.deepEqual(votes,[{index:0,wants:true},{index:0,wants:false}]);
    const animation=panel.el.style.animation,deadline=panel.deadline;
    let animationWrites=0;
    Object.defineProperty(panel.el.style,'animation',{get:()=>animation,set(){animationWrites++;}});
    const chosen={...view,entries:entries.map((e,i)=>({...e,choice:i===0?true:i===1?false:null}))};
    panel.setView(chosen);
    assert.equal(animationWrites,0);assert.equal(panel.deadline,deadline);
    const buttons=()=>walk(panel.el).filter(e=>e.tag==='button');
    assert.equal(buttons().filter(e=>e.attributes['aria-pressed']==='true').length,2);
    assert.equal(buttons().filter(e=>e.textContent==='✓ CHCĘ').length,4);
    assert.equal(buttons().filter(e=>e.textContent==='✕ NIE CHCĘ').length,4);
    buttons().find(e=>e.textContent==='✓ CHCĘ'&&e.attributes['aria-pressed']==='true').handlers.click();
    assert.deepEqual(votes.at(-1),{index:0,wants:true});
    let confirmations=0;panel.confirmVote=()=>confirmations++;
    buttons().find(e=>e.textContent==='ZATWIERDŹ WYBÓR').handlers.click();
    assert.equal(confirmations,1);
    panel.setView({...chosen,confirmed:true,confirmedCount:5});
    assert.equal(buttons().length,0);
    assert.ok(walk(panel.el).some(e=>e.textContent==='Oczekiwanie na pozostałych graczy (5/6)'));
    assert.ok(walk(panel.el).some(e=>e.tag==='strong'&&e.textContent==='✓ CHCĘ'&&e.style.background==='#3b693c'));
    assert.ok(walk(panel.el).some(e=>e.tag==='strong'&&e.textContent==='✕ NIE CHCĘ'&&e.style.background==='#843c37'));
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
