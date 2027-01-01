// Jedno źródło parametrów PvP. Wartości balansu do dopracowania w symulacji.
export const PVP_ATTACK_RANGE=76;
export const PVP_LEVEL_GAP_START=8;
export function pvpLevelBonus(attackerLevel,defenderLevel){
  const gap=Math.max(0,Math.floor(attackerLevel-defenderLevel)-PVP_LEVEL_GAP_START+1);
  return {chance:Math.min(80,2*gap),multiplier:Math.min(4,.07*gap)};
}
export const pvpRecoveryDuration=level=>60000*(level<=10?3:level<=30?5:level<=60?7:10);
// X nie inicjuje podejścia do celu. Jeżeli gracz wskazał sąsiada menu,
// wybieramy właśnie jego, w przeciwnym razie najbliższego dostępnego.
export function nearbyPvpTarget(self,players,preferredId=null){
  if(!self)return null;
  const candidates=players.filter(p=>p.id!==self.id&&p.mapKey===self.mapKey&&!p.busy&&
    Math.hypot(self.x-p.x,self.y-p.y)<=PVP_ATTACK_RANGE);
  if(preferredId)return candidates.find(p=>p.id===preferredId)??null;
  return candidates.sort((a,b)=>Math.hypot(self.x-a.x,self.y-a.y)-Math.hypot(self.x-b.x,self.y-b.y)||a.id.localeCompare(b.id))[0]??null;
}
