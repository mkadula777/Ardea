// Publiczne HP nie ujawnia liczby punktów. Żywy nigdy nie ma 0%,
// a ranny nigdy nie wygląda na całkowicie zdrowego.
export function publicHPPercent(hp){
  if(!(hp?.current>0)||!(hp.max>0))return 0;
  if(hp.current>=hp.max)return 100;
  return Math.max(1,Math.min(99,Math.round(100*hp.current/hp.max)));
}

// Klient online otrzymuje procent, nie prawdziwy zasób przeciwnika.
export function percentAsHP(percent){
  return {current:Math.max(0,Math.min(100,Math.round(Number.isFinite(percent)?percent:0))),max:100};
}
