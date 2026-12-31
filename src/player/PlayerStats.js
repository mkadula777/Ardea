import { itemDefinition } from '../items/ItemCatalog.js';
import { getPassiveBonuses } from '../skills/SkillSystem.js';

// Robocze wartości startowe. Balans wysokich poziomów i EQ dopiero po symulacjach.
const makeProfession = (id, name, weapons, attackRange, damageType, scaling, base, levelGrowth) => ({
  id, name, weapons, attackRange, damageType, scaling,
  baseStats: {
    hp: 100, strength: 0, dexterity: 0, intelligence: 0,
    mana: 0, energy: 0, armor: 0, magicResistance: 0, dodge: 0,
    attackSpeed: 1, physicalDamage: 0, magicDamage: 0, block: 0,
    criticalChance: 5, criticalMultiplier: 1.5,
    physicalCriticalChance: 0, magicCriticalChance: 0,
    physicalCriticalMultiplier: 0, magicCriticalMultiplier: 0, poisonDamage: 0,
    ...base
  },
  levelGrowth
});

export const PROFESSIONS = {
  wojownik: makeProfession('wojownik', 'Wojownik', ['miecz','topor','maczuga','mlot'],
    'melee', 'physical', { strength: 1 },
    { hp: 120, strength: 12, dexterity: 5, intelligence: 3, energy: 100,
      attackSpeed: 1, dodge: 2, physicalDamage: 15 },
    { hp: 18, strength: 3, dexterity: 1 }),
  paladyn: makeProfession('paladyn', 'Paladyn', ['miecz','mlot','maczuga'],
    'melee', 'physical', { strength: 1 },
    { hp: 140, strength: 10, dexterity: 4, intelligence: 8, mana: 60,
      attackSpeed: 0.95, dodge: 1, physicalDamage: 12, magicDamage: 4 },
    { hp: 22, strength: 2, intelligence: 2, mana: 2 }),
  lucznik: makeProfession('lucznik', 'Łucznik', ['luk','kusza'],
    'ranged', 'physical', { dexterity: 1 },
    { hp: 90, strength: 4, dexterity: 12, intelligence: 3, energy: 100,
      attackSpeed: 1.15, dodge: 5, physicalDamage: 14 },
    { hp: 12, dexterity: 3 }),
  mag: makeProfession('mag', 'Mag', ['rozdzka','laska','kostur'],
    'ranged', 'magic', { intelligence: 1 },
    { hp: 80, strength: 3, dexterity: 4, intelligence: 14, mana: 100,
      attackSpeed: 1, dodge: 2, magicDamage: 20 },
    { hp: 10, intelligence: 4, mana: 3 }),
  skrytobojca: makeProfession('skrytobojca', 'Skrytobójca', ['lekki_miecz','sztylet'],
    'melee', 'physical', { strength: 0.4, dexterity: 0.6 },
    { hp: 90, strength: 8, dexterity: 12, intelligence: 3, energy: 100,
      attackSpeed: 1.2, dodge: 6, physicalDamage: 14 },
    { hp: 12, strength: 2, dexterity: 3 })
};

// Rodzina broni, a nie liczba rąk, decyduje o skalowaniu atrybutu.
const WEAPON_SCALING = {
  sword: { strength: 1 }, axe: { strength: 1 }, club: { strength: 1 },
  hammer: { strength: 1 }, dagger: { strength: 0.4, dexterity: 0.6 },
  lightSword: { strength: 0.6, dexterity: 0.4 },
  bow: { dexterity: 1 }, crossbow: { dexterity: 1 },
  wand: { intelligence: 1 }, staff: { intelligence: 1 }
};
const createEmptyBonuses = () => Object.fromEntries(
  Object.keys(PROFESSIONS.wojownik.baseStats).map(key => [key, 0])
);

// ==================================================
// DOŚWIADCZENIE
// ==================================================

const calculateExperienceRequired = level => level * 100;

