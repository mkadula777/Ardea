// Jedno źródło napisu i kopiowanego tekstu. Nazwa nie jest skracana w schowku.
export function locationInfo(name,point,map){
  const title=typeof name==='string'&&name.trim()?name.trim():'Mapa';
  if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||!map)
    return {name:title,coords:'',text:title};
  const tx=map.tileWidth||32,ty=map.tileHeight||32;
  const x=Math.max(0,Math.min((map.width||Infinity)-1,Math.floor(point.x/tx)));
  const y=Math.max(0,Math.min((map.height||Infinity)-1,Math.floor(point.y/ty)));
  const coords=x+','+y;
  return {name:title,coords,text:title+' '+coords};
}

export async function copyLocation(text,{clipboard=globalThis.navigator?.clipboard,doc=globalThis.document}={}){
  if(typeof text!=='string'||!text.trim())return false;
  try{if(clipboard?.writeText){await clipboard.writeText(text);return true;}}catch{}
  // Starszy kontekst HTTP lub odmowa dostępu: próbujemy systemowego polecenia kopiuj.
  if(!doc?.body||typeof doc.execCommand!=='function')return false;
  const previous=doc.activeElement,field=doc.createElement('textarea');
  field.value=text;field.readOnly=true;
  field.style.cssText='position:fixed;left:-10000px;top:0;opacity:0;';
  doc.body.append(field);
  try{field.select();return Boolean(doc.execCommand('copy'));}
  catch{return false;}
  finally{field.remove();previous?.focus?.({preventScroll:true});}
}

// Kafelek 54 + odstęp i dodatkowe 6 px. Rezerwujemy miejsce nad listą drużyny.
export function locationBox(map,miniWidth=0){
  const x=map.x+67,y=map.y+8;
  return {x,y,maxWidth:Math.max(64,Math.min(440,map.width-67-miniWidth-10)),height:40};
}
export function minimapBox(map,uiScale=1){
  const width=Math.max(1,Math.min(Math.round(206*uiScale),Math.max(112,Math.floor(map.width*.65)),map.width-16));
  return {x:map.x+map.width-width,y:map.y,width};
}
