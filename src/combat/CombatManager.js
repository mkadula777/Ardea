import Phaser from 'phaser';
import PlayerStats from '../player/PlayerStats.js';
import CombatPanel from '../ui/CombatPanel.js';

// Silnik pojedynku nie korzysta z kamery, klawiatury ani zegara Phaser.
export class TurnFight {
  constructor(player, monster, random = Math.random) {
    this.player = player;
    this.monster = monster;
    this.random = random;
    this.playerStats = PlayerStats.getStats(player);
    this.monsterStats = { ...monster.baseStats };
    this.nextPlayer = 1 / Math.max(0.1, this.playerStats.attackSpeed);
    this.nextMonster = 1 / Math.max(0.1, this.monsterStats.attackSpeed);
    this.turns = 0;
    this.result = null;
    this.auto = false;
    this.log = [{ type: 'system', text: 'Rozpoczęto walkę.' }];
  }

  get turn() {
    if (this.result) return null;
    return this.nextPlayer <= this.nextMonster + 1e-9 ? 'player' : 'monster';
  }

  attack(side) {
    if (this.result || side !== this.turn) return false;
    const playerTurn = side === 'player';
    const attacker = playerTurn ? this.player : this.monster;
    const defender = playerTurn ? this.monster : this.player;
    const a = playerTurn ? this.playerStats : this.monsterStats;
    const d = playerTurn ? this.monsterStats : this.playerStats;
    const name = playerTurn ? attacker.nickname : attacker.name;
    const target = playerTurn ? defender.name : defender.nickname;

    // Wybieramy typ zwykłego ataku zgodnie z profesją / statystykami.
    const magic = playerTurn
      ? this.player.profession === 'mag'
      : a.magicDamage > a.physicalDamage;
    const base = Math.max(0, magic ? a.magicDamage : a.physicalDamage);
    const min = magic ? a.magicDamageMin : a.physicalDamageMin;
    const max = magic ? a.magicDamageMax : a.physicalDamageMax;
    const low = Math.max(0, Math.floor(min ?? base * 0.8));
    const high = Math.max(low, Math.ceil(max ?? base * 1.2));
    this.turns++;

    const percent = hp => Math.round(100 * hp.current / Math.max(1, hp.max));
    const entry = {
      type: 'attack', side, attacker: name, target,
      attackerHP: percent(attacker.resources.hp),
      targetHP: percent(defender.resources.hp),
      magic
    };

    if (this.random() * 100 < d.dodge) {
      entry.dodge = true;
    } else {
      const raw = low + Math.floor(this.random() * (high - low + 1));
      const crit = this.random() * 100 < a.criticalChance;
      const defense = magic ? d.magicResistance : d.armor;
      const total = raw * (crit ? a.criticalMultiplier : 1);
      const damage = Math.max(1, Math.round(total - defense));
      const hp = defender.resources.hp;
      const actual = Math.min(hp.current, damage);
      hp.current = Math.max(0, hp.current - damage);
      Object.assign(entry, {
        raw, crit, multiplier: a.criticalMultiplier,
        reduction: Math.max(0, Math.round(total) - damage),
        damage: actual, targetHP: percent(hp)
      });
    }
    this.log.push(entry);
    if (playerTurn) this.nextPlayer += 1 / Math.max(0.1, a.attackSpeed);
    else this.nextMonster += 1 / Math.max(0.1, a.attackSpeed);

    if (this.monster.resources.hp.current === 0) this.result = 'win';
    else if (this.player.resources.hp.current === 0) this.result = 'loss';
    return true;
  }
}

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
    if (this.combatPanel || !potwor?.aktywny || !potwor.obiekt?.body?.enable) return;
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
    if (this.combatPanel || !this.graczBliskoPotwora(potwor) ||
        !PlayerStats.isAlive(this.postacGracza)) return;
    this.zatrzymajRuch();
    this.celPotwora = null;
    this.sterowanieReczne = false;
    this.combat = new TurnFight(this.postacGracza, potwor);
    this.combatStepAt = this.time.now;
    this.combatReward = 0;
    this.combatPanel = new CombatPanel(this);
    this.combatPanel.renderFight(this.combat, this.combatReward);
  },

  atakGracza() {
    if (!this.combat || this.combat.auto || this.combat.turn !== 'player' ||
        this.time.now < this.combatStepAt) return;
    this.wykonajTureWalki('player');
  },

  przelaczAutomatWalki() {
    if (!this.combat || this.combat.result) return;
    this.combat.auto = !this.combat.auto;
    this.combatPanel.renderFight(this.combat, this.combatReward);
  },

  wykonajTureWalki(side) {
    const fight = this.combat;
    if (!fight?.attack(side)) return;
    this.combatStepAt = this.time.now + (fight.auto ? 180 : 350);
    if (fight.result === 'win') {
      this.combatReward = fight.monster.experience;
      PlayerStats.addExperience(this.postacGracza, this.combatReward);
      this.usmiercPotwora(fight.monster);
      fight.log.push({ type: 'system', text: 'Zwycięstwo! +' + this.combatReward + ' EXP' });
    } else if (fight.result === 'loss') {
      fight.log.push({ type: 'system', text: 'Porażka — odrodzenie w bazie.' });
    }
    this.odswiezPanelPostaci();
    this.combatPanel.renderFight(fight, this.combatReward);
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
    } else if (this.combat && !this.combat.result &&
               this.time.now >= this.combatStepAt &&
               (this.combat.auto || this.combat.turn === 'monster')) {
      this.wykonajTureWalki(this.combat.turn);
    }
    return true;
  },

  // Kliknięcie przycisku po zakończeniu pojedynku.
  zakonczWalke() {
    const result = this.combat?.result;
    if (!result) return;
    if (result === 'loss') {
      const hp = this.combat.monster.resources.hp;
      hp.current = hp.max;
    }
    this.combat = null;
    PlayerStats.restoreCombatResources(this.postacGracza);
    this.odswiezPanelPostaci();
    this.zamknijPanelWalki();
    if (result === 'loss') {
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
        this.wilk.body.reset(650, 400);
        this.zbudujSiatkeNawigacji(this.mapaNawigacji);
      }
    }
  }
};

export default CombatManager;
