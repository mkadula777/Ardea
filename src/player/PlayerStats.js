
export const PROFESSIONS = {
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
      dodge: 3,
      attackSpeed: 0.8
    }
  },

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
      dodge: 12,
      attackSpeed: 1.25
    }
  },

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
      dodge: 5,
      attackSpeed: 0.9
    }
  }
};

const createEmptyBonuses = () => ({
  hp: 0,
  strength: 0,
  dexterity: 0,
  intelligence: 0,
  mana: 0,
  energy: 0,
  armor: 0,
  dodge: 0,
  attackSpeed: 0
});

const calculateExperienceRequired = level => level * 100;

const PlayerStats = {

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

      baseStats: base,
      equipmentBonuses: createEmptyBonuses(),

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
        weaponRight: null
      },

      inventory: []
    };
  },

  getProfessionName(character) {
    return PROFESSIONS[character.profession]?.name || 'Nieznana';
  },

  getStats(character) {
    const base = character.baseStats;
    const bonus = character.equipmentBonuses;

    const stats = {};

    Object.keys(base).forEach(key => {
      stats[key] = base[key] + (bonus[key] || 0);
    });

    return stats;
  },

  changeResource(character, resource, amount) {
    const target = character.resources[resource];

    if (!target) return false;

    target.current = Math.max(
      0,
      Math.min(target.max, target.current + amount)
    );

    return target.current;
  },

  addExperience(character, amount) {
    if (amount <= 0) return 0;

    character.experience += amount;

    let gainedLevels = 0;

    while (character.experience >= character.experienceRequired) {
      character.experience -= character.experienceRequired;
      character.level += 1;
      character.statPoints += 5;

      character.experienceRequired =
        calculateExperienceRequired(character.level);

      gainedLevels += 1;
    }

    return gainedLevels;
  },

  spendStatPoint(character, statName, amount = 1) {
    const allowedStats = [
      'strength',
      'dexterity',
      'intelligence'
    ];

    if (!allowedStats.includes(statName)) return false;
    if (amount <= 0) return false;
    if (character.statPoints < amount) return false;

    character.baseStats[statName] += amount;
    character.statPoints -= amount;

    return true;
  },

  getAvailableProfessions() {
    return Object.values(PROFESSIONS);
  }
};

export default PlayerStats;
