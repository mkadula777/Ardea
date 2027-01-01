// Ustawienie postaci, a nie przeglądarki. Czas wyłączenia to epoch,
// żeby relog ani restart serwera nie przyspieszał jego upływu.
export const PVP_DISABLE_DELAY_MS=30000;
export function pvpConsentView(character,epoch=Date.now()){
  const saved=character?.pvpConsent;
  const until=Number.isSafeInteger(saved?.disableAt)&&saved.disableAt>=0?saved.disableAt:null;
  const enabled=saved?.enabled===true&&(until===null||epoch<until);
  return {enabled,pending:enabled&&until!==null,remainingMs:enabled&&until!==null?Math.max(0,until-epoch):0};
}
export function updatePvpConsent(character,enabled,epoch=Date.now()){
  const current=pvpConsentView(character,epoch);
  if(enabled===true){
    if(current.enabled&&!current.pending)return false;
    character.pvpConsent={enabled:true,disableAt:null};return true;
  }
  if(enabled===false&&current.enabled&&!current.pending){
    character.pvpConsent={enabled:true,disableAt:Math.floor(epoch)+PVP_DISABLE_DELAY_MS};return true;
  }
  return false;
}
// Warunek samej strefy i zgody dwóch inicjujących postaci. W 9B
// osobno dojdą dystans, dostępność, własna drużyna i blokada trwającej walki.
export function allowsPvp(zone,attacker,target,epoch=Date.now()){
  if(!attacker||!target)return false;
  if(zone==='open')return true;
  return zone==='disputed'&&pvpConsentView(attacker,epoch).enabled&&pvpConsentView(target,epoch).enabled;
}
