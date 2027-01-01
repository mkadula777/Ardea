export const SETTINGS_TABS=Object.freeze([
  ['graphics','Grafika'],['gameplay','Rozgrywka'],['social','Społeczność'],['controls','Sterowanie']
]);
export const SETTINGS_SHORTCUTS=Object.freeze([
  ['WSAD / strzałki','Poruszanie postacią'],
  ['LPM','Walka turowa / ruch'],
  ['PPM','Szybka walka z potworem'],
  ['G','Zaproś pobliskich graczy do drużyny'],
  ['Z','Zakończ rozstrzygniętą walkę'],
  ['S','Szybka walka PvE'],
  ['X','Atak na pobliskiego gracza (PvP)'],
  ['M','Mapa świata'],
  ['Enter','Czat']
]);
export function pvpConsentLabel(view,requestPending=false){
  if(requestPending)return 'Zgoda PvP: zapisywanie…';
  if(!view)return 'Zgoda PvP: połącz się z serwerem';
  if(view.pending)return 'Anuluj wyłączenie PvP ('+Math.ceil(view.remainingMs/1000)+' s)';
  return 'Zgoda PvP: '+(view.enabled?'WŁ.':'WYŁ.');
}
