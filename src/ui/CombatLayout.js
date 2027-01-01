// Pozycje w pikselach logicznych kamery. Panel ma stałą wysokość;
// dodatkowa wysokość okna trafia do areny, nie w puste miejsce pod przyciskami.
export function combatLayout(w,h,{grouped=false,largeBattle=false,skillCount=5,groupAuto=false}={}){
  const compact=w<700;
  const logW=compact?w-12:largeBattle?230:286;
  const logX=compact?6:0;
  const ax=compact?6:logW+12, aw=w-ax-(compact?6:12);
  const controlW=aw, controlX=ax+aw/2;
  const buttonW=Math.min(134,Math.max(76,Math.floor(aw*.23)));
  const actionX=ax+8+buttonW/2;
  const skillLeft=ax+buttonW+16,skillW=ax+aw-8-skillLeft;
  const cols=Math.min(skillCount,Math.max(1,Math.floor(skillW/54)));
  const rows=Math.ceil(skillCount/cols);
  const tileH=35, tileGap=4;
  const controlH=Math.max(groupAuto?138:120,78+rows*(tileH+tileGap));
  const controlTop=h-8-controlH;
  const logH=compact?(grouped?122:164):h-8;
  const logTop=compact?controlTop-logH-6:4;
  const arenaTop=compact?35:38;
  const arenaBottom=(compact?logTop:controlTop)-6;
  const arena={x:ax,y:arenaTop,width:aw,height:arenaBottom-arenaTop};
  const actionH=groupAuto?30:36;
  const buttons={
    attack:{x:actionX,y:controlTop+(groupAuto?50:53),w:buttonW,h:actionH},
    auto:{x:actionX,y:controlTop+(groupAuto?84:93),w:buttonW,h:actionH},
    ...(groupAuto?{groupAuto:{x:actionX,y:controlTop+118,w:buttonW,h:actionH}}:{})
  };
  const skillCenter=skillLeft+skillW/2;
  const step=Math.min(100,skillW/cols);
  const tiles=Array.from({length:skillCount},(_,i)=>{
    const row=Math.floor(i/cols),col=i%cols,count=Math.min(cols,skillCount-row*cols);
    return {x:skillCenter+(col-(count-1)/2)*step,y:controlTop+87+row*(tileH+tileGap),w:step-tileGap,h:tileH};
  });
  return {compact,logW,logX,logH,logTop,ax,aw,controlW,controlX,controlTop,controlH,arena,
    status:{x:controlX,y:controlTop+16,w:controlW-12,h:26},
    resource:{x:skillCenter,y:controlTop+42,w:Math.min(290,skillW),h:16},
    skillHeading:{x:skillCenter,y:controlTop+59,w:skillW},
    skillW,buttons,tiles};
}
