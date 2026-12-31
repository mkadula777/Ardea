// Jedyny katalog przedmiotów. Ikonka 32x32, statystyki i wymagania
// są niezależne od fizycznej kopii danego przedmiotu w torbie.
export const RARITIES = Object.freeze({
  common: {name:'Pospolity', short:'pospol', bg:'#666a6e', border:'#95999d', text:'#d0d3d5', lightText:'#42484d'},
  unique: {name:'Unikalny', short:'uni', bg:'#4c8247', border:'#89bd80', text:'#b1e2aa', lightText:'#1b351a'},
  epic: {name:'Epicki', short:'epik', bg:'#694093', border:'#ba91dc', text:'#dac0f5', lightText:'#351541'},
  legendary: {name:'Legendarny', short:'lega', bg:'#bb7431', border:'#edb16f', text:'#ffd39b', lightText:'#502b0d'}
});
// Kategorie używane później przez umiejętności; rodzina broni jest niezależna.
export const WEAPON_CATEGORIES = Object.freeze({
  oneHanded:'Jednoręczna (1H)',twoHanded:'Dwuręczna (2H)',ranged:'Dystansowa'
});
// Zachowanie dotychczasowych kluczy danych postaci: prawa ręka jest bronią
// główną, ale w widoku panelu wyświetlamy ją po lewej stronie zbroi.
export const MAIN_WEAPON_SLOT='weaponRight', SUPPORT_SLOT='weaponLeft';

