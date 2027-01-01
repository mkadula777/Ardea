import {locationInfo} from '../src/ui/HUDLocation.js';
import {nicknameKey} from '../src/multiplayer/AuthProtocol.js';
import {randomUUID} from 'node:crypto';

export const PARTY_MAX=6;
export const PARTY_RANGE=30*32; // roboczo 30 kafelków, do balansu w testach
export const INVITE_MS=30000;
export const INVITE_NEARBY_RANGE=96;
const privacy=p=>p.character.social?.partyPrivacy??"all";
const friends=p=>p.character.social?.friends??[];
const confirmedFriends=p=>friends(p).filter(f=>f.confirmed===true);
const enemies=p=>p.character.social?.enemies??[];
const allows=(a,b)=>privacy(b)==="all"||privacy(b)==="friends"&&confirmedFriends(b).some(f=>f.id===a.id);

// Drużyna jest stanem sesji serwera, niezależnym od składu rozpoczętej walki.
export class WorldParty{
  constructor(world){this.world=world;this.parties=new Map();this.membership=new Map();this.invites=new Map();this.cooldowns=new Map();this.friendInvites=new Map();this.friendCooldowns=new Map();}
  party(id){return this.parties.get(this.membership.get(id))??null;}
  prune(now){
    for(const cooldowns of [this.cooldowns,this.friendCooldowns])for(const [key,until] of cooldowns)if(now>=until)cooldowns.delete(key);
    for(const pending of [this.invites,this.friendInvites])for(const [id,i] of pending)
      if(now>=i.expiresAt||!this.world.players.has(i.from)||!this.world.players.has(id))pending.delete(id);
  }
  locked(id){return Boolean(this.world.players.get(id)?.combat||this.world.offlinePlayers.get(id)?.combat);}
  invite(from,to,now){
    this.prune(now);
    const a=this.world.players.get(from),b=this.world.players.get(to),party=this.party(from);
    if(!a||!b||from===to||a.mapKey!==b.mapKey||this.locked(from)||this.locked(to)||
      !allows(a,b)||this.party(to)||party&&(party.leader!==from||party.ids.length>=PARTY_MAX))return false;
    const previous=this.invites.get(to);
    const key=from+":"+to;
    if(previous||this.cooldowns.has(key))return false;
    this.cooldowns.set(key,now+INVITE_MS);
    this.invites.set(to,{from,token:randomUUID(),expiresAt:now+INVITE_MS});return true;
  }
  respond(to,token,accept,now){
    this.prune(now);
    const i=this.invites.get(to);
    if(!i||i.token!==token)return false;
    this.invites.delete(to);
    if(!accept)return true;
    const a=this.world.players.get(i.from),b=this.world.players.get(to);
    let party=this.party(i.from);
    if(!a||!b||a.mapKey!==b.mapKey||this.locked(i.from)||this.locked(to)||!allows(a,b)||this.party(to)||
      party&&(party.leader!==i.from||party.ids.length>=PARTY_MAX))return false;
    if(!party){
      party={id:randomUUID(),leader:a.id,ids:[a.id]};
      this.parties.set(party.id,party);this.membership.set(a.id,party.id);
    }
    party.ids.push(to);this.membership.set(to,party.id);
    return true;
  }
  remove(id,{force=false}={}){
    const party=this.party(id);
    if(!party||!force&&this.locked(id))return false;
    this.membership.delete(id);party.ids=party.ids.filter(x=>x!==id);
    if(party.ids.length<2){
      for(const member of party.ids)this.membership.delete(member);
      this.parties.delete(party.id);
    }else if(party.leader===id){
      party.leader=party.ids.find(x=>this.world.players.has(x))??party.ids[0];
    }
    for(const [target,i] of this.invites)if(target===id||i.from===id)this.invites.delete(target);
    return true;
  }
  disconnect(id,retained=false){
    for(const pending of [this.invites,this.friendInvites])for(const [target,i] of pending)if(target===id||i.from===id)pending.delete(target);
    if(!retained)this.remove(id,{force:true});
  }
  inviteNearby(p,now){
    let sent=0;
    for(const q of this.world.players.values())if(q!==p&&q.mapKey===p.mapKey&&Math.hypot(p.x-q.x,p.y-q.y)<=INVITE_NEARBY_RANGE)
      if(this.invite(p.id,q.id,now))sent++;
    return sent>0;
  }
  findById(id){return this.world.players.get(id)??this.world.offlinePlayers.get(id)??this.world.contactStore?.findContactById(id)??null;}
  findByNick(nickname){
    const key=nicknameKey(nickname);
    const q=[...this.world.players.values(),...this.world.offlinePlayers.values()].find(x=>nicknameKey(x.nickname)===key);
    return q??this.world.contactStore?.findContactByNickname(nickname)??null;
  }
  socialCopy(p){return structuredClone(p.character.social??{partyPrivacy:'all',friends:[]});}
  // Zmiana wzajemnej relacji jest zapisywana dla obu stron w jednej transakcji.
  commitSocial(changes){
    try{this.world.contactStore?.saveSocialMany(changes);}catch(error){console.error('Błąd zapisu kontaktów:',error.message);return false;}
    for(const {player,social} of changes){
      player.character.social=social;
      const live=this.world.players.get(player.id)??this.world.offlinePlayers.get(player.id);
      if(live){
        this.world.combat.touch(live);
        const i=this.invites.get(live.id),from=i&&this.world.players.get(i.from);
        if(from&&!allows(from,live))this.invites.delete(live.id);
      }
    }
    return true;
  }
  friendInvite(p,q,now){
    this.prune(now);
    if(!q||!this.world.players.has(q.id)||q.id===p.id||this.locked(p.id)||
      friends(p).length>=100&&!friends(p).some(f=>f.id===q.id)||friends(q).length>=100&&!friends(q).some(f=>f.id===p.id)||
      confirmedFriends(p).some(f=>f.id===q.id)&&confirmedFriends(q).some(f=>f.id===p.id)||
      this.friendInvites.has(q.id)||this.friendInvites.get(p.id)?.from===q.id||this.friendCooldowns.has(p.id+':'+q.id))return false;
    this.friendCooldowns.set(p.id+':'+q.id,now+INVITE_MS);
    this.friendInvites.set(q.id,{from:p.id,token:randomUUID(),expiresAt:now+INVITE_MS});return true;
  }
  friendRespond(p,cmd,now){
    this.prune(now);const i=this.friendInvites.get(p.id);
    if(!i||i.token!==cmd.token)return false;
    const q=this.world.players.get(i.from);this.friendInvites.delete(p.id);
    if(!cmd.accept)return true;
    if(!q||this.locked(p.id)||this.locked(q.id)||
      friends(p).length>=100&&!friends(p).some(f=>f.id===q.id)||friends(q).length>=100&&!friends(q).some(f=>f.id===p.id))return false;
    const changes=[p,q].map(player=>{
      const other=player===p?q:p,social=this.socialCopy(player);
      social.friends=social.friends.filter(f=>f.id!==other.id);social.friends.push({id:other.id,nickname:other.nickname,confirmed:true});
      if(social.enemies)social.enemies=social.enemies.filter(f=>f.id!==other.id);
      return {player,social};
    });
    return this.commitSocial(changes);
  }
  socialAction(p,cmd,now){
    if(this.locked(p.id))return false;
    const social=this.socialCopy(p);
    if(cmd.type==='partyPrivacy'){
      if(!['all','friends','none'].includes(cmd.mode))return false;
      social.partyPrivacy=cmd.mode;return this.commitSocial([{player:p,social}]);
    }
    const byNick=cmd.type==='friendAddByNick'||cmd.type==='enemyAddByNick';
    const q=byNick?this.findByNick(cmd.nickname):this.findById(cmd.targetId);
    if(cmd.type==='friendAdd'||cmd.type==='friendAddByNick')return this.friendInvite(p,q,now);
    const id=q?.id??cmd.targetId;
    if(!id||id===p.id)return false;
    const changes=[{player:p,social}];
    const removeReciprocal=()=>{
      social.friends=social.friends.filter(f=>f.id!==id);
      if(q&&friends(q).some(f=>f.id===p.id)){
        const other=this.socialCopy(q);other.friends=other.friends.filter(f=>f.id!==p.id);
        changes.push({player:q,social:other});
      }
    };
    switch(cmd.type){
      case 'friendRemove':
        if(!social.friends.some(f=>f.id===id))return false;
        removeReciprocal();break;
      case 'enemyAdd':case 'enemyAddByNick':{
        const list=social.enemies??[];
        if(!q||list.length>=100||list.some(f=>f.id===id))return false;
        social.enemies=[...list,{id,nickname:q.nickname}];removeReciprocal();break;
      }
      case 'enemyRemove':{
        const list=social.enemies??[];
        if(!list.some(f=>f.id===id))return false;
        social.enemies=list.filter(f=>f.id!==id);break;
      }
      default:return false;
    }
    if(!this.commitSocial(changes))return false;
    // Nowe oznaczenie wroga anuluje oczekujące zaproszenie od niego.
    if(cmd.type.startsWith('enemyAdd')){
      if(this.friendInvites.get(p.id)?.from===id)this.friendInvites.delete(p.id);
      if(this.friendInvites.get(id)?.from===p.id)this.friendInvites.delete(id);
    }
    return true;
  }
  command(p,cmd,now){
    switch(cmd.type){
      case 'partyPrivacy':case 'friendAdd':case 'friendAddByNick':case 'friendRemove':case 'enemyAdd':case 'enemyAddByNick':case 'enemyRemove':return this.socialAction(p,cmd,now);
      case 'friendRespond':return this.friendRespond(p,cmd,now);
      case 'partyInviteNearby':return this.inviteNearby(p,now);
      case 'partyInvite':return this.invite(p.id,cmd.targetId,now);
      case 'partyRespond':return this.respond(p.id,cmd.token,cmd.accept,now);
      case 'partyLeave':return this.remove(p.id);
      case 'partyKick':{
        const party=this.party(p.id);
        return Boolean(party&&party.leader===p.id&&cmd.targetId!==p.id&&party.ids.includes(cmd.targetId)&&
          !this.locked(p.id)&&this.remove(cmd.targetId));
      }
      default:return false;
    }
  }
  participants(p,m){
    const party=this.party(p.id);
    if(!party)return [p];
    return [p,...party.ids.filter(id=>id!==p.id).map(id=>this.world.players.get(id)).filter(q=>
      q&&q.mapKey===m.mapKey&&!q.combat&&!this.world.recovery.active(q)&&!q.lootDelivery?.pending.length&&q.character.resources.hp.current>0&&
      Math.hypot(q.x-m.x,q.y-m.y)<=PARTY_RANGE)];
  }
  view(id){
    const p=this.world.players.get(id),party=this.party(id),i=this.invites.get(id),fi=this.friendInvites.get(id);
    return {friendInvite:fi?{token:fi.token,from:fi.from,nickname:this.world.players.get(fi.from)?.nickname??'Gracz',remainingMs:Math.max(0,fi.expiresAt-this.world.now)}:null,privacy:p?privacy(p):'all',friends:p?friends(p).map(f=>{
      const confirmed=f.confirmed===true,q=confirmed?this.world.players.get(f.id):null,info=q&&this.world.maps.get(q.mapKey)?.info;
      return {...f,confirmed,online:Boolean(q),appearance:{texture:'hero',frame:0},...(q?{nickname:q.nickname,level:q.character.level,mapKey:q.mapKey,
        location:locationInfo(info?.name??q.mapKey,{x:q.x,y:q.y+16},info),inCombat:Boolean(q.combat)}:{})};
    }):[],enemies:p?enemies(p).map(f=>({...f,online:this.world.players.has(f.id),appearance:{texture:'hero',frame:0}})):[],party:party?{id:party.id,leader:party.leader,members:party.ids.map(pid=>{
      const online=this.world.players.get(pid),p=online??this.world.offlinePlayers.get(pid);
      return {id:pid,nickname:p?.nickname??'Gracz',level:p?.character.level??1,online:Boolean(online),
        mapKey:p?.mapKey??null,inCombat:Boolean(p?.combat),appearance:{texture:'hero',frame:0}};
    })}:null,invite:i?{token:i.token,from:i.from,nickname:this.world.players.get(i.from)?.nickname??'Gracz',remainingMs:Math.max(0,i.expiresAt-this.world.now)}:null};
  }
}
