import {mapInfo} from '../src/world/MapCatalog.js';
import {readFileSync} from 'node:fs';
import {MAP_KEY} from '../src/multiplayer/Protocol.js';
import {MAP_ASSETS,PLAYER_SPAWN,START_MAP_STATIC_OBSTACLES} from '../src/world/WorldEntities.js';
import {portalRect} from '../src/world/PortalGeometry.js';

// Współrzędne sprite'a gracza: origin 0.5; grafika 32x48; body 20x16, offset 6,32.
const CELL=8;
const BODY={left:-10,top:8,right:10,bottom:24};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const finiteRect=r=>[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>0&&r.height>0;
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const overlap=(a,b)=>a.left<b.x+b.width&&a.right>b.x&&a.top<b.y+b.height&&a.bottom>b.y;

export class WorldMap{
  constructor(source,{key=MAP_KEY,staticObstacles=[]}={}){
    const {width,height,tilewidth,tileheight}=source??{};
    if(![width,height,tilewidth,tileheight].every(n=>Number.isSafeInteger(n)&&n>0)||width*tilewidth>4096||height*tileheight>4096)
      throw new Error('Nieobsługiwane wymiary mapy testowej.');
    this.key=key;this.width=width*tilewidth;this.height=height*tileheight;this.info=mapInfo(key,source);
    this.portal=portalRect(source,key);
    if(this.width<40||this.height<56)throw new Error('Mapa jest za mała.');
    const layer=source.layers?.find(l=>l.type==='objectgroup'&&l.name==='kolizje');
    if(!Array.isArray(layer?.objects))throw new Error('Brak warstwy kolizje w mapie Tiled.');
    this.staticObstacles=[...layer.objects.filter(finiteRect),...staticObstacles.filter(finiteRect)]
      .map(({x,y,width,height})=>({x,y,width,height}));
    this.cols=Math.floor(this.width/CELL);this.rows=Math.floor(this.height/CELL);
    this.free=new Uint8Array(this.cols*this.rows);
    this.setDynamicObstacles([]);
    this.spawn=this.nearest(PLAYER_SPAWN);
    if(!this.spawn)throw new Error('Nie znaleziono bezpiecznego spawnu.');
  }
  setDynamicObstacles(rects){
    this.obstacles=[...this.staticObstacles,...rects.filter(finiteRect)];
    for(let i=0;i<this.free.length;i++){const p=this.point(i);this.free[i]=this.clear(p.x,p.y)?1:0;}
  }
  rectClear(r){
    if(!finiteRect(r)||r.x<0||r.y<0||r.x+r.width>this.width||r.y+r.height>this.height)return false;
    return !this.staticObstacles.some(o=>overlap({left:r.x,right:r.x+r.width,top:r.y,bottom:r.y+r.height},o));
  }
  clearSight(a,b){
    // Przecięcie odcinka z prostokątem; działa też dla bardzo cienkich ścian.
    return !this.staticObstacles.some(r=>{
      let lo=0,hi=1;
      for(const [v,d,min,max] of [[a.x,b.x-a.x,r.x,r.x+r.width],[a.y,b.y-a.y,r.y,r.y+r.height]]){
        if(d===0){if(v<=min||v>=max)return false;continue;}
        const t1=(min-v)/d,t2=(max-v)/d;
        lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
        if(lo>=hi)return false;
      }
      return lo<hi;
    });
  }
  point(i){return {x:(i%this.cols)*CELL+CELL/2,y:Math.floor(i/this.cols)*CELL+CELL/2};}
  clear(x,y){return this.axisClear(x,y,x,y);}
  axisClear(x,y,tx,ty){
    if(![x,y,tx,ty].every(Number.isFinite)||(x!==tx&&y!==ty))return false;
    const minX=Math.min(x,tx),maxX=Math.max(x,tx),minY=Math.min(y,ty),maxY=Math.max(y,ty);
    if(minX<16||maxX>this.width-16||minY<24||maxY>this.height-24)return false;
    const body={left:minX+BODY.left,right:maxX+BODY.right,top:minY+BODY.top,bottom:maxY+BODY.bottom};
    return !this.obstacles.some(r=>overlap(body,r));
  }
  nearest(p,accept=()=>true){
    let best=null,score=Infinity;
    for(let i=0;i<this.free.length;i++)if(this.free[i]){
      const q=this.point(i),d=distance(p,q);if(accept(q)&&d<score){best=q;score=d;}
    }
    return best;
  }
  spawnPoint(occupied=[]){
    return this.nearest(this.spawn,q=>occupied.every(p=>Math.hypot(p.x-q.x,p.y-q.y)>=32))??this.nearest(this.spawn);
  }
  // Łączy dowolną pozycję po ruchu klawiaturą z siatką bez cięcia rogów.
  entry(start){
    const gx=Math.floor(start.x/CELL),gy=Math.floor(start.y/CELL);
    let best=null;
    for(let y=Math.max(0,gy-2);y<=Math.min(this.rows-1,gy+2);y++)
      for(let x=Math.max(0,gx-2);x<=Math.min(this.cols-1,gx+2);x++){
        const i=y*this.cols+x;if(!this.free[i])continue;
        const p=this.point(i);
        for(const mid of [{x:p.x,y:start.y},{x:start.x,y:p.y}]){
          if(!this.axisClear(start.x,start.y,mid.x,mid.y)||!this.axisClear(mid.x,mid.y,p.x,p.y))continue;
          const score=distance(start,p);
          if(!best||score<best.score)best={i,score,path:[mid,p]};
        }
      }
    return best;
  }
  // BFS po małej mapie. Gdy cel jest w ścianie, wybieramy najbliższy osiągalny punkt.
  route(start,target){
    if(!this.clear(start.x,start.y))return [];
    const entry=this.entry(start);if(!entry)return [];
    const goal={x:clamp(target.x,16,this.width-16),y:clamp(target.y,24,this.height-24)};
    const gx=clamp(Math.floor(goal.x/CELL),0,this.cols-1),gy=clamp(Math.floor(goal.y/CELL),0,this.rows-1);
    const wanted=gy*this.cols+gx;
    const parent=new Int32Array(this.free.length).fill(-2);
    const queue=new Int32Array(this.free.length);let head=0,tail=0;
    queue[tail++]=entry.i;parent[entry.i]=-1;
    let best=entry.i,bestDistance=distance(this.point(best),goal);
    while(head<tail){
      const i=queue[head++],p=this.point(i);
      if(i===wanted){best=i;break;}
      const d=distance(p,goal);if(d<bestDistance){best=i;bestDistance=d;}
      const cx=i%this.cols,cy=Math.floor(i/this.cols);
      for(const [nx,ny] of [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]]){
        if(nx<0||ny<0||nx>=this.cols||ny>=this.rows)continue;
        const j=ny*this.cols+nx;if(parent[j]!==-2||!this.free[j])continue;
        const q=this.point(j);if(!this.axisClear(p.x,p.y,q.x,q.y))continue;
        parent[j]=i;queue[tail++]=j;
      }
    }
    const rev=[];for(let i=best;i!==entry.i;i=parent[i])rev.push(this.point(i));
    // Łączymy odcinki współliniowe, zachowujemy każde rzeczywiste skrzyżowanie.
    const path=[];
    for(const p of [...entry.path,...rev.reverse()]){
      const last=path.at(-1)??start;
      if(p.x===last.x&&p.y===last.y)continue;
      const prev=path.at(-2)??start;
      if(path.length&&((prev.x===last.x&&last.x===p.x&&(last.y-prev.y)*(p.y-last.y)>0)||
        (prev.y===last.y&&last.y===p.y&&(last.x-prev.x)*(p.x-last.x)>0)))path[path.length-1]=p;
      else path.push(p);
    }
    return path;
  }
  // Maksymalnie jeden prosty odcinek na krok. Nie da się przeskoczyć ściany.
  advance(p,dx,dy,limit){
    const tx=p.x+dx*limit,ty=p.y+dy*limit;
    if(this.axisClear(p.x,p.y,tx,ty))return {x:tx,y:ty};
    // Dojedź do przeszkody zamiast zatrzymać się kilka pikseli wcześniej.
    let lo=0,hi=limit;
    for(let i=0;i<12;i++){
      const n=(lo+hi)/2;
      if(this.axisClear(p.x,p.y,p.x+dx*n,p.y+dy*n))lo=n;else hi=n;
    }
    if(lo<0.01)return {x:p.x,y:p.y};
    return {x:p.x+dx*lo,y:p.y+dy*lo};
  }
}
export function loadWorldMap(file,key=MAP_KEY){
  if(!Object.hasOwn(MAP_ASSETS,key))throw new Error('Nieznana mapa: '+key);
  const path=file??new URL('../public'+MAP_ASSETS[key],import.meta.url);
  const source=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
  return new WorldMap(source,{key,staticObstacles:key===MAP_KEY?START_MAP_STATIC_OBSTACLES:[]});
}
export function loadWorldMaps(){
  return new Map(Object.keys(MAP_ASSETS).map(key=>[key,loadWorldMap(undefined,key)]));
}
