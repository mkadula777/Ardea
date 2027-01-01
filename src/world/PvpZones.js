// Jedno źródło reguł stref i kalendarza. W multiplayerze czas pochodzi z serwera.
export const WORLD_TIME_ZONE='Europe/Warsaw';
export const PVP_ZONES=Object.freeze({
  safe:Object.freeze({label:'Strefa bezpieczna',color:'#47df62'}),
  disputed:Object.freeze({label:'Strefa sporna',color:'#f0cb66'}),
  open:Object.freeze({label:'Strefa niebezpieczna',color:'#ef4a49'})
});
export const SEASON_HOURS=Object.freeze({
  spring:Object.freeze({dawn:7,dusk:19}),
  summer:Object.freeze({dawn:6,dusk:20}),
  autumn:Object.freeze({dawn:7,dusk:18}),
  winter:Object.freeze({dawn:8,dusk:17})
});
export function normalizePvpZone(value){
  if(typeof value!=='string')return null;
  const name=value.trim().toLowerCase();
  if(Object.hasOwn(PVP_ZONES,name))return name;
  const aliases={green:'safe',yellow:'disputed',red:'open',zielona:'safe','żółta':'disputed',czerwona:'open'};
  return Object.hasOwn(aliases,name)?aliases[name]:null;
}
const formatter=new Intl.DateTimeFormat('en-GB',{
  timeZone:WORLD_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
});
function parts(epoch){
  const out={};
  for(const p of formatter.formatToParts(new Date(epoch)))if(p.type!=='literal')out[p.type]=Number(p.value);
  return out;
}
export function seasonForMonth(month){
  return month>=3&&month<=5?'spring':month>=6&&month<=8?'summer':month>=9&&month<=11?'autumn':'winter';
}
function localHourEpoch(day,hour){
  // Świt i zmierzch wypadają poza nieistniejącą/podwójną godziną zmiany czasu.
  // Konwersja daty cywilnej Warszawy na epoch, z poprawną obsługą CET/CEST.
  const target=Date.UTC(day.year,day.month-1,day.day,hour,0,0);
  let epoch=target;
  for(let i=0;i<3;i++){
    const p=parts(epoch);
    const local=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
    if(local===target)break;
    epoch+=target-local;
  }
  return epoch;
}
function followingDay(day){
  const d=new Date(Date.UTC(day.year,day.month-1,day.day+1));
  return {year:d.getUTCFullYear(),month:d.getUTCMonth()+1,day:d.getUTCDate()};
}
export function worldDaylight(epoch=Date.now()){
  const today=parts(epoch), season=seasonForMonth(today.month),hours=SEASON_HOURS[season];
  const dawnAt=localHourEpoch(today,hours.dawn),duskAt=localHourEpoch(today,hours.dusk);
  const night=epoch<dawnAt||epoch>=duskAt;
  let nextChangeAt;
  if(epoch<dawnAt)nextChangeAt=dawnAt;
  else if(epoch<duskAt)nextChangeAt=duskAt;
  else{
    const next=followingDay(today);
    nextChangeAt=localHourEpoch(next,SEASON_HOURS[seasonForMonth(next.month)].dawn);
  }
  return {night,season,dawnAt,duskAt,nextChangeAt};
}
export function zoneState(base,epoch,daylight=worldDaylight(epoch)){
  base=normalizePvpZone(base)??'safe';
  const mode=base==='disputed'&&daylight.night?'open':base;
  const changes=base==='disputed';
  return {base,mode,night:daylight.night,season:daylight.season,
    nextChangeAt:changes?daylight.nextChangeAt:null,
    // Ostrzeżenie dotyczy tylko zmiany na otwarte PvP, nie świtu.
    warning:changes&&!daylight.night&&daylight.duskAt-epoch<=60000};
}

// Widok ostrzeżenia: najwyżej raz na dany zmierzch, nawet po zmianie mapy.
export function zoneNotice(zone,previous,lastWarningAt=null){
  if(zone?.warning&&zone.nextChangeAt!==lastWarningAt)return {lastWarningAt:zone.nextChangeAt,message:'Uwaga! W ciągu minuty strefy sporne zmienią się w niebezpieczne. PvP bez zgody.'};
  if(previous?.mapKey===zone?.mapKey&&zone?.base==='disputed'&&previous?.mode!==zone.mode)return {lastWarningAt,message:zone.mode==='open'?'Zapadł zmierzch. W tej strefie PvP jest teraz otwarte.':'Nastał świt. W tej strefie PvP znów wymaga zgody.'};
  return {lastWarningAt,message:null};
}
