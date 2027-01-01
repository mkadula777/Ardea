export const TURN_TIME_MS=8000;
export const PVP_TURN_TIME_MS=10000;
export const TARGET_TIME_MS=5000;
export function turnWindow(start){
  return {start,deadline:start+TURN_TIME_MS};
}
export function selectionWindow(now,turn,plan,skillId){
  return {skillId,plan,selected:[...plan.forced],deadline:Math.min(turn.deadline,now+TARGET_TIME_MS)};
}
export function addSelection(selection,id){
  if(!selection.plan.candidates.includes(id)||selection.plan.forced.includes(id))return false;
  const i=selection.selected.indexOf(id);
  if(i>=0)selection.selected.splice(i,1);
  else if(selection.selected.length<selection.plan.required)selection.selected.push(id);
  else return false;
  return true;
}
export const secondsLeft=(deadline,now)=>Math.max(0,Math.ceil((deadline-now)/1000));
