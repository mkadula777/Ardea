
import Phaser from 'phaser';
import { Theme, LAYOUT } from './ui/Theme.js';
import { measureViewport } from './ui/Viewport.js';
import GameScene from './scenes/GameScene.js';

Theme.applyDOM();
const initialSize = measureViewport() || LAYOUT;
const config = {
  type: Phaser.AUTO,
  width: initialSize.width,
  height: initialSize.height,
  parent: 'game-surface',
  backgroundColor: '#211a12',
  // Fonty i przeskalowanie canvasu są wygładzone; tekstury mapy mają osobny filtr NEAREST.
  pixelArt: false,
  antialias: true,
  antialiasGL: true,
  roundPixels: true,

  scale: {
    mode: Phaser.Scale.FIT,
    fullscreenTarget: 'game',
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: initialSize.width,
    height: initialSize.height
  },

  physics: {
    default: 'arcade',
    arcade: {
      debug: false
    }
  },

  scene: GameScene
};

new Phaser.Game(config);
