import {defineConfig} from 'vite';
import {SOCKET_PATH} from './src/multiplayer/Protocol.js';

// Baza znajduje się poza public/ i jest wykluczona również z serwera Vite,
// w tym z dostępu przez /@fs/. Nigdy nie może być pobierana przez grę.
export default defineConfig({server:{
  fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/data/**','**/*.sqlite','**/*.sqlite-*','**/*.db','**/*.db-*']},
  proxy:{[SOCKET_PATH]:{target:'ws://127.0.0.1:8081',ws:true,changeOrigin:false}}
}});
