import {defineConfig} from 'vite';
import {SOCKET_PATH} from './src/multiplayer/Protocol.js';

// Lokalny proxy WebSocket: przeglądarka używa tego samego hosta co gra.
export default defineConfig({server:{proxy:{
  [SOCKET_PATH]:{target:'ws://127.0.0.1:8081',ws:true,changeOrigin:false}
}}});
