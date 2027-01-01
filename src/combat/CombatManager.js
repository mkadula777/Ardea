import Phaser from 'phaser';
import PlayerStats from '../player/PlayerStats.js';
import { WOLF_SPAWN } from '../world/WorldEntities.js';
import CombatPanel from '../ui/CombatPanel.js';

import { GroupFight, TurnFight } from './CombatEngine.js';
import { createTestEnemies, createTestAllies, testGroupSize, testAlliesSize } from './TestGroup.js';
import { turnWindow, selectionWindow, addSelection } from './TurnClock.js';
import { sampleLoot } from '../ui/LootPanel.js';
import { runAutoBatch } from './AutoFight.js';
export { TurnFight } from './CombatEngine.js';

// Integracja silnika walki z aktualną sceną mapy.
const CombatManager = {
  graczBliskoPotwora(potwor) {
    if (!potwor?.aktywny || !potwor.obiekt?.body?.enable ||
        this.currentMapKey !== 'mapa001') return false;
    const p = this.player.body.center;
    const m = potwor.obiekt.body.center;
    if (Math.hypot(p.x - m.x, p.y - m.y) > 76) return false;
    const line = new Phaser.Geom.Line(p.x, p.y, m.x, m.y);
    return !(this.obstacleRects || []).some(r =>
      Phaser.Geom.Intersects.LineToRectangle(line,
        new Phaser.Geom.Rectangle(r.x, r.y, r.width, r.height))
    );
  },

  podejdzDoPotwora(potwor) {
    if (this.combatPanel || this.lootPanel?.blocking || !potwor?.aktywny || !potwor.obiekt?.body?.enable) return;
    this.sterowanieReczne = false;
    this.zatrzymajRuch();
    this.celPotwora = null;
    if (this.graczBliskoPotwora(potwor)) {
      this.rozpocznijWalke(potwor);
      return;
    }
    this.ustawCel(potwor.obiekt.x, potwor.obiekt.y);
    if (this.path.length) this.celPotwora = potwor;
  },

  sprawdzPodejscieDoPotwora() {
    if (!this.celPotwora || this.path.length) return;
    const potwor = this.celPotwora;
    this.celPotwora = null;
    if (this.graczBliskoPotwora(potwor)) this.rozpocznijWalke(potwor);
    else console.log('Nie można podejść do potwora.');
  },

  rozpocznijWalke(potwor) {
    if (this.combatPanel || this.lootPanel?.blocking || !this.graczBliskoPotwora(potwor) ||
        !PlayerStats.isAlive(this.postacGracza)) return;
    this.zatrzymajRuch();
    this.celPotwora = null;
    this.sterowanieReczne = false;
    const params=new URLSearchParams(window.location.search);
    this.lootPanel?.setView(null);
    const groupSize=testGroupSize(params,this.skillTestLevel);
    if(groupSize){
      const meleeOnly=params.get('testMelee')==='1';
      const options={meleeOnly};
      this.combat=new GroupFight([this.postacGracza,...createTestAllies(this.skillTestLevel,testAlliesSize(params,groupSize),options)],
        createTestEnemies(this.skillTestLevel,groupSize,options));
      this.combat.testGroup=true;
      if(potwor.type&&potwor.type!=='normal')this.combat.actor('monster').type=potwor.type;
      // Tryb stresowy tylko dla dewelopera: podgląd pełnej areny po podejściu.
      if(meleeOnly&&params.get('testAdvanced')==='1'){
        for(const id of this.combat.tieOrder)if(this.combat.mode(id).range==='melee')this.combat.approaches[id]=1;
      }
    }else this.combat=new TurnFight(this.postacGracza,potwor);
    this.combatWorldMonster=potwor;
    this.combatStepAt = this.time.now;
    this.combatWindow=turnWindow(this.combatStepAt);
    this.combatSelection=null;
    this.combatReward = 0;
    this.autoPaintAt = 0;
    this.autoResume = null;
    this.combatPanel = new CombatPanel(this);
    this.combatPanel.renderFight(this.combat, this.combatReward);
  },

  atakGracza(skillId=null){
    if(this.multiplayerMode)return this.onlineScene?.attack(skillId);
    const fight=this.combat,now=this.time.now;
    if(!fight||fight.auto||fight.turn!=='player'||now<this.combatStepAt||this.combatSelection||
      now>=this.combatWindow.deadline||fight.isStunned('player'))return;
    if(!skillId){this.wykonajTureWalki('player');return;}
    if(!fight.canUseSkill('player',skillId))return;
    const plan=fight.targetPlan('player',skillId);
    if(plan.select){
      this.combatSelection=selectionWindow(now,this.combatWindow,plan,skillId);
      this.combatPanel.renderFight(fight,this.combatReward);
    }else this.wykonajTureWalki('player',skillId,false,fight.fillTargets(plan));
  },

  wybierzCelUmiejetnosci(id){
    const selection=this.combatSelection;
    if(!selection||this.time.now>=selection.deadline)return false;
    if(!addSelection(selection,id))return false;
    if(selection.selected.length===selection.plan.required)this.zatwierdzCeleUmiejetnosci();
    else this.combatPanel.renderFight(this.combat,this.combatReward);
    return true;
  },

  zatwierdzCeleUmiejetnosci(){
    if(this.multiplayerMode)return this.onlineScene?.confirmTargets();
    const selection=this.combatSelection,fight=this.combat;
    if(!selection||!fight)return;
    this.combatSelection=null;
    const targets=fight.fillTargets(selection.plan,selection.selected);
    if(!this.wykonajTureWalki('player',selection.skillId,false,targets))
      this.wykonajTureWalki('player');
  },

  przelaczAutomatWalki() {
    if(this.multiplayerMode)return this.onlineScene?.toggleAuto();
    const fight=this.combat;
    if (!fight || fight.result || this.combatSelection) return;
    const now=this.time.now;
    if(!fight.auto){
      // Zapamiętujemy ręczny zegar, by samym szybkim WŁ./WYŁ. nie
      // przedłużyć tej samej tury, jeżeli automat jeszcze nic nie zrobił.
      this.autoResume={turns:fight.turns,stepAt:this.combatStepAt,window:this.combatWindow};
      fight.auto=true;
      this.combatStepAt=now;
      this.autoPaintAt=now+200;
    }else{
      fight.auto=false;
      const previous=this.autoResume;
      if(previous&&fight.turns===previous.turns){
        this.combatStepAt=previous.stepAt;
        this.combatWindow=previous.window;
      }else{
        this.combatStepAt=now;
        this.combatWindow=turnWindow(now);
      }
      this.autoResume=null;
      this.odswiezPanelPostaci();
    }
    this.combatPanel.renderFight(fight,this.combatReward);
  },

  // Niezależnie od trybu rozliczamy wynik dokładnie raz.
  rozliczWynikWalki(fight) {
    if(!fight?.result||fight.resultReported)return;
    fight.resultReported=true;
    if (fight.result === 'win') {
      if(fight.testGroup){
        this.combatReward=0;
        fight.log.push({type:'system',text:'Zwycięstwo testowe — bez EXP i łupów produkcyjnych.'});
      }else{
        this.combatReward=fight.actor('monster').experience;
        PlayerStats.addExperience(this.postacGracza,this.combatReward);
        this.usmiercPotwora(this.combatWorldMonster);
        fight.log.push({type:'system',text:'Zwycięstwo! +'+this.combatReward+' EXP'});
      }
      const sample=import.meta.env?.DEV?sampleLoot(new URLSearchParams(window.location.search).get('testLoot')):[];
      if(sample.length||!fight.testGroup)this.lootPanel?.startLocal(fight,{
        sample,rank:this.combatWorldMonster?.type??'normal',participants:fight.teams.player});

    } else if (fight.result === 'loss') {
      fight.log.push({type:'system',text:fight.testGroup?'Porażka testowa — zakończ walkę.':'Porażka — odrodzenie w bazie.'});
    }
  },

  wykonajTureWalki(side, skillId = null, automatic = false, targets=null) {
    const fight = this.combat;
    if (!fight || !(automatic ? fight.autoAttack(side) : fight.attack(side, skillId, targets))) return false;
    this.combatStepAt = this.time.now + 350;
    this.combatSelection=null;
    this.combatWindow=turnWindow(this.combatStepAt);
    this.rozliczWynikWalki(fight);
    this.odswiezPanelPostaci();
    this.combatPanel.renderFight(fight, this.combatReward);
    return true;
  },

  wykonajSerieAutomatu(fight,now) {
    if(!fight.auto||fight.result)return;
    const batch=runAutoBatch(fight);
    if(batch.blocked){
      fight.auto=false;
      this.autoResume=null;
      fight.log.push({type:'system',text:'Automat zatrzymany — nie można wykonać kolejnego ruchu.'});
    }
    this.combatStepAt=now+(fight.auto?0:350);
    this.combatWindow=turnWindow(this.combatStepAt);
    this.combatSelection=null;
    this.rozliczWynikWalki(fight);
    // Jeden widok końcowy (lub rzadki podgląd długiej walki), bez
    // tworzenia tekstur i odświeżania Eq po każdej z setek akcji.
    if(fight.result||batch.blocked||now>=this.autoPaintAt){
      this.autoPaintAt=now+200;
      this.odswiezPanelPostaci();
      this.combatPanel.renderFight(fight,this.combatReward);
    }
  },

  // Zegar sceny steruje wyłącznie chwilą pokazania następnej tury.
  aktualizujWalke() {
    if (!this.combatPanel) return false;
    this.player.setVelocity(0, 0);
    this.player.anims.stop();
    if (this.odpoczynekDo != null) {
      const seconds = Math.max(0, Math.ceil((this.odpoczynekDo - this.time.now) / 1000));
      if (seconds === 0) {
        this.odpoczynekDo = null;
        PlayerStats.restoreResources(this.postacGracza);
        this.odswiezPanelPostaci();
        this.zamknijPanelWalki();
      } else {
        this.combatPanel.renderRecovery(seconds);
      }
    }else if(this.combat&&!this.combat.result){
      const fight=this.combat,now=this.time.now;
      this.combatPanel.updateTurnClock(fight);
      if(now>=this.combatStepAt){
        if(fight.auto)this.wykonajSerieAutomatu(fight,now);
        else if(fight.turn!=='player'||fight.isStunned(fight.turn))
          this.wykonajTureWalki(fight.turn,null,true);
        else if(this.combatSelection&&now>=this.combatSelection.deadline)
          this.zatwierdzCeleUmiejetnosci();
        else if(!this.combatSelection&&now>=this.combatWindow.deadline)
          this.wykonajTureWalki('player'); // podstawowy atak albo podejście
      }
    }
    return true;
  },

  // Kliknięcie przycisku po zakończeniu pojedynku.
  zakonczWalke() {
    if(this.multiplayerMode)return this.onlineScene?.finishCombat();
    const result=this.combat?.result;
    if(!result||this.lootPanel?.blocking)return;
    const test=Boolean(this.combat.testGroup);
    if(result==='loss'&&!test){
      const hp=this.combat.actor('monster').resources.hp;
      hp.current=hp.max;
    }
    this.lootPanel?.setView(null);
    this.combat=null;
    this.autoResume=null;
    this.combatSelection=null;
    this.combatWindow=null;
    this.combatWorldMonster=null;
    if(test)PlayerStats.restoreResources(this.postacGracza);
    else PlayerStats.restoreCombatResources(this.postacGracza);
    this.odswiezPanelPostaci();
    this.zamknijPanelWalki();
    if (result === 'loss' && !test) {
      this.przelaczNaMape2();
      const lvl = this.postacGracza.level;
      const minutes = lvl <= 10 ? 1 : lvl <= 25 ? 2 : 3;
      this.odpoczynekDo = this.time.now + minutes * 60000;
      this.combatPanel = new CombatPanel(this);
      this.combatPanel.renderRecovery(minutes * 60);
    }
  },

  zamknijPanelWalki() {
    this.combatPanel?.destroy();
    this.combatPanel = null;
    this.aktualizujWidocznoscWilka();
  },

  aktualizujWidocznoscWilka() {
    const potwor = this.potwory.find(p => p.obiekt === this.wilk);
    if (!potwor) return;
    const visible = potwor.aktywny && this.currentMapKey === 'mapa001';
    this.wilk.setVisible(visible).setActive(visible);
    if (visible && !this.combatPanel) this.wilk.setInteractive({ useHandCursor: true });
    else this.wilk.disableInteractive();
    this.wilk.body.enable = visible;
    this.nazwaWilka.setVisible(visible);
    for(const label of this.etykietyRangi??[])label.setVisible(visible&&Boolean(label.text));
    this.ramkaWilka.setVisible(visible);
  },

  usmiercPotwora(potwor) {
    if (!potwor.aktywny) return;
    potwor.aktywny = false;
    potwor.respawnAt = Date.now() + potwor.respawnSeconds * 1000;
    this.aktualizujWidocznoscWilka();
    this.zbudujSiatkeNawigacji(this.mapaNawigacji);
  },

  aktualizujRespawnPotworow(now = Date.now()) {
    for (const potwor of this.potwory) {
      if (potwor.aktywny || potwor.respawnAt == null || now < potwor.respawnAt) continue;
      potwor.respawnAt = null;
      potwor.resources.hp.current = potwor.resources.hp.max;
      potwor.aktywny = true;
      this.aktualizujWidocznoscWilka();
      if (this.currentMapKey === 'mapa001') {
        this.wilk.body.reset(WOLF_SPAWN.x, WOLF_SPAWN.y);
        this.zbudujSiatkeNawigacji(this.mapaNawigacji);
      }
    }
  }
};

export default CombatManager;
