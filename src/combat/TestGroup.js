// Wyłącznie lokalny tryb developerski: dodatkowe jednostki istnieją w walce,
// nie są spawnami na mapie i nigdy nie przyznają EXP ani łupów.
export function testGroupSize(params,testLevel){
  if(!testLevel||params.get('testMob')!=='1')return 0;
  const n=Number(params.get('testGroup'));
  return Number.isInteger(n)&&n>=2&&n<=6?n:0;
}
export function createTestEnemies(level,count,{meleeOnly=false}={}){
  if(!Number.isInteger(count)||count<2||count>6)throw new Error('Tryb grupowy: 2–6 przeciwników.');
  const front=meleeOnly?count:Math.ceil(count/2),units=[];
  for(let i=0;i<count;i++){
    const melee=i<front,j=melee?i:i-front,magic=!melee&&j%2===0;
    const hp=Math.round((melee?90:65)+level*(melee?5:3.5));
    const damage=4+Math.floor(level*.32);
    const lo=Math.max(1,Math.floor(damage*.8)),hi=Math.ceil(damage*1.2);
    units.push({
      name:melee?(meleeOnly?'Wojownik ':'Wilk ')+(j+1):magic?'Mag '+(Math.floor(j/2)+1):'Łucznik '+(Math.floor(j/2)+1),
      level:Math.max(1,level+(i%3)-1),attackRange:melee?'melee':'ranged',
      damageType:magic?'magic':'physical',texture:melee&&!meleeOnly?'wilk':'hero',
      frame:melee&&!meleeOnly?undefined:4,tint:melee?undefined:magic?0x9bbdff:0xb1dc96,
      baseStats:{hp,armor:level*2,magicResistance:level*2,dodge:4,block:0,
        physicalDamage:magic?0:damage,physicalDamageMin:magic?0:lo,physicalDamageMax:magic?0:hi,
        magicDamage:magic?damage:0,magicDamageMin:magic?lo:0,magicDamageMax:magic?hi:0,
        attackSpeed:melee?.8:.9,criticalChance:3,criticalMultiplier:1.5},
      resources:{hp:{current:hp,max:hp}},experience:0,loot:[]
    });
  }
  return units;
}

export function testAlliesSize(params,groupSize){
  if(!groupSize)return 1;
  const n=Number(params.get('testAllies'));
  return Number.isInteger(n)&&n>=1&&n<=6?n:1;
}
export function createTestAllies(level,teamSize,{meleeOnly=false}={}){
  if(teamSize<=1)return [];
  // Proste jednostki AI, bez wpływu na rzeczywistą postać czy EQ gracza.
  const units=createTestEnemies(level,Math.max(2,teamSize-1),{meleeOnly}).slice(0,teamSize-1);
  return units.map((u,i)=>({...u,name:'Sojusznik '+(i+1),texture:'hero',frame:8,
    tint:u.attackRange==='melee'?0xd4e7cf:0xaad7e9}));
}
