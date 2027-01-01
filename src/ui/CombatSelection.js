// Wyłącznie lokalny wybór UI. Silnik i serwer nadal rozstrzygają,
// czy wybrana akcja jest legalna. Brak zasobu nigdy nie zmienia jej na zwykły atak.
export function skillAvailability(fight,id){
  const skill=fight?.getSkill('player',id);
  if(!skill)return {learned:false,selectable:false,usable:false,reason:'Nie rozwinięto umiejętności.'};
  const resource=fight.actor('player').resources[skill.resource];
  const lack=(resource?.current??0)<(skill.cost??0);
  const localReason=lack?'Masz za mało '+(skill.resource==='mana'?'many.':'energii.'):
    fight.result?'Walka zakończona.':fight.auto?'Wyłącz szybką walkę.':
    !resource||resource.max<=0?'Brak zasobu.':
    skill.kind==='recover'&&fight.usedRecovery.player?'Odnowa została już użyta.':
    skill.kind==='recover'&&resource.current===resource.max?'Zasób jest pełny.':'';
  const reason=localReason||fight.skillReason('player',id);
  const usable=!reason&&fight.canUseSkill('player',id);
  // W oczekiwaniu na swoją turę można przygotować poznaną umiejętność,
  // jeśli zasób wystarcza. Nie oznacza to możliwości wydania ataku.
  const selectable=usable||(!localReason&&fight.turn!=='player');
  return {learned:true,selectable,usable,reason,skill};
}
export function toggleCombatSkill(fight,selected,id){
  if(!fight||fight.result||fight.auto)return selected;
  if(selected===id)return null;
  return skillAvailability(fight,id).selectable?id:selected;
}
export function combatAttackChoice(fight,selected){
  if(!fight||fight.result||fight.auto||fight.turn!=='player'||fight.isStunned('player'))
    return {enabled:false,skillId:null};
  return {enabled:selected?skillAvailability(fight,selected).usable:true,skillId:selected??null};
}
