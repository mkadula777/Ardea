// Niewielki obraz z oryginalnych kafelków, tworzony raz na lokację.
// Nie odczytujemy bufora WebGL, nie zlecamy dodatkowego renderowania mapy
// i nie zmieniamy filtru ani tekstur głównej kamery.
export function buildThumbnail(map,createCanvas=()=>document.createElement('canvas')){
  const w=map.widthInPixels,h=map.heightInPixels;
  if(!(w>0&&h>0))return null;
  const scale=Math.min(1,384/Math.max(w,h));
  const canvas=createCanvas();
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  ctx.fillStyle='#39734a';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingEnabled=true;
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  const cache=new Map();
  const tilesets=(map.tilesets||[]).filter(t=>t.image);
  function source(gid){
    if(cache.has(gid))return cache.get(gid);
    const set=tilesets.find(t=>t.containsTileIndex(gid));
    const coord=set?.getTileTextureCoordinates(gid);
    const entry=set&&coord?{image:set.image.getSourceImage(),x:coord.x+(set.tileOffset?.x||0),
      y:coord.y+(set.tileOffset?.y||0),w:set.tileWidth,h:set.tileHeight}:null;
    cache.set(gid,entry);
    return entry;
  }
  for(const layer of map.layers||[]){
    if(layer.visible===false||layer.alpha===0)continue;
    ctx.save();
    // Gra tworzy warstwy w 0,0. Dla niezainstancjonowanych map
    // uwzględniamy przesunięcie warstwy zapisane w Tiled.
    ctx.translate(layer.tilemapLayer?.x??layer.x??0,layer.tilemapLayer?.y??layer.y??0);
    for(const row of layer.data||[])for(const tile of row||[]){
      if(!tile||tile.index<0||tile.visible===false||tile.alpha===0)continue;
      const s=source(tile.index);
      if(!s?.image||!(s.w>0&&s.h>0))continue;
      const x=tile.pixelX??tile.x*(map.tileWidth||32),y=tile.pixelY??tile.y*(map.tileHeight||32);
      ctx.globalAlpha=(layer.alpha??1)*(tile.alpha??1);
      if(tile.flipX||tile.flipY||tile.rotation){
        ctx.save();ctx.translate(x+s.w/2,y+s.h/2);
        if(tile.rotation)ctx.rotate(tile.rotation);
        ctx.scale(tile.flipX?-1:1,tile.flipY?-1:1);
        ctx.drawImage(s.image,s.x,s.y,s.w,s.h,-s.w/2,-s.h/2,s.w,s.h);
        ctx.restore();
      }else ctx.drawImage(s.image,s.x,s.y,s.w,s.h,x,y,s.w,s.h);
    }
    ctx.restore();
  }
  ctx.setTransform(1,0,0,1,0,0);
  return canvas;
}
