import {itemDefinition} from '../items/ItemCatalog.js';
// Przedmioty wyrzucone na mapę są normalnymi obiektami świata, a nie
// częścią łupu oczekującego (ten po upływie 20 sekund przepada).
export default class GroundDropView{
  constructor(scene,pick){
    this.scene=scene;this.pick=pick;this.views=new Map();
    scene.events.once('shutdown',()=>this.clear());
  }
  clear(){for(const v of this.views.values()){v.icon.destroy();v.label.destroy();}this.views.clear();}
  sync(entries){
    const s=this.scene,known=new Set();
    for(const entry of entries??[]){
      const def=itemDefinition(entry.itemId);
      if(!def||entry.mapKey!==s.currentMapKey)continue;
      known.add(entry.id);
      if(this.views.has(entry.id))continue;
      const icon=s.textures.exists(def.texture)?s.add.image(entry.x,entry.y,def.texture).setDisplaySize(22,22):
        s.add.rectangle(entry.x,entry.y,18,18,0xc0a575).setStrokeStyle(1,0x423221);
      icon.setDepth(entry.y+12).setInteractive({useHandCursor:true});
      const label=s.add.text(entry.x,entry.y-16,def.name+(entry.quantity>1?' ×'+entry.quantity:''),{
        fontFamily:'Arial',fontSize:'11px',color:'#f5e7cc',backgroundColor:'#221b14',padding:{x:4,y:2}
      }).setOrigin(.5,1).setVisible(false).setDepth(entry.y+14);
      for(const c of s.cameras.cameras)if(c!==s.cameras.main)c.ignore([icon,label]);
      icon.on('pointerover',()=>label.setVisible(!s.combatPanel));
      icon.on('pointerout',()=>label.setVisible(false));
      icon.on('pointerdown',(pointer,lx,ly,event)=>{event.stopPropagation();if(!s.combatPanel&&pointer.leftButtonDown())this.pick(entry);});
      this.views.set(entry.id,{icon,label});
    }
    for(const [id,v] of this.views)if(!known.has(id)){v.icon.destroy();v.label.destroy();this.views.delete(id);}
  }
}
