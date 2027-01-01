import {SOCIAL_AURA_COLORS} from './FighterAura.js';
export function socialRelation(state,id){
  if(state?.friends?.some(f=>f.id===id&&f.confirmed===true))return 'companion';
  if(state?.enemies?.some(f=>f.id===id))return 'enemy';
  return null;
}
export function syncMapPlayerAura(scene,r,cache){
  const sprite=r.sprite,kind=r.relation;
  if(!kind){r.aura?.destroy();r.aura=null;return;}
  const info=cache.get(sprite,kind);
  if(!r.aura||r.auraImage!==Boolean(info)){
    r.aura?.destroy();
    r.aura=info?scene.add.image(sprite.x,sprite.y,info.key).setOrigin(.5):scene.add.ellipse(sprite.x,sprite.y,sprite.displayWidth+10,sprite.displayHeight+10,SOCIAL_AURA_COLORS[kind],.24);
    r.auraImage=Boolean(info);r.auraKey=null;
    for(const cam of scene.cameras.cameras)if(cam!==scene.cameras.main)cam.ignore(r.aura);
  }
  if(info){
    if(r.auraKey!==info.key){r.aura.setTexture(info.key).setDisplaySize(info.width,info.height);r.auraKey=info.key;}
    r.aura.setFlipX(Boolean(sprite.flipX)).setFlipY(Boolean(sprite.flipY));
  }else{
    r.aura.setFillStyle(SOCIAL_AURA_COLORS[kind],.24).setStrokeStyle(2,SOCIAL_AURA_COLORS[kind],.9);
  }
  r.aura.setPosition(sprite.x,sprite.y).setDepth(sprite.depth-.1).setVisible(sprite.visible);
}
