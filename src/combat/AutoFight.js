// Automat używa dokładnie tego samego silnika/AI, co pojedynczy ruch.
// Bez opóźnienia między akcjami, ale ograniczamy pracę w jednej klatce,
// żeby trudna walka nie zablokowała całej przeglądarki.
export const AUTO_BATCH_LIMIT=128;
export const AUTO_BATCH_BUDGET_MS=8;
export function runAutoBatch(fight,{maxActions=AUTO_BATCH_LIMIT,budgetMs=AUTO_BATCH_BUDGET_MS,
  clock=()=>performance.now()}={}){
  const started=clock();
  let actions=0,blocked=false;
  while(fight.auto&&!fight.result&&actions<maxActions){
    const side=fight.turn;
    if(!side||!fight.autoAttack(side)){blocked=true;break;}
    actions++;
    if(clock()-started>=budgetMs)break;
  }
  return {actions,blocked,result:fight.result};
}
