import {percentAsHP, publicHPPercent} from '../combat/CombatVisibility.js';
// Interfejs odczytu dla istniejącego CombatPanel. Nie losuje, nie zadaje
// obrażeń i nie przyznaje EXP. Każdy stan pochodzi z serwera.
export default class OnlineFightView{
  constructor(state){
    const {id,turn,turns,auto,result,group,pvp,fallen,canGroupAuto,turnTimeMs,actors,formations,modes,approaches,usedRecovery,stunned,
      playerTarget,playerProvoker,playerCanReach,playerReachableTargets,playerSkillPlans,skills,skillReasons,log}=state;
    Object.assign(this,{id,turn,turns,auto,result,group,pvp,fallen,canGroupAuto,turnTimeMs,actors,formations,modes,approaches,usedRecovery,
      stunned,playerTarget,playerProvoker,playerCanReach,playerReachableTargets,playerSkillPlans,skills,skillReasons,log});
    this.teams={player:formations.player.map(f=>f.id),monster:formations.monster.map(f=>f.id)};
  }
  formation(team){return this.formations[team]??[];}
  actor(id){return this.actors[id];}
  stats(id){return id==='player'?this.actor(id)?.combatStats??null:null;}
  hpView(id){
    const actor=this.actor(id);
    if(this.teams.monster.includes(id)){
      // Zgodność z dawną migawką podczas aktualizacji klienta.
      // Prywatność danych wymaga nowej wersji serwera.
      return percentAsHP(actor?.hpPercent??publicHPPercent(actor?.resources?.hp));
    }
    return actor?.resources?.hp;
  }
  mode(id){return this.modes[id];}
  isAlive(id){return (this.hpView(id)?.current??0)>0;}
  isStunned(id){return Boolean(this.stunned[id]);}
  getTarget(id){return id==='player'?this.playerTarget:null;}
  provoker(id){return id==='player'?this.playerProvoker:null;}
  canReach(id,target){return id==='player'&&(Array.isArray(this.playerReachableTargets)?
    this.playerReachableTargets.includes(target):target===this.playerTarget&&this.playerCanReach);}
  targetPlan(id,skill){return id==='player'?this.playerSkillPlans?.[skill]??null:null;}
  getSkill(id,skill){return id==='player'?this.skills[skill]??null:null;}
  skillReason(id,skill){return id==='player'?this.skillReasons[skill]??'Nie rozwinięto umiejętności.':'Poczekaj na swój ruch.';}
  canUseSkill(id,skill){return Boolean(this.getSkill(id,skill))&&!this.skillReason(id,skill);}
  // W tym etapie jest tylko jeden przeciwnik – podgląd celów nie zmienia serwera.
  selectTarget(id,target){return !this.result&&id==='player'&&target===this.playerTarget&&this.isAlive(target);}
}
