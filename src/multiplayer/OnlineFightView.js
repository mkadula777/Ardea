// Interfejs odczytu dla istniejącego CombatPanel. Nie losuje, nie zadaje
// obrażeń i nie przyznaje EXP. Każdy stan pochodzi z serwera.
export default class OnlineFightView{
  constructor(state){
    const {id,turn,turns,auto,result,actors,formations,modes,approaches,usedRecovery,stunned,
      playerTarget,playerProvoker,playerCanReach,skills,skillReasons,log}=state;
    Object.assign(this,{id,turn,turns,auto,result,actors,formations,modes,approaches,usedRecovery,
      stunned,playerTarget,playerProvoker,playerCanReach,skills,skillReasons,log});
    this.teams={player:formations.player.map(f=>f.id),monster:formations.monster.map(f=>f.id)};
  }
  formation(team){return this.formations[team]??[];}
  actor(id){return this.actors[id];}
  mode(id){return this.modes[id];}
  isAlive(id){return (this.actor(id)?.resources.hp.current??0)>0;}
  isStunned(id){return Boolean(this.stunned[id]);}
  getTarget(id){return id==='player'?this.playerTarget:null;}
  provoker(id){return id==='player'?this.playerProvoker:null;}
  canReach(id,target){return id==='player'&&target===this.playerTarget&&this.playerCanReach;}
  getSkill(id,skill){return id==='player'?this.skills[skill]??null:null;}
  skillReason(id,skill){return id==='player'?this.skillReasons[skill]??'Nie rozwinięto umiejętności.':'Poczekaj na swój ruch.';}
  canUseSkill(id,skill){return Boolean(this.getSkill(id,skill))&&!this.skillReason(id,skill);}
  // W tym etapie jest tylko jeden przeciwnik – podgląd celów nie zmienia serwera.
  selectTarget(id,target){return !this.result&&id==='player'&&target===this.playerTarget&&this.isAlive(target);}
}