export function supportCompatible(main,support){
  if(!support||!main)return true;
  if(main.weaponCategory==='twoHanded'||(main.twoHanded&&!main.weaponCategory))return false;
  if(main.weaponCategory==='ranged')return support.offhandKind==='ammo'&&
    Boolean(main.ammoType)&&support.ammoType===main.ammoType;
  return support.offhandKind!=='ammo';
}
export const SLOT_NAMES = Object.freeze({
  helmet:'Hełm',necklace:'Naszyjnik',ring:'Pierścień',armor:'Zbroja',
  boots:'Buty',weaponLeft:'Wyposażenie pomocnicze',weaponRight:'Broń główna',blessing:'Błogosławieństwo'
});
export const STAT_LABELS = Object.freeze({
  armor:'Pancerz',magicResistance:'Pancerz magiczny',physicalDamage:'Obrażenia fizyczne',
  magicDamage:'Obrażenia magiczne',attackSpeed:'Szybkość ataku',hp:'Punkty życia',
  mana:'Mana',energy:'Energia',strength:'Siła',dexterity:'Zręczność',
  intelligence:'Inteligencja',dodge:'Unik',criticalChance:'Cios krytyczny',
  criticalMultiplier:'Moc ciosu krytycznego',block:'Blok',poisonDamage:'Obrażenia od trucizny',
  physicalCriticalChance:'Krytyk fizyczny',magicCriticalChance:'Krytyk magiczny',
  physicalCriticalMultiplier:'Moc krytyka fizycznego',magicCriticalMultiplier:'Moc krytyka magicznego'
});
export function statValue(key,value){
  let n=/criticalMultiplier$/i.test(key)?value*100:value;
  const suffix=key==='dodge'||key==='block'||/critical(Chance|Multiplier)$/i.test(key)?'%':'';
  return (n>0?'+':'')+Number(n.toFixed(2)).toLocaleString('pl-PL')+suffix;
}
const item=(id,name,type,path,opts={})=>Object.freeze({
  id,name,type,texture:'item_'+id,asset:'/assets/items/'+path+'.png',
  rarity:'common',level:1,professions:null,value:1,stackMax:1,bonuses:{},
  ...opts
});
const warrior=['wojownik'],tank=['wojownik','paladyn'],archer=['lucznik'],mage=['mag'],assassin=['skrytobojca'];
// Wartości POGŁĄDOWE. Trzy przedmioty demonstrują wyższe rangi UI,
// ale nie stanowią docelowych łupów ani balansu ekonomii.
const defs=[
  item('iron_cap','Wysłużony hełm','Hełm','armor/iron_cap',{slot:'helmet',bonuses:{armor:2},value:9}),
  item('leather_vest','Skórzana kamizelka','Zbroja','armor/leather_vest',{slot:'armor',bonuses:{armor:3,hp:8},value:12}),
  item('hide_boots','Buty z surowej skóry','Buty','armor/hide_boots',{slot:'boots',bonuses:{armor:1,dodge:1},value:7}),
  item('wood_shield','Tarcza wiejskiej straży','Tarcza','armor/wood_shield',{slot:'weaponLeft',offhandKind:'shield',rarity:'unique',professions:tank,bonuses:{armor:3,magicResistance:1,block:5},value:18}),
  item('iron_sword','Krótki miecz','Miecz','weapons/iron_sword',{slot:'weaponRight',weaponCategory:'oneHanded',weaponFamily:'sword',professions:tank,bonuses:{physicalDamage:4},value:10}),
  item('hunting_bow','Łuk myśliwski','Łuk','weapons/hunting_bow',{slot:'weaponRight',weaponCategory:'ranged',weaponFamily:'bow',ammoType:'arrow',professions:archer,bonuses:{physicalDamage:4,attackSpeed:.04},value:10}),
  item('novice_wand','Różdżka ucznia','Różdżka','weapons/novice_wand',{slot:'weaponRight',weaponCategory:'oneHanded',weaponFamily:'wand',professions:mage,bonuses:{magicDamage:4,mana:5},value:10}),
  item('iron_dagger','Żelazny nóż','Sztylet','weapons/iron_dagger',{slot:'weaponRight',weaponCategory:'oneHanded',weaponFamily:'dagger',professions:assassin,bonuses:{physicalDamage:2,attackSpeed:.06},value:8}),
  item('bronze_ring','Miedziana obrączka','Pierścień','jewelry/bronze_ring',{slot:'ring',bonuses:{criticalChance:1},value:6}),
  item('wood_pendant','Talizman wędrowca','Naszyjnik','jewelry/wood_pendant',{slot:'necklace',rarity:'epic',bonuses:{hp:6,mana:4,energy:5,magicResistance:1},value:25}),
  item('cloudy_orb','Mętna kula','Orb','weapons/cloudy_orb',{slot:'weaponLeft',offhandKind:'orb',professions:mage,bonuses:{magicDamage:2,mana:6},value:8}),
  item('wood_charm','Znak pierwszej warty','Błogosławieństwo','blessings/wood_charm',{slot:'blessing',rarity:'legendary',bonuses:{hp:10,strength:1,dodge:1},value:40,description:'Znak podarowany niegdyś młodym strażnikom, którzy po raz pierwszy ruszali poza bramy osady.'}),
  item('health_small','Mała mikstura życia','Mikstura','potions/health_small',{heal:30,stackMax:99,value:3}),
  item('health_large','Mikstura życia','Mikstura','potions/health_large',{heal:75,stackMax:99,value:7}),
  item('hatchet','Stary topór','Topór','weapons/hatchet',{slot:'weaponRight',weaponCategory:'twoHanded',weaponFamily:'axe',level:3,professions:warrior,bonuses:{physicalDamage:5,strength:1},value:14}),
  item('wood_club','Drewniana pałka','Maczuga','weapons/wood_club',{slot:'weaponRight',weaponCategory:'oneHanded',weaponFamily:'club',professions:tank,bonuses:{physicalDamage:3},value:5})
];
export const ITEMS=Object.freeze(Object.fromEntries(defs.map(d=>[d.id,d])));
export const ITEM_LIST=Object.freeze(defs);
export const itemDefinition=entry=>ITEMS[typeof entry==='string'?entry:entry?.id]??null;
export const STARTER_ITEMS=Object.freeze(ITEM_LIST.map(d=>({id:d.id,quantity:d.id==='health_small'?8:d.id==='health_large'?3:1})));
export const PROFESSION_NAMES={wojownik:'Wojownik',paladyn:'Paladyn',lucznik:'Łucznik',mag:'Mag',skrytobojca:'Skrytobójca'};
export function requirementError(character,def){
  if(!def)return 'Nieznany przedmiot.';
  if(character.level<def.level)return 'Wymagany poziom: '+def.level+'.';
  if(def.professions&&!def.professions.includes(character.profession))
    return 'Wymagana profesja: '+def.professions.map(p=>PROFESSION_NAMES[p]??p).join(', ')+'.';
  return '';
}
