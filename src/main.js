
import Phaser from 'phaser';
import GameScene from './scenes/GameScene.js';

const config = {
  type: Phaser.AUTO,

  width: 1280,
  height: 600,

  backgroundColor: '#211a12',

  pixelArt: true,
  roundPixels: true,

  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1280,
    height: 600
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
