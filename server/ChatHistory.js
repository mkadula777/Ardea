// Tymczasowa historia na serwerze, oddzielna dla świata i każdej lokacji.
import {CHAT_HISTORY_MS,CHAT_HISTORY_LIMIT} from '../src/multiplayer/Protocol.js';

export class ChatHistory {
  constructor({clock=Date.now}={}){
    this.clock=clock;this.sequence=0;this.general=[];this.locals=new Map();
  }
  prune(now=this.clock()){
    const keep=row=>row.sentAt>now-CHAT_HISTORY_MS;
    this.general=this.general.filter(keep);
    for(const [key,rows] of this.locals){
      const recent=rows.filter(keep);
      if(recent.length)this.locals.set(key,recent);else this.locals.delete(key);
    }
  }
  add(player,command){
    const now=this.clock();this.prune(now);
    const mapKey=command.channel==='Lokalny'?player.mapKey:null;
    const message={type:'chat',id:++this.sequence,nickname:player.nickname,
      body:command.body,channel:command.channel,mapKey,sentAt:now};
    let rows=this.general;
    if(mapKey!==null){
      if(!this.locals.has(mapKey))this.locals.set(mapKey,[]);
      rows=this.locals.get(mapKey);
    }
    rows.push(message);
    if(rows.length>CHAT_HISTORY_LIMIT)rows.splice(0,rows.length-CHAT_HISTORY_LIMIT);
    return message;
  }
  snapshot(mapKey){
    const now=this.clock();this.prune(now);
    return {type:'chatHistory',mapKey,serverTime:now,
      messages:[...this.general,...(this.locals.get(mapKey)??[])].sort((a,b)=>a.id-b.id)};
  }
}
