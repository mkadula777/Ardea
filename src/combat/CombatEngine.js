import PlayerStats, { PROFESSIONS } from '../player/PlayerStats.js';

// Jedno źródło reguł zarówno dla gry Phaser, jak i dla symulatora Node.js.
// Współczynniki robocze, niezależne od grafik, zegara czy interfejsu.
export const COMBAT_RULES = Object.freeze({
  armorPerLevel: 20,
  blockReduction: 0.5,
  maxDodge: 50,
  maxBlock: 40
});

export function armorReduction(armor, attackerLevel) {
  const p = Math.max(0, armor || 0);
  const k = Math.max(1, attackerLevel || 1) * COMBAT_RULES.armorPerLevel;
  return p / (p + k);
}

function statsFor(actor) {
  return actor.profession ? PlayerStats.getStats(actor) : { ...actor.baseStats };
}
function modeFor(actor, stats) {
  const profession = PROFESSIONS[actor.profession];
  return {
    range: actor.attackRange ?? profession?.attackRange ??
      (stats.magicDamage > stats.physicalDamage ? 'ranged' : 'melee'),
    type: actor.damageType ?? profession?.damageType ??
      (stats.magicDamage > stats.physicalDamage ? 'magic' : 'physical')
  };
}
const percent = hp => Math.round(100 * hp.current / Math.max(1, hp.max));
const nameOf = actor => actor.nickname ?? actor.name ?? 'Przeciwnik';
const chance = (value, max = 100) => Math.max(0, Math.min(max, value || 0));

// Dwa argumenty mogą być postaciami lub potworami; publiczne nazwy stron
// zachowują zgodność z dotychczasowym CombatManager/CombatPanel.
export class TurnFight {
  constructor(player, monster, random = Math.random, { log = true } = {}) {
    this.player = player;
    this.monster = monster;
    this.random = random;
    this.playerStats = statsFor(player);
    this.monsterStats = statsFor(monster);
    this.playerMode = modeFor(player, this.playerStats);
    this.monsterMode = modeFor(monster, this.monsterStats);
    this.nextPlayer = 1 / Math.max(0.1, this.playerStats.attackSpeed);
    this.nextMonster = 1 / Math.max(0.1, this.monsterStats.attackSpeed);
    this.tieSide = random() < 0.5 ? 'player' : 'monster';
    this.inMelee = this.playerMode.range === this.monsterMode.range;
    this.turns = 0;
    this.attacks = { player: 0, monster: 0 };
    this.approaches = { player: 0, monster: 0 };
    this.result = null;
    this.auto = false;
    this.recordLog = log;
    this.log = log ? [{ type: 'system', text: 'Rozpoczęto walkę.' }] : [];
  }

  get turn() {
    if (this.result) return null;
    if (Math.abs(this.nextPlayer - this.nextMonster) < 1e-9) return this.tieSide;
    return this.nextPlayer < this.nextMonster ? 'player' : 'monster';
  }

  record(entry) {
    if (this.recordLog) this.log.push(entry);
  }

  attack(side) {
    if (this.result || side !== this.turn) return false;
    const playerTurn = side === 'player';
    const attacker = playerTurn ? this.player : this.monster;
    const defender = playerTurn ? this.monster : this.player;
    const a = playerTurn ? this.playerStats : this.monsterStats;
    const d = playerTurn ? this.monsterStats : this.playerStats;
    const mode = playerTurn ? this.playerMode : this.monsterMode;
    const name = nameOf(attacker);
    const target = nameOf(defender);
    this.turns++;
    if (playerTurn) this.nextPlayer += 1 / Math.max(0.1, a.attackSpeed);
    else this.nextMonster += 1 / Math.max(0.1, a.attackSpeed);

    // Jeden ruch na dojście w pojedynku wręcz kontra dystans; nie zadaje obrażeń.
    // Dwa tryby wręcz startują w zwarciu. Grupowe formacje będą osobnym etapem.
    if (mode.range === 'melee' && !this.inMelee) {
      this.inMelee = true;
      this.approaches[side]++;
      this.record({ type: 'system', text: name + ' podchodzi do przeciwnika.' });
      return true;
    }

    this.attacks[side]++;
    const magic = mode.type === 'magic';
    const type = magic ? 'magic' : 'physical';
    const base = Math.max(0, a[type + 'Damage'] || 0);
    const low = Math.max(0, Math.floor(a[type + 'DamageMin'] ?? base * 0.8));
    const high = Math.max(low, Math.ceil(a[type + 'DamageMax'] ?? base * 1.2));
    const entry = {
      type: 'attack', side, attacker: name, target,
      attackerHP: percent(attacker.resources.hp),
      targetHP: percent(defender.resources.hp), magic
    };

    if (this.random() * 100 < chance(d.dodge, COMBAT_RULES.maxDodge)) {
      entry.dodge = true;
    } else {
      const raw = low + Math.floor(this.random() * (high - low + 1));
      const crit = this.random() * 100 <
        chance(a[type + 'CriticalChance'] ?? a.criticalChance, 50);
      const multiplier = Math.max(1, a[type + 'CriticalMultiplier'] ?? a.criticalMultiplier ?? 1.5);
      const defense = magic ? d.magicResistance : d.armor;
      const total = raw * (crit ? multiplier : 1);
      const reduction = armorReduction(defense, attacker.level);
      const afterArmor = total * (1 - reduction);
      const blocked = this.random() * 100 < chance(d.block, COMBAT_RULES.maxBlock);
      const afterBlock = afterArmor * (blocked ? 1 - COMBAT_RULES.blockReduction : 1);
      const damage = total > 0 ? Math.max(1, Math.round(afterBlock)) : 0;
      const hp = defender.resources.hp;
      const actual = Math.min(hp.current, damage);
      hp.current = Math.max(0, hp.current - damage);
      Object.assign(entry, {
        raw, crit, multiplier, blocked,
        reduction: Math.max(0, Math.round(total) - Math.round(afterArmor)),
        blockReduction: Math.max(0, Math.round(afterArmor) - damage),
        damage: actual, targetHP: percent(hp)
      });
    }
    this.record(entry);

    if (this.monster.resources.hp.current === 0) this.result = 'win';
    else if (this.player.resources.hp.current === 0) this.result = 'loss';
    return true;
  }
}
