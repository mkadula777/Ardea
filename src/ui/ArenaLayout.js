// Pozycje i wariant HP wynikają z początkowej formacji, nie z liczby żywych.
// Każda strona ma własne kolumny bazowe i wysunięte. Podejście wizualne
// kończy się przed środkiem, ale zasięg ataku nadal ustala silnik walki.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

export function arenaHPMode(teamSize){
  return teamSize<=2?'full':teamSize<=4?'compact':'vertical';
}

export function arenaLayout(fight,area,{compact=false,classic=false}={}){
  const {x,y,width,height}=area;
  const teams=['player','monster'];
  const groups=Object.fromEntries(teams.map(t=>[t,fight.formation(t)]));
  const all=teams.flatMap(t=>groups[t]);
  const special=all.some(f=>f.team==='monster'&&['alpha','lord','phantom'].includes(fight.actor(f.id)?.rank??fight.actor(f.id)?.type));
  const rankSpace=special?11:0;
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
        nameY,rankY:nameY+(compact?11:17),feetY,spriteX:centerX,hpX:centerX,hpY,hpW,hpH,hpMode,
        hpLabelX:centerX,hpLabelY:hpY,hpLabelW:hpW-6,
        nameSize:compact?11:17,cellW:width/2-8,visualW:64,visualH:48,grouped:false,
        hitW:hpW+12,hitTop:nameY-(compact?9:13),hitBottom:hpY+hpH/2+3};
    });
  }

  // Próba szerokiej formacji: najwyżej sześć w jednej linii. Układ
  // logiczny silnika (linia 1/2, zasięg, podejście) pozostaje nietknięty.
  // Przy zbyt małym polu zachowujemy dotychczasowe, rzadsze ustawienie.
  const largest=Math.max(...teams.map(t=>groups[t].length));
  if(!classic&&largest>=5&&largest<=6&&width>=550&&height>=410)
    return wideFormation(fight,area,groups,teams,rankSpace);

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
  const headingH=nameSize+levelSize+5+rankSpace;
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
      nameY:top+nameSize/2,levelY:top+nameSize+2+levelSize/2,levelSize,rankY:top+nameSize+levelSize+7,
      feetY,spriteX,hpX,hpY,hpW,hpH,hpMode,hpSide,
      hpLabelX:hpX,hpLabelY:isVertical?feetY+6:hpY,
      hpLabelW:isVertical?sideSpace-2:hpW-4,
      nameSize,cellW,visualW,visualH,grouped:true,
      hitW:cellW-4,hitTop:top-2,hitBottom:top+bodyH+2};
  });
}

// Przeplatamy rzeczywistą pierwszą i drugą linię, dzięki czemu różnicę
// głębokości widać jako 16 pikseli (pół kafelka). Zawsze te same Y
// przed/po podejściu, bez tasowania ocalałych jednostek.
function staggeredOrder(row){
  const front=row.filter(f=>f.line===1),back=row.filter(f=>f.line===2),ordered=[];
  for(let i=0;i<Math.max(front.length,back.length);i++){
    if(front[i])ordered.push(front[i]);
    if(back[i])ordered.push(back[i]);
  }
  return ordered;
}
function wideFormation(fight,area,groups,teams,rankSpace){
  const {x,y,width,height}=area;
  const cellW=width/6,hitW=Math.min(132,cellW-22);
  const atColumn=col=>x+cellW*(col+.5);
  const split=Object.fromEntries(teams.map(t=>[t,{
    melee:staggeredOrder(groups[t].filter(f=>fight.mode(f.id).range==='melee')),
    ranged:staggeredOrder(groups[t].filter(f=>fight.mode(f.id).range!=='melee'))
  }]));
  const maxRows=Math.max(1,...teams.flatMap(t=>Object.values(split[t]).map(r=>r.length)));
  const cellH=(height-16)/maxRows;
  // W wysokiej formacji nick i poziom leżą w jednym wierszu,
  // aby nie zmniejszać sylwetek bardziej niż potrzeba.
  const nameSize=cellH>=82?12:11,levelSize=9,headingH=nameSize+4+rankSpace;
  const visualH=Math.min(48,Math.floor(cellH-headingH-11-6));
  const visualW=Math.min(64,hitW-38),hpW=10,hpH=visualH-2;
  const sideSpace=28,bodyH=headingH+visualH+11;
  return teams.flatMap(team=>groups[team].map(f=>{
    const melee=fight.mode(f.id).range==='melee',row=split[team][melee?'melee':'ranged'];
    const index=row.findIndex(u=>u.id===f.id),left=team==='player';
    const direction=left?1:-1,stagger=(f.line===1?8:-8)*direction;
    const col=left?(melee?1:0):(melee?4:5),advance=left?2:3;
    const cx=atColumn(col)+stagger,cy=y+8+(height-16)*(index+.5)/row.length;
    const destX=melee?atColumn(advance)+stagger:cx;
    const top=cy-bodyH/2,feetY=top+headingH+visualH;
    const hpSide=left?-1:1,spriteX=cx-hpSide*sideSpace/2;
    const hpX=spriteX+hpSide*(visualW/2+hpW/2+3);
    return {...f,x:cx,y:cy,destX,destY:cy,nameY:top+nameSize/2,
      levelY:top+nameSize+1+levelSize/2,levelSize,rankY:top+nameSize+1+levelSize/2,feetY,spriteX,hpX,hpY:feetY-visualH/2,
      hpW,hpH,hpMode:'vertical',hpSide,hpLabelX:hpX,hpLabelY:feetY+5,hpLabelW:sideSpace-2,
      nameSize,cellW:hitW+4,visualW,visualH,grouped:true,wideFormation:true,
      hitW,hitTop:top-1,hitBottom:top+bodyH+1};
  }));
}
