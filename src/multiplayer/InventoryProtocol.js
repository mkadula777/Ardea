import {BAG_COUNT,BAG_SIZE} from '../items/InventorySystem.js';
import {SLOT_NAMES} from '../items/ItemCatalog.js';

const page=p=>Number.isSafeInteger(p)&&p>=0&&p<BAG_COUNT;
const cell=(p,i)=>page(p)&&Number.isSafeInteger(i)&&i>=0&&i<BAG_SIZE;

// Klient wskazuje miejsca i intencję, nigdy ilość, bonusy, HP czy ID postaci.
// Wersja modelu zapobiega wykonaniu starego polecenia na zmienionej torbie.
export function parseInventoryCommand(x){
  if(x?.type!=='inventory'||!Number.isSafeInteger(x.requestId)||x.requestId<1||
    !Number.isSafeInteger(x.version)||x.version<0)return null;
  const base={type:'inventory',requestId:x.requestId,version:x.version,action:x.action};
  switch(x.action){
    case 'destroy':
    case 'drop':
    case 'activate':
      return cell(x.page,x.index)?{...base,page:x.page,index:x.index}:null;
    case 'pickup':
      return typeof x.dropId==='string'&&x.dropId.length===36?{...base,dropId:x.dropId}:null;
    case 'move':
      return cell(x.page,x.index)&&cell(x.toPage,x.toIndex)?
        {...base,page:x.page,index:x.index,toPage:x.toPage,toIndex:x.toIndex}:null;
    case 'moveToPage':
      return cell(x.page,x.index)&&page(x.toPage)?
        {...base,page:x.page,index:x.index,toPage:x.toPage}:null;
    case 'unequip':
      if(typeof x.key!=='string'||!Object.hasOwn(SLOT_NAMES,x.key))return null;
      if(x.toPage===undefined&&x.toIndex===undefined)return {...base,key:x.key};
      return cell(x.toPage,x.toIndex)?{...base,key:x.key,toPage:x.toPage,toIndex:x.toIndex}:null;
    default:return null;
  }
}
