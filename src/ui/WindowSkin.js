// Jedna geometria ram dla HTML i Phaser. Bez nowych elementów zajmujących miejsce.
export const SKIN=Object.freeze({
  window:'border:2px solid var(--ardea-border);border-radius:8px;box-shadow:0 4px 14px #0006;',
  panel:'border:1px solid var(--ardea-border);border-radius:6px;box-shadow:0 2px 5px #0004;',
  button:'border:1px solid var(--ardea-slotBorder);border-radius:4px;',
  inset:'border:1px solid var(--ardea-slotBorder);border-radius:4px;',
  surface:'background:var(--ardea-panel);',
  separator:'border-bottom:1px solid var(--ardea-slotBorder);'
});

// Punkty w dodatnich współrzędnych lokalnych; rozmiar i prostokątna strefa
// interakcji są identyczne z dotychczasowym Phaser Rectangle.
export function roundedPoints(w,h,radius=5){
  const r=Math.max(0,Math.min(radius,w/2,h/2));
  if(!r)return [0,0,w,0,w,h,0,h];
  const points=[];
  for(const [x,y,start] of [[w-r,r,-90],[w-r,h-r,0],[r,h-r,90],[r,r,180]]){
    for(let i=0;i<=6;i++){
      const a=(start+i*15)*Math.PI/180;
      points.push(Math.max(0,Math.min(w,x+r*Math.cos(a))),Math.max(0,Math.min(h,y+r*Math.sin(a))));
    }
  }
  return points;
}
export function roundedBox(scene,x,y,w,h,fill,alpha=1,radius=5){
  if(typeof scene.add.polygon!=='function'||w<=2||h<=2)return scene.add.rectangle(x,y,w,h,fill,alpha);
  const box=scene.add.polygon(x,y,roundedPoints(w,h,radius),fill,alpha);
  box.ardeaRadius=radius;
  return box;
}
export function resizeRoundedBox(box,w,h){
  if(box.width===w&&box.height===h)return box;
  if(box.ardeaRadius!=null&&box.setTo)return box.setTo(roundedPoints(w,h,box.ardeaRadius));
  return box.setSize(w,h);
}
