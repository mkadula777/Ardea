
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

const game = new Phaser.Game(config);

// CIEMNA, GRUBA RAMKA OKNA GRY
game.events.once(Phaser.Core.Events.READY, () => {
  const canvas = game.canvas;

  canvas.style.setProperty('image-rendering', 'pixelated', 'important');

  canvas.style.setProperty(
    'outline',
    '13px solid #49301f',
    'important'
  );

  canvas.style.setProperty(
    'outline-offset',
    '-13px',
    'important'
  );

  canvas.style.setProperty(
    'box-shadow',
    'inset 0 0 0 3px #765638, inset 0 0 0 6px #49301f',
    'important'
  );
});
