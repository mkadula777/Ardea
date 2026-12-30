// ARDEA - baza definicji potworów
export const MONSTERS = {
  wilk: {
    id: 'wilk',
    name: 'Wilk',
    type: 'normal',
    level: 1,
    texture: 'wilk',
    baseStats: {
      hp: 40,
      physicalDamage: 10,
      physicalDamageMin: 8,
      physicalDamageMax: 12,
      magicDamage: 0,
      armor: 2,
      magicResistance: 0,
      dodge: 5,
      attackSpeed: 0.8,
      criticalChance: 3,
      criticalMultiplier: 1.5
    },
    aggressive: false,
    reinforcementChance: 3,
    experience: 15,
    respawnSeconds: 60,
    loot: []
  }
};

const MonsterData = {
  getDefinition(id) {
    return MONSTERS[id] || null;
  },

  createMonster(id, groupId = null) {
    const definition = this.getDefinition(id);
    if (!definition) throw new Error('Nieznany potwór: ' + id);
    const baseStats = { ...definition.baseStats };
    return {
      ...definition,
      baseStats,
      loot: definition.loot.map(item => ({ ...item })),
      groupId,
      resources: { hp: { current: baseStats.hp, max: baseStats.hp } },
      reinforcementChance: definition.type === 'normal'
        ? definition.reinforcementChance : 0
    };
  }
};

export default MonsterData;
