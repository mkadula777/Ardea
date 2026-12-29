import Phaser from 'phaser';

import Navigation from '../navigation/Navigation.js';
import Movement from '../player/Movement.js';
import NPC from '../npc/NPC.js';
import UI from '../ui/UI.js';
import CharacterPanel from '../ui/CharacterPanel.js';

import QuestManager from '../quests/QuestManager.js';
import QuestJournal from '../quests/QuestJournal.js';
import quests from '../quests/quests.js';

class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');

    this.menuNPC = null;
    this.dialogNPC = null;
    this.dialogOpen = false;
    this.journalOpen = false;
    this.dziennikElementy = null;
    this.zakladkaDziennika = 'wszystkie';

    this.path = [];
    this.pathIndex = 0;
    this.navigationGrid = [];
    this.gridCellSize = 32;
    this.gridWidth = 0;
    this.gridHeight = 0;
    this.obstacleRects = [];

    this.potwory = [];
    this.mapaNawigacji = null;

    this.celMarker = null;
    this.lastPathDistance = null;
    this.trackedPathIndex = -1;
    this.noProgressTime = 0;
    this.oczekujeNaNPC = false;
    this.celInterakcjiNPC = null;

    this.sterowanieReczne = false;
  }

  preload() {
    this.load.spritesheet('hero', '/assets/charakters/postac.png', {
      frameWidth: 32,
      frameHeight: 48
    });

    this.load.spritesheet('starzec', '/npc/starzec.png', {
      frameWidth: 32,
      frameHeight: 32
    });

    this.load.image('wilk', '/assets/monsters/wilk.png');

    this.load.tilemapTiledJSON(
      'mapa001',
      '/maps/mapa1/mapka001-phaser.json'
    );

    this.load.image('tiles_las', '/maps/mapa1/rpg marker las.png');
    this.load.image('tiles_choinki', '/maps/mapa1/choinki trawa.png');
  }

  create() {
    this.inicjalizujQuestManager(quests);

    console.log(
      'TEST GRAFIKI WILKA:',
      this.textures.exists('wilk') ? 'WCZYTANO POPRAWNIE' : 'BRAK TEKSTURY'
    );

    this.cameras.main.setBackgroundColor('#39734a');

    // MAPA: 880 PX SZEROKOŚCI
    // LEWY PANEL: 200 PX
    // PRAWY PANEL: 200 PX
    this.cameras.main.setViewport(200, 0, 880, 600);

    const map = this.make.tilemap({ key: 'mapa001' });

    const lasTileset = map.addTilesetImage('rpg marker las', 'tiles_las');
    const choinkiTileset = map.addTilesetImage('choinki trawa', 'tiles_choinki');

    const allTilesets = [lasTileset, choinkiTileset];

    map.createLayer('Warstwa Kafelków 1', allTilesets, 0, 0);
    map.createLayer('Warstwa Kafelków 2', allTilesets, 0, 0);
    map.createLayer('Warstwa Kafelków 3', allTilesets, 0, 0);

    this.physics.world.setBounds(
      0,
      0,
      map.widthInPixels,
      map.heightInPixels
    );

    const collisionLayer = map.getObjectLayer('kolizje');

    if (collisionLayer) {
      this.walls = this.physics.add.staticGroup();

      collisionLayer.objects.forEach(obj => {
        if (obj.width > 0 && obj.height > 0) {
          const wall = this.add.rectangle(
            obj.x + obj.width / 2,
            obj.y + obj.height / 2,
            obj.width,
            obj.height
          );

          this.physics.add.existing(wall, true);
          wall.setVisible(false);
          this.walls.add(wall);

          this.obstacleRects.push({
            x: obj.x,
            y: obj.y,
            width: obj.width,
            height: obj.height
          });
        }
      });

      console.log('Wczytano przeszkody:', this.walls.getLength());
    } else {
      console.error('NIE ZNALEZIONO WARSTWY KOLIZJE!');
    }

    const directions = [
      ['down', 0],
      ['left', 4],
      ['right', 8],
      ['up', 12]
    ];

    directions.forEach(([name, start]) => {
      this.anims.create({
        key: name,
        frames: this.anims.generateFrameNumbers('hero', {
          start,
          end: start + 3
        }),
        frameRate: 8,
        repeat: -1
      });
    });

    this.player = this.physics.add.sprite(400, 300, 'hero', 0);

    this.player.setCollideWorldBounds(true);
    this.player.body.setSize(20, 16);
    this.player.body.setOffset(6, 32);

    this.starzec = this.dodajNPC(500, 300, 'starzec', 1);

    // WILK
    this.wilk = this.physics.add.sprite(650, 400, 'wilk');

    this.wilk.setDisplaySize(72, 72);
    this.wilk.body.setImmovable(true);
    this.wilk.body.setAllowGravity(false);

    // KOLIZJA WILKA
    this.wilk.body.setSize(68, 34);
    this.wilk.body.setOffset(34, 102);

    // REJESTR POTWORA
    this.potwory.push({
      obiekt: this.wilk,
      aktywny: true
    });

    // NAZWA WILKA
    const nazwaWilka = this.add.text(
      this.wilk.x,
      this.wilk.y - 52,
      'Wilk (1 lvl)',
      {
        fontFamily: 'Georgia, serif',
        fontSize: '11px',
        color: '#f4dfae',
        padding: { x: 5, y: 3 }
      }
    );

    nazwaWilka.setOrigin(0.5, 1);

    // RAMKA NAZWY
    const ramkaWilka = this.add.graphics();

    ramkaWilka.fillStyle(0x211a12, 0.92);
    ramkaWilka.lineStyle(1, 0xc6a45c, 0.95);

    ramkaWilka.fillRoundedRect(
      this.wilk.x - nazwaWilka.width / 2 - 4,
      this.wilk.y - 52 - nazwaWilka.height - 2,
      nazwaWilka.width + 8,
      nazwaWilka.height + 4,
      3
    );

    ramkaWilka.strokeRoundedRect(
      this.wilk.x - nazwaWilka.width / 2 - 4,
      this.wilk.y - 52 - nazwaWilka.height - 2,
      nazwaWilka.width + 8,
      nazwaWilka.height + 4,
      3
    );

    this.wilk.setDepth(this.wilk.y + 48);
    ramkaWilka.setDepth(this.wilk.y + 49);
    nazwaWilka.setDepth(this.wilk.y + 50);

    this.ignorujKamerePanelu(ramkaWilka);
    this.ignorujKamerePanelu(nazwaWilka);

    if (this.walls) {
      this.physics.add.collider(this.player, this.walls);
    }

    this.physics.add.collider(this.player, this.wilk);

    this.cameras.main.startFollow(this.player);

    this.cameras.main.setBounds(
      0,
      0,
      map.widthInPixels,
      map.heightInPixels
    );

    this.keys = this.input.keyboard.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,ESC,J'
    );

    this.mapaNawigacji = map;
    this.zbudujSiatkeNawigacji(map);

    this.starzec.setInteractive({ useHandCursor: true });

    this.starzec.on('pointerdown', () => {
      if (this.dialogOpen || this.menuNPC || this.journalOpen) return;

      this.sterowanieReczne = false;
      this.podejdzDoNPC(this.starzec);
    });

    // KLIKANIE MYSZĄ NA MAPIE
    this.input.on('pointerdown', (pointer, currentlyOver) => {
      if (this.dialogOpen || this.menuNPC || this.journalOpen) return;

      // MAPA ZACZYNA SIĘ NA X=200 I KOŃCZY NA X=1080.
      if (pointer.x < 200 || pointer.x >= 1080) return;

      if (currentlyOver && currentlyOver.includes(this.starzec)) return;
      if (!pointer.leftButtonDown()) return;

      const punkt = this.cameras.main.getWorldPoint(
        pointer.x,
        pointer.y
      );

      this.sterowanieReczne = false;
      this.zatrzymajRuch();

      this.ustawCel(punkt.x, punkt.y);
    });

    // NAPIS NA MAPIE
    const titleText = this.add.text(220, 20, 'ARDEA - MAPA 001', {
      fontSize: '20px',
      color: '#ffffff',
      backgroundColor: '#00000088',
      padding: { x: 8, y: 4 }
    });

    titleText.setScrollFactor(0);
    titleText.setDepth(10000);

    // PRAWY PANEL
    this.utworzPanelBoczny();

    // LEWY PANEL POSTACI
    this.utworzPanelPostaci();
  }

  update(time, delta) {
    const k = this.keys;

    if (this.journalOpen) {
      this.player.setVelocity(0, 0);
      this.player.anims.stop();

      if (
        Phaser.Input.Keyboard.JustDown(k.ESC) ||
        Phaser.Input.Keyboard.JustDown(k.J)
      ) {
        this.zamknijDziennikZadan();
      }

      return;
    }

    if (Phaser.Input.Keyboard.JustDown(k.J)) {
      this.pokazDziennikZadan();
      return;
    }

    if (this.dialogOpen) {
      this.player.setVelocity(0, 0);
      this.player.anims.stop();

      if (Phaser.Input.Keyboard.JustDown(k.ESC)) {
        this.zamknijDialog();
      }

      return;
    }

    let dx = 0;
    let dy = 0;

    if (k.A.isDown || k.LEFT.isDown) {
      dx = -1;
    } else if (k.D.isDown || k.RIGHT.isDown) {
      dx = 1;
    }

    if (k.W.isDown || k.UP.isDown) {
      dy = -1;
    } else if (k.S.isDown || k.DOWN.isDown) {
      dy = 1;
    }

    if (dx !== 0 || dy !== 0) {
      if (!this.sterowanieReczne) {
        this.zatrzymajRuch();
        this.sterowanieReczne = true;
      }

      if (dx !== 0) {
        dy = 0;
      }

      this.player.setVelocity(dx * 180, dy * 180);

      if (dx < 0) {
        this.player.anims.play('left', true);
      } else if (dx > 0) {
        this.player.anims.play('right', true);
      } else if (dy < 0) {
        this.player.anims.play('up', true);
      } else if (dy > 0) {
        this.player.anims.play('down', true);
      }

    } else {
      this.sterowanieReczne = false;

      if (this.path.length > 0) {
        this.wykonajRuchMyszka();
        this.sprawdzPostepRuchu(delta);
      } else {
        this.player.setVelocity(0, 0);
        this.player.anims.stop();
      }
    }

    this.player.setDepth(this.player.y + 48);
    this.starzec.setDepth(this.starzec.y + 48);
  }
}

Object.assign(
  GameScene.prototype,
  Navigation,
  Movement,
  NPC,
  UI,
  QuestManager,
  QuestJournal,
  CharacterPanel
);

export default GameScene;