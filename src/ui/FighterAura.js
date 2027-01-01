// Poświata jest zwykłą teksturą Canvas z obrysem maski alfa sprite'a.
// Nie włączamy preFX/postFX: na niektórych GPU pipeline FX ukrywał
// całe sylwetki. Oryginalny sprite i jego kamera pozostają nietknięte.
export const AURA_COLORS=Object.freeze({available:0x7edcff,selected:0xffd77e});
export const SOCIAL_AURA_COLORS=Object.freeze({companion:0x60baff,enemy:0xff6666});
const SCALE=2,PAD=6;
let cacheSerial=0;
const cssColor=value=>'#'+value.toString(16).padStart(6,'0');
const newCanvas=(width,height)=>{
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  return canvas;
};

// Tworzymy mocny, jasny kontur oraz ciemny separujący brzeg i lekkie halo.
// Kolory nakładamy tylko na alfę klatki – nie tworzymy prostokątnego tła.
export function paintAuraMask(canvas,frame,w,h,kind,makeCanvas=newCanvas){
  const color=cssColor(SOCIAL_AURA_COLORS[kind]??AURA_COLORS[kind]),padding=PAD*SCALE;
  const mask=makeCanvas(w,h),maskCtx=mask.getContext('2d');
  const layer=makeCanvas(canvas.width,canvas.height),layerCtx=layer.getContext('2d');
  const out=canvas.getContext('2d');
  maskCtx.imageSmoothingEnabled=false;
  maskCtx.drawImage(frame.source.image,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,0,0,w,h);
  const pixels=maskCtx.getImageData?.(0,0,w,h)?.data;
  if(pixels&&!pixels.some((value,i)=>i%4===3&&value>0))throw new Error('Pusta maska sylwetki.');
  const expanded=(radius,fill,alpha)=>{
    maskCtx.globalCompositeOperation='source-in';
    maskCtx.fillStyle=fill;maskCtx.fillRect(0,0,w,h);
    layerCtx.clearRect(0,0,layer.width,layer.height);
    const r=radius*SCALE;
    // Dysk zamiast samych czterech przesunięć – ciągły kontur również
    // wokół przekątnych, kończyn i ostrych krawędzi pixelartowej grafiki.
    for(let dx=-r;dx<=r;dx+=SCALE)for(let dy=-r;dy<=r;dy+=SCALE){
      if(dx*dx+dy*dy<=r*r)layerCtx.drawImage(mask,padding+dx,padding+dy);
    }
    out.globalAlpha=alpha;out.drawImage(layer,0,0);
  };
  out.clearRect(0,0,canvas.width,canvas.height);
  if(SOCIAL_AURA_COLORS[kind]){
    expanded(5,color,.42);
    expanded(3,kind==='companion'?'#193452':'#572429',.80);
    expanded(2,color,.98);
  }
  else{
    expanded(5,color,kind==='selected'?.55:.30);
    expanded(kind==='selected'?4:3,'#182a36',.9);
    expanded(kind==='selected'?3:2,color,1);
  }
  // Wycinamy wnętrze, które rysuje właściwa postać. Widoczne zostają
  // tylko kontur i zewnętrzne halo, nawet przy półprzezroczystym sprite.
  out.globalAlpha=1;
  out.globalCompositeOperation='destination-out';
  out.drawImage(mask,padding,padding);
  out.globalCompositeOperation='source-over';
}

// Pokonany zachowuje wszystkie nieprzezroczyste piksele oryginalnej
// sylwetki. Jedynie kolory zamieniamy na lekko przyciemnioną szarość.
export function paintDefeatedFrame(canvas,frame){
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(frame.source.image,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,
    0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const data=pixels.data;
  let visible=false;
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue;
    visible=true;
    const luminance=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    const gray=Math.round(24+.72*luminance);
    data[i]=data[i+1]=data[i+2]=gray;
    // Alfa zostaje IDENTYCZNA: poległy nie staje się duchem.
  }
  if(!visible)throw new Error('Pusta klatka pokonanego.');
  ctx.putImageData(pixels,0,0);
}

