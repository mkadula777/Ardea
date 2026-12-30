
import Phaser from 'phaser';
import GameScene from './scenes/GameScene.js';

const config = {
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  parent: 'game-surface',
  backgroundColor: '#211a12',
  pixelArt: true,
  roundPixels: true,

  scale: {
    mode: Phaser.Scale.FIT,
    fullscreenTarget: 'game',
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1280,
    height: 720
  },

  physics: {
    default: 'arcade',
    arcade: {
      debug: false
    }
  },

  scene: GameScene
};

const game = new Phaser.Game(config);

// Ramka znajduje się wokół canvasu, a nie na jego zawartości.
game.events.once(Phaser.Core.Events.READY, () => {
  game.canvas.style.imageRendering = 'pixelated';
});
