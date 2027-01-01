// Tylko do odczytu: własne statystyki bojowe uczestnika, bez EQ,
// konta, prywatnego zestawu umiejętności ani innych danych postaci.
const number=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const bounded=(v,max)=>Math.max(0,Math.min(max,number(v)));
const attackRange=(stats,type)=>{
  const base=Math.max(0,number(stats[type+'Damage']));
  const min=Math.max(0,Math.floor(number(stats[type+'DamageMin'],base*.8)));
  const max=Math.max(min,Math.ceil(number(stats[type+'DamageMax'],base*1.2)));
  return [min,max];
};

export function combatStatsView(fight,id){
  const stats=fight.stats?.(id);
  if(!stats)return null;
  const [physicalDamageMin,physicalDamageMax]=attackRange(stats,'physical');
  const [magicDamageMin,magicDamageMax]=attackRange(stats,'magic');
  return {
    physicalDamageMin,physicalDamageMax,magicDamageMin,magicDamageMax,
    attackSpeed:Math.max(.1,number(fight.speed?.(id),number(stats.attackSpeed,1))),
    armor:Math.max(0,number(stats.armor)),
    magicResistance:Math.max(0,number(stats.magicResistance)),
    dodge:bounded(stats.dodge,50),block:bounded(stats.block,40),
    physicalCriticalChance:bounded(stats.physicalCriticalChance??stats.criticalChance,50),
    magicCriticalChance:bounded(stats.magicCriticalChance??stats.criticalChance,50),
    poisonDamage:Math.max(0,number(stats.poisonDamage))
  };
}

const fmt=v=>String(Math.round(v*100)/100).replace('.',',');
const range=(min,max)=>min===max?fmt(min):fmt(min)+'–'+fmt(max);
export function combatStatsLines(stats){
  if(!stats)return [];
  const lines=[
    'Atak fiz.: '+range(stats.physicalDamageMin,stats.physicalDamageMax)+' · mag.: '+range(stats.magicDamageMin,stats.magicDamageMax),
    'Panc. fiz./mag.: '+fmt(stats.armor)+' / '+fmt(stats.magicResistance),
    'SA: '+fmt(stats.attackSpeed)+' · Unik: '+fmt(stats.dodge)+'%',
    'Blok: '+fmt(stats.block)+'% · Kryt. fiz./mag.: '+fmt(stats.physicalCriticalChance)+'% / '+fmt(stats.magicCriticalChance)+'%'
  ];
  if(stats.poisonDamage>0)lines.push('Trucizna: '+fmt(stats.poisonDamage));
  return lines;
}
