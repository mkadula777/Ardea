
export const PROFESSIONS = {

  // WOJOWNIK

  wojownik: {
    id: 'wojownik',
    name: 'Wojownik',
    weapons: ['miecz', 'topor', 'maczuga'],

    baseStats: {
      hp: 160,
      strength: 14,
      dexterity: 6,
      intelligence: 4,
      mana: 20,
      energy: 100,
      armor: 8,
      magicResistance: 2,
      dodge: 3,
      attackSpeed: 0.8,
      physicalDamage: 15,
      magicDamage: 0,
      criticalChance: 5,
      criticalMultiplier: 1.5
    },

    levelGrowth: {
      hp: 15,
      strength: 3,
      dexterity: 1,
      intelligence: 0,
      energy: 3
    }
  },

  // ŁUCZNIK

  lucznik: {
    id: 'lucznik',
    name: 'Łucznik',
    weapons: ['luk', 'kusza'],

    baseStats: {
      hp: 110,
      strength: 8,
      dexterity: 15,
      intelligence: 5,
      mana: 35,
      energy: 110,
      armor: 4,
      magicResistance: 3,
      dodge: 12,
      attackSpeed: 1.25,
      physicalDamage: 12,
      magicDamage: 0,
      criticalChance: 5,
      criticalMultiplier: 1.5
    },

    levelGrowth: {
      hp: 10,
      strength: 1,
      dexterity: 3,
      intelligence: 0,
      energy: 5
    }
  },

  // MAG

  mag: {
    id: 'mag',
    name: 'Mag',
    weapons: ['rozdzka', 'orb'],

    baseStats: {
      hp: 90,
      strength: 4,
      dexterity: 7,
      intelligence: 16,
      mana: 120,
      energy: 80,
      armor: 2,
      magicResistance: 6,
      dodge: 5,
      attackSpeed: 0.9,
      physicalDamage: 3,
      magicDamage: 18,
      criticalChance: 5,
      criticalMultiplier: 1.5
    },

    levelGrowth: {
      hp: 7,
      strength: 0,
      dexterity: 1,
      intelligence: 3,
      mana: 10
    }
  }
};

// ==================================================
// BONUSY EKWIPUNKU I UMIEJĘTNOŚCI
// ==================================================

const createEmptyBonuses = () => ({
  hp: 0,
  strength: 0,
  dexterity: 0,
  intelligence: 0,
  mana: 0,
  energy: 0,
  armor: 0,
  magicResistance: 0,
  dodge: 0,
  attackSpeed: 0,
  physicalDamage: 0,
  magicDamage: 0,
  criticalChance: 0,
  criticalMultiplier: 0
});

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

    const stats = {};

    Object.keys(profession.baseStats).forEach(key => {

      stats[key] =
        (base[key] ?? profession.baseStats[key]) +
        (equipment[key] || 0) +
        (skills[key] || 0);

    });

    // Przyrost atrybutów względem poziomu startowego

    const extraStrength =
      stats.strength - profession.baseStats.strength;

    const extraDexterity =
      stats.dexterity - profession.baseStats.dexterity;

    const extraIntelligence =
      stats.intelligence - profession.baseStats.intelligence;

    // SIŁA

    stats.hp += extraStrength * 2;

    if (character.profession === 'wojownik') {
      stats.physicalDamage += extraStrength;
    }

    // ZRĘCZNOŚĆ

    stats.dodge += extraDexterity * 0.2;
    stats.attackSpeed += extraDexterity * 0.01;

    if (character.profession === 'lucznik') {
      stats.physicalDamage += extraDexterity;
    }

    // INTELIGENCJA

    stats.mana += extraIntelligence * 2;

    if (character.profession === 'mag') {
      stats.magicDamage += extraIntelligence;
    }

    // OGRANICZENIA STATYSTYK

    stats.hp = Math.max(1, Math.round(stats.hp));
    stats.mana = Math.max(0, Math.round(stats.mana));
    stats.energy = Math.max(0, Math.round(stats.energy));

    stats.physicalDamage = Math.max(0, stats.physicalDamage);
    stats.magicDamage = Math.max(0, stats.magicDamage);

    stats.armor = Math.max(0, stats.armor);
    stats.magicResistance = Math.max(0, stats.magicResistance);

    stats.dodge = Math.min(100, Math.max(0, stats.dodge));
    stats.criticalChance = Math.min(
      100,
      Math.max(0, stats.criticalChance)
    );

    stats.attackSpeed = Math.max(
      0.1,
      Number(stats.attackSpeed.toFixed(2))
    );

    stats.criticalMultiplier = Math.max(
      1,
      stats.criticalMultiplier
    );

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
      character.skillPoints = (character.skillPoints || 0) + 1;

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
