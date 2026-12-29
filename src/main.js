
import Phaser from 'phaser';
import GameScene from './scenes/GameScene.js';

const config = {
  type: Phaser.AUTO,
  width: 1040,
  height: 600,
  backgroundColor: '#211a12',
  pixelArt: true,
  roundPixels: true,

  physics: {
    default: 'arcade',
    arcade: {
      debug: false
    }
  },

  scene: GameScene
};

new Phaser.Game(config);
