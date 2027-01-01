import {CHAT_HISTORY_LIMIT,CHAT_HISTORY_MS} from './Protocol.js';

// Model widoku czatu; przy wejściu na mapę serwer podaje pełny aktualny zakres.
// Nie zapisujemy wiadomości w localStorage, nie mieszamy różnych lokacji.
export default class ChatTranscript{
  constructor(mapKey,clock=Date.now){
    this.mapKey=mapKey;this.partyId=null;this.selfId=null;this.clock=clock;this.offset=0;this.rows=new Map();
  }
  now(){return this.clock()+this.offset;}
  valid(m){
    return m&&Number.isSafeInteger(m.id)&&typeof m.nickname==='string'&&
      typeof m.body==='string'&&Number.isFinite(m.sentAt)&&
      ((m.channel==='Ogólny'&&m.mapKey===null)||(m.channel==='Lokalny'&&m.mapKey===this.mapKey)||(m.channel==='Grupa'&&this.partyId&&m.partyId===this.partyId)||(m.channel==='Prywatny'&&m.mapKey===null&&this.selfId&&(m.senderId===this.selfId||m.recipientId===this.selfId)&&typeof m.recipientNickname==='string'));
  }
  setSelf(id){if(id===this.selfId)return false;this.selfId=id;this.rows.clear();return true;}
  setParty(id){
    if(id===this.partyId)return false;this.partyId=id;
    for(const [key,m] of this.rows)if(m.channel==='Grupa')this.rows.delete(key);
    return true;
  }
  setMap(key){
    if(key===this.mapKey)return false;
    this.mapKey=key;
    for(const [id,m] of this.rows)if(m.channel==='Lokalny')this.rows.delete(id);
    return true;
  }
  replace(packet){
    if(packet.mapKey!==this.mapKey||!Number.isFinite(packet.serverTime)||!Array.isArray(packet.messages))return false;
    this.offset=packet.serverTime-this.clock();
    this.rows.clear();
    for(const m of packet.messages)if(this.valid(m))this.rows.set(m.id,m);
    this.prune();return true;
  }
  add(m){
    if(!this.valid(m)||this.rows.has(m.id))return false;
    this.rows.set(m.id,m);this.prune();return this.rows.has(m.id);
  }
  prune(){
    const before=this.rows.size,cutoff=this.now()-CHAT_HISTORY_MS;
    for(const [id,m] of this.rows)if(m.sentAt<=cutoff)this.rows.delete(id);
    for(const channel of ['Ogólny','Lokalny','Grupa','Prywatny']){
      const rows=[...this.rows.values()].filter(m=>m.channel===channel).sort((a,b)=>a.id-b.id);
      for(const row of rows.slice(0,Math.max(0,rows.length-CHAT_HISTORY_LIMIT)))this.rows.delete(row.id);
    }
    return before!==this.rows.size;
  }
  messages(){
    this.prune();
    return [...this.rows.values()].sort((a,b)=>a.id-b.id).map(m=>({
      nick:m.nickname,body:m.body,channel:m.channel,sentAt:m.sentAt,id:m.id,...(m.channel==='Prywatny'?{senderId:m.senderId,recipientId:m.recipientId,recipientNickname:m.recipientNickname}:{})
    }));
  }
}