const PlayerStats = {

  // ==================================================
  // TWORZENIE POSTACI
  // ==================================================

  createCharacter(nickname, professionId) {

    const profession = PROFESSIONS[professionId];

    if (!profession) {
      throw new Error('Nieznana profesja: ' + professionId);
    }

    const base = { ...profession.baseStats };

    return {
      nickname,
      level: 1,
      profession: professionId,

      experience: 0,
      experienceRequired: calculateExperienceRequired(1),

      statPoints: 0,
      skillPoints: 0,

      baseStats: base,
      equipmentBonuses: createEmptyBonuses(),
      skillBonuses: createEmptyBonuses(),

      resources: {
        hp: {
          current: base.hp,
          max: base.hp
        },
        mana: {
          current: base.mana,
          max: base.mana
        },
        energy: {
          current: base.energy,
          max: base.energy
        }
      },

      equipment: {
        helmet: null,
        necklace: null,
        ring: null,
        armor: null,
        boots: null,
        weaponLeft: null,
        weaponRight: null,
        blessing: null
      },

      inventory: [],
      skills: {},
      skillBuilds: [{name:'PvP solo',ranks:{}},{name:'Grupowy',ranks:{}},{name:'PvE',ranks:{}}],
      activeSkillBuild: 0,
      gold: 0
    };
  },

  // ==================================================
  // NAZWA PROFESJI
  // ==================================================

  getProfessionName(character) {
    return PROFESSIONS[character.profession]?.name || 'Nieznana';
  },

  // ==================================================
  // OBLICZANIE STATYSTYK
  // ==================================================

  getStats(character) {

    const profession = PROFESSIONS[character.profession];
    const base = character.baseStats;
    const equipment = character.equipmentBonuses || {};
    const skills = character.skillBonuses || {};
    const passives = getPassiveBonuses(character);

    const stats = {};

    Object.keys(profession.baseStats).forEach(key => {

      stats[key] =
        (base[key] ?? profession.baseStats[key]) +
        (equipment[key] || 0) +
        (skills[key] || 0) + (passives[key] || 0);

    });

    // Bonus do ataku z atrybutów (wartości bazowe 1 lvl już zawiera atak bazowy).
    const main = itemDefinition(character.equipment?.weaponRight);
    const scaling = WEAPON_SCALING[main?.weaponFamily] ?? profession.scaling;
    const bonus = Object.entries(scaling).reduce((sum, [key, factor]) =>
      sum + (stats[key] - profession.baseStats[key]) * factor, 0);
    if (profession.damageType === 'magic') stats.magicDamage += bonus;
    else stats.physicalDamage += bonus;
    // Paladyn zachowuje potencjał magiczny dla przyszłych umiejętności mieszanych.
    if (character.profession === 'paladyn') {
      stats.magicDamage += stats.intelligence - profession.baseStats.intelligence;
    }

    // Statystyki procentowe: wartości w punktach procentowych (np. 5 = 5%).
    // Ogólny krytyk ze starszego EQ trafia do obu typów; bonus specjalistyczny
    // dodawany jest tylko do właściwego typu. Mnożnik 1.5 + 0.05 = 1.55.
    const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
    for (const key of ['hp', 'mana', 'energy']) {
      stats[key] = Math.max(key === 'hp' ? 1 : 0, Math.round(stats[key]));
    }
    for (const key of ['physicalDamage', 'magicDamage', 'armor', 'magicResistance', 'poisonDamage']) {
      stats[key] = Math.max(0, stats[key]);
    }
    stats.dodge = clamp(stats.dodge, 0, 50);
    const shield = itemDefinition(character.equipment?.weaponLeft)?.offhandKind === 'shield';
    stats.block = shield ? clamp(stats.block, 0, 40) : 0;
    stats.attackSpeed = Math.max(0.1, Number(stats.attackSpeed.toFixed(2)));
    for (const type of ['physical', 'magic']) {
      stats[type + 'CriticalChance'] = clamp(
        stats.criticalChance + stats[type + 'CriticalChance'], 0, 50);
      stats[type + 'CriticalMultiplier'] = Math.max(1,
        stats.criticalMultiplier + stats[type + 'CriticalMultiplier']);
    }
    // Zgodność z istniejącym panelem pokazującym jeden rodzaj krytyka.
    stats.criticalChance = stats[profession.damageType + 'CriticalChance'];
    stats.criticalMultiplier = stats[profession.damageType + 'CriticalMultiplier'];

    return stats;
  },

  // ==================================================
  // AKTUALIZACJA MAKSYMALNYCH ZASOBÓW
  // ==================================================

  updateResources(character) {

    const stats = this.getStats(character);

    ['hp', 'mana', 'energy'].forEach(resource => {

      const target = character.resources[resource];

      target.max = stats[resource];

      target.current = Math.max(
        0,
        Math.min(target.max, target.current)
      );

    });

  },

  // ==================================================
  // ZMIANA HP / MANY / ENERGII
  // ==================================================

  changeResource(character, resource, amount) {

    const target = character.resources[resource];

    if (!target || !Number.isFinite(amount)) {
      return false;
    }

    target.current = Math.max(
      0,
      Math.min(target.max, target.current + amount)
    );

    return target.current;
  },

  // ==================================================
  // PEŁNA REGENERACJA
  // ==================================================

  restoreResources(character) {

    this.updateResources(character);

    Object.values(character.resources).forEach(resource => {
      resource.current = resource.max;
    });

  },

  // Po walce automatycznie wracają mana i energia, ale nie HP.
  restoreCombatResources(character) {
    this.updateResources(character);
    for(const key of ['mana','energy'])character.resources[key].current=character.resources[key].max;
  },

  // ==================================================
  // SPRAWDZANIE CZY POSTAĆ ŻYJE
  // ==================================================

  isAlive(character) {
    return character.resources.hp.current > 0;
  },

  // ==================================================
  // DODAWANIE DOŚWIADCZENIA I AWANS
  // ==================================================

  addExperience(character, amount) {

    if (!Number.isFinite(amount) || amount <= 0) {
      return 0;
    }

    character.experience += amount;

    let gainedLevels = 0;

    const profession = PROFESSIONS[character.profession];

    while (character.experience >= character.experienceRequired) {

      character.experience -= character.experienceRequired;

      character.level += 1;

      // Punkty do samodzielnego rozdania

      character.statPoints += 3;
      if (character.level >= 15) character.skillPoints = (character.skillPoints || 0) + 1;

      // Automatyczny rozwój profesji

      Object.entries(profession.levelGrowth).forEach(
        ([stat, value]) => {

          character.baseStats[stat] =
            (character.baseStats[stat] || 0) + value;

        }
      );

      character.experienceRequired =
        calculateExperienceRequired(character.level);

      gainedLevels += 1;
    }

    this.updateResources(character);

    return gainedLevels;
  },

  // ==================================================
  // ROZDAWANIE PUNKTÓW STATYSTYK
  // ==================================================

  spendStatPoint(character, statName, amount = 1) {

    const allowedStats = [
      'strength',
      'dexterity',
      'intelligence'
    ];

    if (!allowedStats.includes(statName)) return false;
    if (!Number.isInteger(amount) || amount <= 0) return false;
    if (character.statPoints < amount) return false;

    character.baseStats[statName] += amount;
    character.statPoints -= amount;

    this.updateResources(character);

    return true;
  },

  // ==================================================
  // LISTA PROFESJI
  // ==================================================

  getAvailableProfessions() {
    return Object.values(PROFESSIONS);
  }

};

export default PlayerStats;
