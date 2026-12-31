// Pozycje i wariant HP wynikają z początkowej formacji, nie z liczby żywych.
// Każda strona ma własne kolumny bazowe i wysunięte. Podejście wizualne
// kończy się przed środkiem, ale zasięg ataku nadal ustala silnik walki.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

export function arenaHPMode(teamSize){
  return teamSize<=2?'full':teamSize<=4?'compact':'vertical';
}

export function arenaLayout(fight,area,{compact=false}={}){
  const {x,y,width,height}=area;
  const teams=['player','monster'];
  const groups=Object.fromEntries(teams.map(t=>[t,fight.formation(t)]));
  const all=teams.flatMap(t=>groups[t]);
  const hpMode=arenaHPMode(Math.max(...teams.map(t=>groups[t].length)));
  if(all.length===2){
    const hpW=Math.min(190,width*.28);
    return all.map(f=>{
      const left=f.team==='player';
      const centerX=x+width*(left?.25:.75);
      const oldTarget=x+width*(left?.75:.25)+(left?-1:1)*(hpW+14);
      const margin=hpW/2+8;
      const targetX=left
        ? clamp(oldTarget,centerX,x+width/2-margin)
        : clamp(oldTarget,x+width/2+margin,centerX);
      const cy=y+height*.5,nameY=y+height*(compact?.14:.45);
      const feetY=y+height*(compact?.68:.75),hpY=y+height*(compact?.85:.83);
      const hpH=compact?18:23;
      return {...f,x:centerX,y:cy,destX:targetX,destY:cy,
        nameY,feetY,spriteX:centerX,hpX:centerX,hpY,hpW,hpH,hpMode,
        hpLabelX:centerX,hpLabelY:hpY,hpLabelW:hpW-6,
        nameSize:compact?11:17,cellW:width/2-8,visualW:64,visualH:48,grouped:false,
        hitW:hpW+12,hitTop:nameY-(compact?9:13),hitBottom:hpY+hpH/2+3};
    });
  }

  const melee=Object.fromEntries(teams.map(t=>[t,groups[t].filter(f=>fight.mode(f.id).range==='melee')]));
  const rowsPerLane=fight.lineCapacity??3;
  const extraLanes=teams.some(t=>melee[t].length>rowsPerLane);
  const columns=extraLanes?8:6;
  const cellW=width/columns;
  const atColumn=column=>x+cellW*(column+.5);
  const rowY=(index,count)=>y+8+(height-16)*(index+.5)/Math.max(count,1);
  const homeColumn=(team,line)=>team==='player'?(line===1?1:0):(line===1?columns-2:columns-1);
  const advancedSlot=(team,index)=>{
    const count=melee[team].length;
    const lane=Math.floor(index/rowsPerLane),inLane=index%rowsPerLane;
    const laneCount=Math.min(rowsPerLane,count-lane*rowsPerLane);
    const col=team==='player'?2+lane:columns-3-lane;
    return {x:atColumn(col),y:rowY(inLane,laneCount)};
  };
  // Jeden rozmiar na całej arenie. Rezerwujemy miejsce także dla jednostek,
  // które dopiero wykonają krok, aby wszystkie miejsca były rozłączne.
  const maxRows=Math.max(1,...teams.flatMap(t=>[
    groups[t].filter(f=>f.line===1).length,
    groups[t].filter(f=>f.line===2).length,
    Math.min(rowsPerLane,melee[t].length)
  ]));
  const cellH=Math.min(hpMode==='full'?138:hpMode==='compact'?110:94,(height-16)/maxRows);
  const isVertical=hpMode==='vertical';
  const nameSize=cellH>=90?12:cellH>=68?11:10;
  const levelSize=cellH>=90?10:9;
  const headingH=nameSize+levelSize+5;
  const horizontalH=hpMode==='full'?16:12;
  const visualH=Math.min(48,Math.floor(cellH-headingH-(isVertical?12:horizontalH+4)-6));
  const sideSpace=isVertical?28:0;
  const visualW=Math.min(64,cellW-10-sideSpace);
  const hpW=isVertical?10:Math.min(hpMode==='full'?150:74,cellW-12);
  const hpH=isVertical?visualH-2:horizontalH;
  const bodyH=headingH+visualH+(isVertical?12:hpH+4);
  return all.map(f=>{
    const row=groups[f.team].filter(v=>v.line===f.line),index=row.findIndex(v=>v.id===f.id);
    const cx=atColumn(homeColumn(f.team,f.line)),cy=rowY(index,row.length);
    const meleeIndex=melee[f.team].findIndex(v=>v.id===f.id);
    const dest=meleeIndex>=0?advancedSlot(f.team,meleeIndex):{x:cx,y:cy};
    const top=cy-bodyH/2,feetY=top+headingH+visualH;
    const hpSide=f.team==='player'?-1:1;
    const spriteX=cx-hpSide*sideSpace/2;
    const hpX=isVertical?spriteX+hpSide*(visualW/2+hpW/2+3):cx;
    const hpY=isVertical?feetY-visualH/2:feetY+4+hpH/2;
    return {...f,x:cx,y:cy,destX:dest.x,destY:dest.y,
      nameY:top+nameSize/2,levelY:top+nameSize+2+levelSize/2,levelSize,
      feetY,spriteX,hpX,hpY,hpW,hpH,hpMode,hpSide,
      hpLabelX:hpX,hpLabelY:isVertical?feetY+6:hpY,
      hpLabelW:isVertical?sideSpace-2:hpW-4,
      nameSize,cellW,visualW,visualH,grouped:true,
      hitW:cellW-4,hitTop:top-2,hitBottom:top+bodyH+2};
  });
}
