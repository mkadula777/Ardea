// Jedno kliknięcie otwiera dotychczasowe menu, dwa – wywołują jedną
// operację activate. Tylko rzeczywiste, obsługiwane przez katalog mikstury.
export const QUICK_USE_MS=300;
export const quickUsable=(target,definition)=>target?.kind==='bag'&&Boolean(definition?.heal);
export class QuickUseClick {
  pending=null;
  clear(){this.pending=null;}
  matches(target,entry){
    const p=this.pending;
    return Boolean(p&&p.target===target&&entry&&p.id===entry.id&&p.quantity===entry.quantity);
  }
  click(target,entry,point,now){
    if(this.matches(target,entry)&&now<=this.pending.deadline){
      this.clear();return 'use';
    }
    this.pending={target,id:entry.id,quantity:entry.quantity,point,deadline:now+QUICK_USE_MS};
    return 'wait';
  }
  take(now){
    if(!this.pending||now<this.pending.deadline)return null;
    const pending=this.pending;this.clear();return pending;
  }
}
