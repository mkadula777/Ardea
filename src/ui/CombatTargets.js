// Jedynie podgląd. Każda dostępność opiera się na silniku walki albo
// jego migawce z serwera, a nie odległości między narysowanymi sprite'ami.
const state=(aura=null,clickable=false,hint='',chosen=false)=>({aura,clickable,hint,chosen});
const RANGE='Cel niedostępny – musisz podejść.';
// Jeżeli wymuszone cele wypełniają cały limit (np. prowokacja rangi 1),
// pozostałe kandydatury z planu nie są faktycznie dostępne.
const canPick=(plan,id)=>Boolean(plan?.candidates.includes(id)&&
  (plan.required>plan.forced.length||plan.forced.includes(id)));
export function combatTargetState(fight,id,{selectedSkill=null,selection=null}={}){
  if(!fight?.isAlive(id))return state(null,false,'Cel pokonany.');
  if(fight.result||fight.auto||!fight.isAlive('player'))return state();
  const enemy=fight.teams.monster.includes(id),provoker=fight.provoker('player');
  const current=fight.getTarget('player');
  const skillId=selection?.skillId??selectedSkill;
  const skill=skillId?fight.getSkill('player',skillId):null;
  // Leczenie/tarcza nie są wrogimi atakami. Prowokacja wymusza
  // przeciwnika tylko w przypadku wrogich akcji, zgodnie z targetPlan.
  const allySkill=skill?.kind==='heal'||skill?.kind==='shield';
  const unavailableResource=skill&&(fight.actor('player').resources[skill.resource]?.current??0)<skill.cost;
  const lack=unavailableResource?'Masz za mało '+(skill.resource==='mana'?'many.':'energii.'):'';
  if(selection){
    const chosen=selection.selected.includes(id),forced=selection.plan.forced.includes(id);
    if(canPick(selection.plan,id))return state(chosen?'selected':'available',!forced,
      forced?'Cel wymuszony – prowokacja.':chosen?'Wybrany cel.':'Dostępny cel umiejętności.',chosen);
    if(provoker&&enemy&&id!==provoker&&!allySkill)return state(null,false,'Prowokacja wymusza inny cel.');
    if(skill?.kind==='attack'&&enemy&&!fight.canReach('player',id))return state(null,false,RANGE);
    return state(null,false,'Cel niedostępny dla tej umiejętności.');
  }
  if(skillId&&!skill)return state(null,false,'Nie rozwinięto umiejętności.');
  if(skill?.kind==='recover')return state(); // zasób odnawiany na sobie, bez wyboru celu
  // Cel zwykłego ciosu / pojedynczej umiejętności ofensywnej można
  // wskazać nawet poza zasięgiem – przycisk PODEJDŹ zużywa ruch jak wcześniej.
  if(!skill||(skill.kind==='attack'&&!skill.area)){
    if(!enemy)return state();
    const chosen=current===id;
    if(provoker&&id!==provoker)return state(null,false,'Prowokacja wymusza inny cel.');
    if(!fight.canReach('player',id))return state(null,true,
      skill?RANGE+' Odznacz umiejętność, aby podejść.':RANGE,chosen);
    if(lack)return state(null,true,lack,chosen);
    return state(chosen?'selected':'available',true,chosen?'Wybrany cel.':'Dostępny cel.',chosen);
  }
  const plan=fight.targetPlan?.('player',skillId);
  // W tym momencie poprzedni workflow nadal jest taki sam:
  // ATAKUJ rozpoczyna wybór, jeżeli plan wymaga wskazania celów.
  if(canPick(plan,id)){
    if(lack)return state(null,false,lack);
    if(plan.forced.includes(id))return state('selected',false,'Cel wymuszony – prowokacja.',true);
    return state('available',false,plan.select?'Dostępny cel – wybór po ATAKUJ.':'Dostępny cel umiejętności.');
  }
  if(enemy&&provoker&&id!==provoker&&!allySkill)return state(null,false,'Prowokacja wymusza inny cel.');
  if(allySkill&&!enemy&&skill.kind==='heal'&&fight.actor(id).resources.hp.current>=fight.actor(id).resources.hp.max)
    return state(null,false,'Sojusznik ma pełne HP.');
  if(enemy&&skill.kind==='attack'&&!fight.canReach('player',id))return state(null,false,RANGE);
  // Nie podpowiadamy błędnie „podejdź” dla prowokacji, która ignoruje
  // zasięg zwykłego ataku, i której plan ustala silnik.
  return state(null,false,(allySkill===enemy)?'Cel niedostępny dla tej umiejętności.':'');
}
