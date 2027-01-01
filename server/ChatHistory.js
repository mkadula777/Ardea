// Tymczasowa historia na serwerze, oddzielna dla świata i każdej lokacji.
import {CHAT_HISTORY_MS,CHAT_HISTORY_LIMIT} from '../src/multiplayer/Protocol.js';

export class ChatHistory {
  constructor({clock=Date.now}={}){
    this.clock=clock;this.sequence=0;this.general=[];this.locals=new Map();this.parties=new Map();this.privates=new Map();
  }
  prune(now=this.clock()){
    const keep=row=>row.sentAt>now-CHAT_HISTORY_MS;
    this.general=this.general.filter(keep);
    for(const store of [this.locals,this.parties,this.privates])for(const [key,rows] of store){
      const recent=rows.filter(keep);
      if(recent.length)store.set(key,recent);else store.delete(key);
    }
  }
  add(player,command,partyId=null){
    if(command.channel==='Prywatny')throw new Error('Użyj addPrivate.');
    const now=this.clock();this.prune(now);
    const mapKey=command.channel==='Lokalny'?player.mapKey:null;
    const message={type:'chat',id:++this.sequence,nickname:player.nickname,
      body:command.body,channel:command.channel,mapKey,sentAt:now,...(command.channel==='Grupa'?{partyId}:{})};
    let rows=this.general;
    if(command.channel==='Grupa'){
      if(!partyId)throw new Error('Brak drużyny.');
      if(!this.parties.has(partyId))this.parties.set(partyId,[]);
      rows=this.parties.get(partyId);
    }else if(mapKey!==null){
      if(!this.locals.has(mapKey))this.locals.set(mapKey,[]);
      rows=this.locals.get(mapKey);
    }
    rows.push(message);
    if(rows.length>CHAT_HISTORY_LIMIT)rows.splice(0,rows.length-CHAT_HISTORY_LIMIT);
    return message;
  }
  addPrivate(sender,recipient,command){
    if(!sender||!recipient||sender.id===recipient.id)throw new Error('Nieprawidłowy odbiorca.');
    const now=this.clock();this.prune(now);
    const message={type:'chat',id:++this.sequence,nickname:sender.nickname,body:command.body,channel:'Prywatny',mapKey:null,sentAt:now,
      senderId:sender.id,recipientId:recipient.id,recipientNickname:recipient.nickname};
    for(const id of [sender.id,recipient.id]){
      const rows=this.privates.get(id)??[];rows.push(message);if(rows.length>CHAT_HISTORY_LIMIT)rows.shift();this.privates.set(id,rows);
    }
    return message;
  }
  snapshot(mapKey,partyId=null,selfId=null){
    const now=this.clock();this.prune(now);
    return {type:'chatHistory',mapKey,serverTime:now,
      messages:[...this.general,...(this.locals.get(mapKey)??[]),...(partyId?this.parties.get(partyId)??[]:[]),...(selfId?this.privates.get(selfId)??[]:[])].sort((a,b)=>a.id-b.id)};
  }
}
