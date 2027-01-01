// Stałe identyfikatory mechaniki, nazwy do zmiany bez migracji potworów.
export const MONSTER_RANKS=Object.freeze({
  normal:{name:'',color:'#e4dfd3',vote:false},
  alpha:{name:'Alfa',color:'#91c5a6',vote:false},
  lord:{name:'Władca',color:'#e8a65b',vote:true},
  phantom:{name:'Widmo',color:'#bf9aee',vote:true}
});
export function monsterRank(type){return MONSTER_RANKS[type]??MONSTER_RANKS.normal;}
export function monsterLabels(type,grouped){
  return [monsterRank(type).name?{text:monsterRank(type).name,color:monsterRank(type).color}:null,
    grouped?{text:'W grupie',color:'#d4d0c8'}:null].filter(Boolean);
}