// Jeden komplet w danym oknie walki dla identycznej klatki, skali i koloru.
// Wygenerowane tekstury usuwamy po zniszczeniu wszystkich obiektów areny.
export class AuraTextureCache{
  constructor(scene,makeCanvas=newCanvas){
    this.scene=scene;this.makeCanvas=makeCanvas;this.serial=Date.now().toString(36)+'-'+(++cacheSerial);
    this.entries=new Map();this.keys=new Set();
    this.onShutdown=()=>this.destroy();
    scene.events?.once('shutdown',this.onShutdown);
  }
  get(image,kind){
    const frame=image.frame,defeated=kind==='defeated';
    const w=defeated?frame?.cutWidth:Math.max(1,Math.round(image.displayWidth*SCALE));
    const h=defeated?frame?.cutHeight:Math.max(1,Math.round(image.displayHeight*SCALE));
    const manager=this.scene.textures;
    // Arkusze Ardei są zwykłymi, prostokątnymi przezroczystymi klatkami.
    // Dla nietypowego atlasu (obrót/przycięcie) zostawiamy bezpieczną aurę eliptyczną.
    if(!manager?.createCanvas||!frame?.source?.image||frame.rotated||frame.trimmed||
      !Number.isFinite(w)||!Number.isFinite(h)||!frame.cutWidth||!frame.cutHeight)return null;
    const cacheKey=JSON.stringify([image.texture?.key,frame.name,frame.cutX,frame.cutY,w,h,kind]);
    if(this.entries.has(cacheKey))return this.entries.get(cacheKey);
    const key='ardea-aura-'+this.serial+'-'+this.entries.size;
    let info=null;
    try{
      const width=defeated?w:w+2*PAD*SCALE,height=defeated?h:h+2*PAD*SCALE;
      const texture=manager.createCanvas(key,width,height);
      if(texture){
        this.keys.add(key);
        if(defeated)paintDefeatedFrame(texture.canvas,frame);
        else paintAuraMask(texture.canvas,frame,w,h,kind,this.makeCanvas);
        texture.refresh();
        info={key,width:defeated?width:width/SCALE,height:defeated?height:height/SCALE};
      }
    }catch{
      // Problem z teksturą (np. brak Canvas API) nie może ukryć sprite'a
      // ani przerwać walki. Poniżej działa zwykła geometria.
      if(this.keys.delete(key))manager.remove(key);
    }
    this.entries.set(cacheKey,info);return info;
  }
  destroy(){
    this.scene.events?.off('shutdown',this.onShutdown);
    for(const key of this.keys)this.scene.textures.remove(key);
    this.keys.clear();this.entries.clear();
  }
}

export function createFighterAura(scene,image,add,cache){
  let current=null,marked=false;
  const w=image.displayWidth??image.width,h=image.displayHeight??image.height;
  const x=image.x,y=image.y-h/2;
  const available=cache?.get(image,'available'),selected=cache?.get(image,'selected');
  // Przygaszone złoto pod stopami: wyłącznie zaznaczony cel,
  // bez pulsowania, bez wpływu na trafialność ani rozstawienie.
  const marker=scene.add.ellipse?add(scene.add.ellipse(image.x,image.y-1,
    Math.max(12,w*.88),Math.max(4,Math.min(8,h*.17)),0xa68038,.34)).setVisible(false):null;
  marker?.setStrokeStyle?.(2,0xe7bd65,.96);
  if(marker)scene.children?.moveBelow?.(marker,image);

  if(available&&selected){
    const halo=add(scene.add.image(x,y,available.key)).setOrigin(.5)
      .setDisplaySize(available.width,available.height).setFlipX(Boolean(image.flipX)).setVisible(false);
    halo.setFlipY?.(Boolean(image.flipY));
    scene.children?.moveBelow?.(halo,image);
    return {objects:[halo,...(marker?[marker]:[])],set(kind,chosen=false){
      const mark=kind==='selected'||chosen;
      if(kind===current&&mark===marked)return;
      current=kind;marked=mark;marker?.setVisible(mark);
      if(AURA_COLORS[kind]){
        const next=kind==='selected'?selected:available;
        halo.setTexture(next.key);halo.setDisplaySize(next.width,next.height);
        halo.setVisible(true);
      }else halo.setVisible(false);
    }};
  }
  // Awaryjnie płyta wokół CAŁEJ sylwetki: mocny kontur na ciemnej krawędzi,
  // widoczny także na jasnej trawie. Nadal bez żadnych efektów WebGL.
  const layers=[];
  for(const [pad,alpha,stroke] of [[13,.20,0],[8,.38,2]]){
    const halo=add(scene.add.ellipse(x,y,w+pad,h+pad,AURA_COLORS.available,alpha)).setVisible(false);
    scene.children?.moveBelow?.(halo,image);
    layers.push({halo,alpha,stroke});
  }
  return {objects:[...layers.map(l=>l.halo),...(marker?[marker]:[])],set(kind,chosen=false){
    const mark=kind==='selected'||chosen;
    if(kind===current&&mark===marked)return;
    current=kind;marked=mark;marker?.setVisible(mark);
    const color=AURA_COLORS[kind];
    for(const {halo,alpha,stroke} of layers){
      if(color){
        halo.setFillStyle?.(color,kind==='selected'?alpha*1.25:alpha);
        if(stroke)halo.setStrokeStyle?.(stroke,color,.95);
      }
      halo.setVisible(Boolean(color));
    }
  }};
}
