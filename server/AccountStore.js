import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createCharacterState} from '../src/game/CharacterState.js';
import {PLAYER_SPAWN} from '../src/world/WorldEntities.js';
import {nicknameKey} from '../src/multiplayer/AuthProtocol.js';

export const DEFAULT_DB_PATH=fileURLToPath(new URL('../data/ardea.sqlite',import.meta.url));
const derive=promisify(scrypt);
const hashPassword=(password,salt)=>derive(password,salt,64,{N:16384,r:8,p:1,maxmem:32*1024*1024});
const DUMMY_SALT=randomBytes(16), DUMMY_HASH=randomBytes(64);

// Jedno konto ma jedną postać. Loginy i nicki są unikalne bez rozróżniania
// wielkości liter. Hasło to wyłącznie losowo solony skrót scrypt (nie w JSON).
export class AccountStore {
  constructor(path=DEFAULT_DB_PATH){
    if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});
    this.db=new DatabaseSync(path);this.closed=false;
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE,
        password_salt BLOB NOT NULL, password_hash BLOB NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS characters (
        id TEXT PRIMARY KEY, account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id),
        nickname_key TEXT NOT NULL UNIQUE, state_json TEXT NOT NULL,
        map_key TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL,
        recovery_until INTEGER, updated_at INTEGER NOT NULL
      );
    `);
    this.getAccount=this.db.prepare('SELECT id,password_salt,password_hash FROM accounts WHERE login=?');
    this.getCharacter=this.db.prepare('SELECT * FROM characters WHERE account_id=?');
    this.getNickname=this.db.prepare('SELECT id FROM characters WHERE nickname_key=?');
    this.contactById=this.db.prepare('SELECT id,account_id,state_json FROM characters WHERE id=?');
    this.updateSocial=this.db.prepare("UPDATE characters SET state_json=json_set(state_json,'$.social',json(?)),updated_at=? WHERE id=?");
    this.insertAccount=this.db.prepare('INSERT INTO accounts VALUES (?,?,?,?,?)');
    this.insertCharacter=this.db.prepare('INSERT INTO characters VALUES (?,?,?,?,?,?,?,?,?)');
    this.updateCharacter=this.db.prepare('UPDATE characters SET state_json=?,map_key=?,x=?,y=?,recovery_until=?,updated_at=? WHERE id=? AND account_id=?');
  }
  materialize(accountId){
    const row=this.getCharacter.get(accountId);
    if(!row)throw new Error('Brak postaci przypisanej do konta.');
    const character=JSON.parse(row.state_json);
    if(character.id!==row.id)throw new Error('Niepoprawna tożsamość postaci w bazie.');
    return {accountId,character,mapKey:row.map_key,x:row.x,y:row.y,recoveryUntilEpoch:row.recovery_until};
  }
  findContactById(id){
    const row=this.contactById.get(id);if(!row)return null;
    const character=JSON.parse(row.state_json);
    return {id:row.id,nickname:character.nickname,accountId:row.account_id,character};
  }
  findContactByNickname(nickname){
    const row=this.getNickname.get(nicknameKey(nickname));return row?this.findContactById(row.id):null;
  }
  saveSocialMany(changes){
    this.db.exec('BEGIN IMMEDIATE');
    try{
      for(const {player,social} of changes){
        if(!player.accountId)continue;
        if(this.updateSocial.run(JSON.stringify(social),Date.now(),player.id).changes!==1)throw new Error('Zapis kontaktów: brak postaci.');
      }
      this.db.exec('COMMIT');
    }catch(error){this.db.exec('ROLLBACK');throw error;}
  }
  async register({login,password,nickname,profession}){
    const salt=randomBytes(16),hash=await hashPassword(password,salt);
    if(this.closed)throw new Error('Baza zamknięta.');
    const accountId=randomUUID(),id=randomUUID(),now=Date.now();
    const {character}=createCharacterState({id,nickname,profession});
    const key=nicknameKey(nickname);
    this.db.exec('BEGIN IMMEDIATE');
    try{
      if(this.getAccount.get(login)){this.db.exec('ROLLBACK');return {error:'Ten login jest już zajęty.'};}
      if(this.getNickname.get(key)){this.db.exec('ROLLBACK');return {error:'Ten nick jest już zajęty.'};}
      this.insertAccount.run(accountId,login,salt,hash,now);
      this.insertCharacter.run(id,accountId,key,JSON.stringify(character),PLAYER_SPAWN.mapKey,
        PLAYER_SPAWN.x,PLAYER_SPAWN.y,null,now);
      this.db.exec('COMMIT');
    }catch(error){this.db.exec('ROLLBACK');throw error;}
    return {record:{...this.materialize(accountId),isNew:true}};
  }
  async login({login,password}){
    if(this.closed)throw new Error('Baza zamknięta.');
    const row=this.getAccount.get(login);
    const actual=await hashPassword(password,row?.password_salt??DUMMY_SALT);
    const correct=timingSafeEqual(Buffer.from(actual),Buffer.from(row?.password_hash??DUMMY_HASH));
    if(this.closed)throw new Error('Baza zamknięta.');
    return row&&correct?{record:this.materialize(row.id)}:{error:'Nieprawidłowy login lub hasło.'};
  }
  save(p){
    if(!p.accountId)return;
    const result=this.updateCharacter.run(JSON.stringify(p.character),p.mapKey,p.x,p.y,
      p.recoveryUntilEpoch??null,Date.now(),p.id,p.accountId);
    if(result.changes!==1)throw new Error('Zapis nie znalazł przypisanej postaci.');
  }
  saveMany(players){
    this.db.exec('BEGIN IMMEDIATE');
    try{for(const p of players)this.save(p);this.db.exec('COMMIT');}
    catch(error){this.db.exec('ROLLBACK');throw error;}
  }
  close(){if(!this.closed){this.closed=true;this.db.close();}}
}
