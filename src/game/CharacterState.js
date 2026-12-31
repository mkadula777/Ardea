import PlayerStats from '../player/PlayerStats.js';
import InventorySystem from '../items/InventorySystem.js';

// Postać powstaje poza UI. Ten sam model działa w przeglądarce i Node.js.
export function createCharacterState({id,nickname,profession='wojownik',starter=true,level=null}){
  const character=PlayerStats.createCharacter(nickname,profession);
  if(id) character.id=id;
  if(Number.isInteger(level)&&level>=15&&level<=200){
    PlayerStats.addExperience(character,50*(level-1)*level);
    PlayerStats.restoreResources(character);
  }
  const inventory=new InventorySystem(character,{starter});
  return {character,inventory};
}
