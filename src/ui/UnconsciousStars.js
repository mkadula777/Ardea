// Wyłącznie wygląd świata: zegar i stan nieprzytomności pozostają na serwerze.
const COUNT=3,PERIOD_MS=2600;
export function starOrbit(sprite,now,index){
  const phase=(now%PERIOD_MS)/PERIOD_MS*Math.PI*2+index*Math.PI*2/COUNT;
  // Przy obrocie postaci o 90° głowa wypada po prawej stronie.
  const head=sprite.x+sprite.displayHeight*.33;
  return {x:head+Math.cos(phase)*11,y:sprite.y-12+Math.sin(phase)*4,
    alpha:.66+.22*Math.sin(phase),rotation:phase};
}
export default class UnconsciousStars{
  constructor(scene){this.scene=scene;this.effects=new Map();}
  update(sprite,down,now){
    if(!down){this.remove(sprite);return;}
    let stars=this.effects.get(sprite);
    if(!stars){
      stars=Array.from({length:COUNT},(_,i)=>{
        const spark=this.scene.add.star(sprite.x,sprite.y,4,1.4,i===1?3.7:3,0xf5db91);
        this.scene.przeniesDoKamery(spark,this.scene.cameras.main);
        return spark;
      });
      this.effects.set(sprite,stars);
    }
    stars.forEach((star,i)=>{
      const p=starOrbit(sprite,now,i);
      star.setPosition(p.x,p.y).setAlpha(p.alpha).setRotation(p.rotation)
        .setDepth(sprite.depth+1).setVisible(sprite.visible);
    });
  }
  remove(sprite){
    this.effects.get(sprite)?.forEach(star=>star.destroy());
    this.effects.delete(sprite);
  }
  clear(){for(const sprite of this.effects.keys())this.remove(sprite);}
}
