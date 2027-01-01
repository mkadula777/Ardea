
import Phaser from 'phaser';

import { LAYOUT, Theme } from '../ui/Theme.js';
import { COMBAT_BACKGROUND_ASSETS, DEFAULT_COMBAT_BACKGROUNDS } from '../ui/CombatBackgrounds.js';
import Navigation from '../navigation/Navigation.js';
import Movement from '../player/Movement.js';
import NPC from '../npc/NPC.js';
import UI from '../ui/UI.js';
import CharacterPanel from '../ui/CharacterPanel.js';
import GraphicsSettings from '../ui/GraphicsSettings.js';
import ChatPanel from '../ui/ChatPanel.js';
import HUDBar from '../ui/HUDBar.js';
import MapPanel from '../ui/MapPanel.js';
import ItemPanel from '../ui/ItemPanel.js';
import LootPanel,{sampleLoot} from '../ui/LootPanel.js';
import GroundDropView from '../ui/GroundDropView.js';
import {MONSTER_RANKS,monsterLabels} from '../monsters/MonsterRanks.js';
import SkillPanel from '../ui/SkillPanel.js';
import { ITEM_LIST } from '../items/ItemCatalog.js';
import { attachTilesets } from '../world/MapCatalog.js';
import MonsterData from '../monsters/MonsterData.js';
import CombatManager from '../combat/CombatManager.js';
import { createCharacterState } from '../game/CharacterState.js';
import { PROFESSIONS } from '../player/PlayerStats.js';
import OnlineScene from '../multiplayer/OnlineScene.js';
import {MAP_001_ASSET,MAP_002_ASSET,PLAYER_SPAWN,JAN_SPAWN,WOLF_SPAWN} from '../world/WorldEntities.js';
import {portalRect,portalZone} from '../world/PortalGeometry.js';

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
    this.npcRegistry = [];
    // Docelowo aktualizuje to transport multiplayer; wpis ma mapKey i obiekt albo x/y.
    this.inniGracze = new Map();
    this.worldMapOpen = false;
    this.mapPanel = null;
    this.itemPanel = null;
    this.inventoryBusy = false;
    this.skillPanelOpen = false;
    this.combat = null;
    this.combatPanel = null;
    this.celPotwora = null;
    this.odpoczynekDo = null;
    this.mapaNawigacji = null;
    this.celMarker = null;
    this.lastPathDistance = null;
    this.trackedPathIndex = -1;
    this.noProgressTime = 0;
    this.oczekujeNaNPC = false;
    this.celInterakcjiNPC = null;

    this.sterowanieReczne = false;

    this.currentMap = null;
    this.currentMapKey = 'mapa001';
    this.combatBackgrounds = {...DEFAULT_COMBAT_BACKGROUNDS};
    this.mapLayers = [];
    this.teksturaMapy = null;
    this.transitionObjects = [];
    this.mapCollider = null;

    this.nazwaWilka = null;
    this.ramkaWilka = null;

    this.przejscieMapa1 = null;
    this.przejscieMapa2 = null;
    this.drzwiPrzejscia = null;

    this.przejscieStrefa = null;
    this.przejscieOverlap = null;
    this.transitionInProgress = false;
  }

  preload() {
    for(const d of ITEM_LIST)this.load.image(d.texture,d.asset);
    for(const [key,asset] of Object.entries(COMBAT_BACKGROUND_ASSETS))this.load.image(key,asset);
    this.load.spritesheet('hero', '/assets/charakters/postac.png', {
      frameWidth: 32,
      frameHeight: 48
    });

    // Nieruchomy NPC – pojedyncza grafika 32 × 48 px.
    this.load.image('starzec', '/npc/starzec.png');

    this.load.image('wilk', '/assets/monsters/wilk.png');

    this.load.tilemapTiledJSON(
      'mapa001',
      MAP_001_ASSET
    );

    this.load.image('tiles_las', '/maps/mapa1/rpg marker las.png');
    this.load.image('tiles_choinki', '/maps/mapa1/choinki trawa.png');

    this.load.tilemapTiledJSON(
      'mapa002',
      MAP_002_ASSET
    );

    this.load.image('tiles_miasto', '/tilesets/base_out_atlas.png');
  }

  create() {
    const params=new URLSearchParams(window.location.search);
    this.multiplayerMode=import.meta.env.DEV && params.get('multiplayer')==='1';
    const requested=params.get('profesja');
    const profession=Object.hasOwn(PROFESSIONS,requested)?requested:'wojownik';
    const lvl=Number(params.get('testLvl'));
    this.skillTestLevel=!this.multiplayerMode&&import.meta.env.DEV&&Number.isInteger(lvl)&&lvl>=15&&lvl<=200?lvl:null;
    const {character,inventory}=createCharacterState({
      id:'local-player',nickname:this.multiplayerMode?'Łączenie…':'Evan Lestrange',
      profession:this.multiplayerMode?'wojownik':profession,starter:!this.multiplayerMode,level:this.skillTestLevel
    });
    this.postacGracza=character;this.inventorySystem=inventory;
    this.inicjalizujQuestManager(quests);
    // Wygładzanie dotyczy tekstu, nie tekstur świata.
    for(const key of ['hero','starzec','wilk','tiles_las','tiles_choinki','tiles_miasto',...Object.keys(COMBAT_BACKGROUND_ASSETS)]){
      if(this.textures.exists(key))this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    console.log(
      'TEST GRAFIKI WILKA:',
      this.textures.exists('wilk') ? 'WCZYTANO POPRAWNIE' : 'BRAK TEKSTURY'
    );

    this.cameras.main.setBackgroundColor('#39734a');
    this.cameras.main.setViewport(LAYOUT.panel, 0, this.scale.gameSize.width-LAYOUT.panel, this.scale.gameSize.height);

    const map = this.make.tilemap({ key: 'mapa001' });

    this.currentMap = map;
    this.currentMapKey = 'mapa001';

    this.utworzWarstwyMapy(map);
    this.utworzKolizjeMapy(map);
    this.ustawGraniceMapy(map);

    const directions = [
      ['down', 0],
      ['left', 4],
      ['right', 8],
      ['up', 12]
    ];

    directions.forEach(([name, start]) => {
      if (this.anims.exists(name)) return;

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

    this.player = this.physics.add.sprite(PLAYER_SPAWN.x, PLAYER_SPAWN.y, 'hero', 0);

    this.player.setCollideWorldBounds(true);
    this.player.body.setSize(20, 16);
    this.player.body.setOffset(6, 32);

    this.starzec = this.dodajNPC(
      JAN_SPAWN.x,
      JAN_SPAWN.y,
      'starzec',
      undefined,
      'Starzec Jan'
    );
    this.starzec.entityId=JAN_SPAWN.id;

    // Każdy potwór posiada własną instancję statystyk i zasobów.
    const daneWilka = MonsterData.createMonster('wilk');
    const lootParams=new URLSearchParams(window.location.search);
    if(!this.multiplayerMode&&import.meta.env.DEV){
      const rank=lootParams.get('testRank');
      if(Object.hasOwn(MONSTER_RANKS,rank??''))daneWilka.type=rank;
      daneWilka.grouped=Boolean(this.skillTestLevel&&Number(lootParams.get('testGroup'))>=2&&lootParams.get('testMob')==='1');
    }

    this.wilk = this.physics.add.sprite(WOLF_SPAWN.x, WOLF_SPAWN.y, daneWilka.texture);

    // Nowa grafika wilka 64 × 48 px – bez rozciągania do kwadratu.
    this.wilk.setDisplaySize(64, 48);
    this.wilk.body.setImmovable(true);
    this.wilk.body.setAllowGravity(false);
    // Kolizja pod tułowiem i przy łapach, w obrębie nowej tekstury.
    this.wilk.body.setSize(42, 14);
    this.wilk.body.setOffset(11, 32);

    // Zachowujemy pola używane przez nawigację oraz dodajemy dane do walki.
    daneWilka.obiekt = this.wilk;
    daneWilka.mapKey = this.currentMapKey;
    daneWilka.instanceId = WOLF_SPAWN.id;
    daneWilka.aktywny = true;
    this.potwory.push(daneWilka);
    this.wilk.setInteractive({ useHandCursor: true });

    console.log('Potwór wczytany z bazy:', daneWilka.name, {
      level: daneWilka.level,
      hp: daneWilka.resources.hp.current,
      stats: daneWilka.baseStats
    });

    this.nazwaWilka = this.add.text(
      this.wilk.x,
      this.wilk.y - 26,
      `${daneWilka.name} (${daneWilka.level} lvl)`,
      {
        fontFamily: 'Georgia, serif',
        fontSize: '11px',
        color: '#f4dfae',
        padding: { x: 5, y: 3 }
      }
    );

    this.nazwaWilka.setFontFamily('Arial, sans-serif').setResolution(2).setOrigin(0.5, 1);
    Theme.track(this.nazwaWilka);

    this.etykietyRangi=Array.from({length:2},()=>this.add.text(0,0,'',{
      fontFamily:'Arial, sans-serif',fontSize:'11px',fontStyle:'bold',padding:{x:4,y:1}
    }).setResolution(2).setOrigin(.5,1).setVisible(false));
    this.ramkaWilka = this.add.graphics();
    this.rysujRamkeWilka();

    this.wilk.setDepth(this.wilk.y + 48);
    this.ramkaWilka.setDepth(this.wilk.y + 49);
    this.nazwaWilka.setDepth(this.wilk.y + 50);

    this.ignorujKamerePanelu(this.ramkaWilka);
    this.ignorujKamerePanelu(this.nazwaWilka);
    for(const label of this.etykietyRangi)this.ignorujKamerePanelu(label);

    this.dodajKolizjeGraczaZMapa();
    this.physics.add.collider(this.player, this.wilk);

    this.cameras.main.startFollow(this.player);

    this.keys = this.input.keyboard.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,ESC,J'
    );

    this.mapaNawigacji = map;
    this.zbudujSiatkeNawigacji(map);

    this.starzec.setInteractive({ useHandCursor: true });

    this.starzec.on('pointerdown', () => {
      if (this.multiplayerMode || this.lootPanel?.blocking || this.skillPanelOpen || this.inventoryBusy || this.worldMapOpen || this.chatTyping || this.combatPanel || this.dialogOpen || this.menuNPC || this.journalOpen || this.ustawieniaOtwarte) return;

      this.celPotwora = null;
      this.sterowanieReczne = false;
      this.podejdzDoNPC(this.starzec);
    });

    this.znajdzPrzejscieMapy1(map);
    this.utworzDrzwiPrzejscia();

    // Kliknięcie potwora rozpoczyna podejście; pozostałe kliknięcia służą do ruchu.
    this.input.on('pointerdown', (pointer, currentlyOver) => {
      if (this.skillPanelOpen || this.inventoryBusy || this.worldMapOpen || this.chatTyping || this.combatPanel || this.dialogOpen || this.menuNPC || this.journalOpen || this.ustawieniaOtwarte) return;
      const kamera = this.cameras.main;
      if (pointer.x < kamera.x || pointer.x >= kamera.x + kamera.width ||
          pointer.y < kamera.y || pointer.y >= kamera.y + kamera.height) return;
      const quick=pointer.rightButtonDown();
      if (!pointer.leftButtonDown()&&!quick) return;

      if(this.multiplayerMode){
        const online=this.onlineScene;
        if(!quick){
          const remote=[...online.remotes.values()].find(r=>currentlyOver?.includes(r.sprite)||currentlyOver?.includes(r.label));
          if(remote){online.partyPanel.openPlayer(remote.target,pointer.x,pointer.y);return;}
        }
        online.partyPanel.closeMenu();
        const monster=this.potwory.find(m=>m.aktywny&&currentlyOver?.includes(m.obiekt));
        if(monster){this.onlineScene?.engageMonster(monster.instanceId,quick?'quick':'manual');return;}
        if(quick)return;
        const p=kamera.getWorldPoint(pointer.x,pointer.y);
        this.onlineScene?.go(p.x,p.y);
        return;
      }

      if (currentlyOver && currentlyOver.includes(this.starzec)) return;
      if (currentlyOver && currentlyOver.includes(this.wilk)) {
        const potwor = this.potwory.find(p => p.obiekt === this.wilk);
        if(this.graczBliskoPotwora(potwor)){this.rozpocznijWalke(potwor);if(quick&&this.combatPanel)this.przelaczAutomatWalki();}
        else this.chatPanel?.addMessage('System','Podejdź do potwora.','System');
        return;
      }
      if(quick)return;
      this.celPotwora = null;

      const punkt = this.cameras.main.getWorldPoint(
        pointer.x,
        pointer.y
      );

      this.sterowanieReczne = false;
      this.zatrzymajRuch();
      this.ustawCel(punkt.x, punkt.y);
    });

    this.input.mouse?.disableContextMenu();
    this.utworzPanelPostaci();
    this.inicjalizujUstawieniaGrafiki();
    this.chatPanel = new ChatPanel(this);
    this.mapPanel = new MapPanel(this,this.chatPanel.root);
    this.itemPanel = new ItemPanel(this,this.chatPanel.root);
    this.lootPanel = new LootPanel(this,this.chatPanel.root);
    this.localGroundDrops=[];
    this.dropLocalItem=entry=>{
      this.localGroundDrops.push({id:'local-'+crypto.randomUUID(),mapKey:this.currentMapKey,x:this.player.x,y:this.player.y+12,itemId:entry.id,quantity:entry.quantity,expiresAt:Date.now()+120000});
    };
    this.groundDropView=new GroundDropView(this,entry=>{
      if(this.multiplayerMode){this.onlineScene?.inventoryAction('pickup',{dropId:entry.id});return;}
      if(Math.hypot(entry.x-this.player.x,entry.y-this.player.y)>76){this.itemPanel.status({ok:false,message:'Podejdź do przedmiotu.'});return;}
      const result=this.inventorySystem.add(entry.itemId,entry.quantity);
      if(result.ok){this.localGroundDrops=this.localGroundDrops.filter(e=>e.id!==entry.id);this.odswiezPanelPostaci();}
      else this.itemPanel.status(result);
    });
    if(!this.multiplayerMode&&import.meta.env.DEV&&sampleLoot(lootParams.get('testLoot')).length){
      if(lootParams.get('testLootFull')==='1'){
        while(this.inventorySystem.freeSlots()>0)this.inventorySystem.add('iron_cap');
        this.odswiezPanelPostaci();
      }
      if(lootParams.get('testLootPreview')==='1'){
        const count=Math.max(1,Math.min(6,Number(lootParams.get('testLootTeam'))||1));
        this.lootPanel.startLocal(null,{sample:sampleLoot(lootParams.get('testLoot')),
          rank:daneWilka.type,participants:['player',...Array.from({length:count-1},(_,i)=>'player:'+(i+2))]});
      }
    }
    this.skillPanel = new SkillPanel(this,this.chatPanel.root);
    if(this.multiplayerMode)this.onlineScene=new OnlineScene(this);
    this.hudBar=new HUDBar(this,this.chatPanel.root);
    if(this.skillTestLevel && new URLSearchParams(window.location.search).get('testMob')==='1'){
      // Osobny tryb deweloperski: ten sam sprite, więcej HP, zero nagrody EXP.
      daneWilka.name='Wilk testowy';
      daneWilka.level=this.skillTestLevel;
      daneWilka.baseStats.hp=100+22*this.skillTestLevel;
      daneWilka.baseStats.physicalDamage=10+this.skillTestLevel;
      daneWilka.baseStats.physicalDamageMin=Math.floor(daneWilka.baseStats.physicalDamage*.8);
      daneWilka.baseStats.physicalDamageMax=Math.ceil(daneWilka.baseStats.physicalDamage*1.2);
      daneWilka.baseStats.armor=3*this.skillTestLevel;
      daneWilka.baseStats.magicResistance=2*this.skillTestLevel;
      daneWilka.resources.hp={current:daneWilka.baseStats.hp,max:daneWilka.baseStats.hp};
      daneWilka.experience=0;
      this.nazwaWilka.setText(daneWilka.name+' ('+daneWilka.level+' lvl)');
      this.rysujRamkeWilka();
    }
  }

  // =====================================================
  // WARSTWY MAPY
  // =====================================================

  utworzWarstwyMapy(map) {
    this.mapLayers = [];

    const tilesets = attachTilesets(map,this.currentMapKey);

    console.log('Warstwy mapy:', map.layers.map(layer => layer.name));
    console.log('Rozpoznane tilesety:', tilesets.length);

    map.layers.forEach(layerData => {
      const layer = map.createLayer(
        layerData.name,
        tilesets,
        0,
        0
      );

      if (layer) {
        this.mapLayers.push(layer);
        console.log('Utworzono warstwę:', layerData.name);
      } else {
        console.error('Nie udało się utworzyć warstwy:', layerData.name);
      }
    });

    this.scalWarstwyGrafikiMapy(map);

    console.log(
      'Utworzono warstwy mapy:',
      this.currentMapKey,
      this.mapLayers.length
    );
  }

  // Render statycznej mapy w natywnej rozdzielczości, zanim kamera
  // ją powiększy. Jeden obraz zamiast osobnych quadów kafelków usuwa
  // szczeliny pojawiające się przy ułamkowym zoomie i przewijaniu.
  // Oryginalne warstwy Tiled zachowujemy jako dane mapy.
  scalWarstwyGrafikiMapy(map) {
    const warstwy = this.mapLayers.filter(warstwa =>
      warstwa.visible && warstwa.alpha > 0
    );
    if (!warstwy.length) return;

    const szerokosc = map.widthInPixels;
    const wysokosc = map.heightInPixels;
    if (szerokosc <= 0 || wysokosc <= 0) return;

    const renderer = this.game.renderer;
    const limit = renderer.gl
      ? renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE)
      : 4096;

    // Większe mapy w przyszłości będą wymagać renderowania w częściach.
    if (szerokosc > limit || wysokosc > limit) return;

    const tekstura = this.add.renderTexture(0, 0, szerokosc, wysokosc)
      .setOrigin(0, 0)
      .setDepth(-1);

    // Dla pełnej mapy rysujemy również kafelki poza bieżącą kamerą.
    const poprzedniCull = warstwy.map(warstwa => warstwa.skipCull);
    try {
      warstwy.forEach(warstwa => warstwa.setSkipCull(true));
      tekstura.draw(warstwy);
      tekstura.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      warstwy.forEach(warstwa => warstwa.setVisible(false));
      this.teksturaMapy = tekstura;
    } catch (blad) {
      // Jeśli urządzenie nie może utworzyć tekstury, nie ukrywamy mapy.
      tekstura.destroy();
      console.warn('Nie udało się połączyć grafiki mapy:', blad);
    } finally {
      warstwy.forEach((warstwa, i) => warstwa.setSkipCull(poprzedniCull[i]));
    }
  }

  // =====================================================
  // GRANICE MAPY
  // =====================================================

  ustawGraniceMapy(map) {
    this.physics.world.setBounds(
      0,
      0,
      map.widthInPixels,
      map.heightInPixels
    );

    this.cameras.main.setBounds(
      0,
      0,
      map.widthInPixels,
      map.heightInPixels
    );
  }

  ograniczPozycjeGracza() {
    if (!this.player || !this.currentMap) return;

    const map = this.currentMap;

    this.player.x = Phaser.Math.Clamp(
      this.player.x,
      16,
      map.widthInPixels - 16
    );

    this.player.y = Phaser.Math.Clamp(
      this.player.y,
      24,
      map.heightInPixels - 24
    );
  }

  // =====================================================
  // KOLIZJE MAPY
  // =====================================================

  utworzKolizjeMapy(map) {
    this.obstacleRects = [];
    this.walls = this.physics.add.staticGroup();

    const collisionLayer = map.getObjectLayer('kolizje');

    if (!collisionLayer) {
      console.error('NIE ZNALEZIONO WARSTWY KOLIZJE!');
      return;
    }

    collisionLayer.objects.forEach(obj => {
      if (!obj.width || !obj.height) return;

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
    });

    console.log('Wczytano przeszkody:', this.walls.getLength());
  }

  dodajKolizjeGraczaZMapa() {
    if (this.mapCollider) {
      this.mapCollider.destroy();
      this.mapCollider = null;
    }

    if (this.walls) {
      this.mapCollider = this.physics.add.collider(
        this.player,
        this.walls
      );
    }
  }

  // =====================================================
  // WARSTWA PRZEJŚĆ
  // =====================================================

  znajdzWarstwePrzejsc(map) {
    return (
      map.getObjectLayer('przejścia') ||
      map.getObjectLayer('przejscia') ||
      map.getObjectLayer('Przejścia') ||
      map.getObjectLayer('Przejscia')
    );
  }

  // =====================================================
  // PRZEJŚCIE MAPY 1
  // =====================================================

  znajdzPrzejscieMapy1(map) {
    this.przejscieMapa1=portalRect(map,'mapa001');

    console.log('Przejście mapa 1:', this.przejscieMapa1);
  }

  // =====================================================
  // PRZEJŚCIE MAPY 2
  // =====================================================

  znajdzPrzejscieMapy2(map) {
    this.przejscieMapa2=portalRect(map,'mapa002');

    console.log('Przejście mapa 2:', this.przejscieMapa2);
  }

  // =====================================================
  // DRZWI I FIZYCZNA STREFA PRZEJŚCIA
  // =====================================================

  utworzDrzwiPrzejscia() {
    this.usunStrefePrzejscia();

    if (this.drzwiPrzejscia) {
      this.drzwiPrzejscia.destroy();
      this.drzwiPrzejscia = null;
    }

    const p = this.currentMapKey === 'mapa001'
      ? this.przejscieMapa1
      : this.przejscieMapa2;

    if (!p) return;

    // Strefa aktywacji jest mniejsza od grafiki drzwi.
    // Uruchamia przejście wyłącznie przy fizycznym kontakcie.
    const {x:strefaX,y:strefaY,width:strefaSzerokosc,height:strefaWysokosc}=portalZone(p);

    this.przejscieStrefa = this.add.zone(
      strefaX + strefaSzerokosc / 2,
      strefaY + strefaWysokosc / 2,
      strefaSzerokosc,
      strefaWysokosc
    );

    this.physics.add.existing(this.przejscieStrefa, true);

    this.przejscieOverlap = this.physics.add.overlap(
      this.player,
      this.przejscieStrefa,
      () => {
        if (this.multiplayerMode || this.transitionInProgress || this.combatPanel || this.worldMapOpen || this.inventoryBusy || this.skillPanelOpen) return;

        this.transitionInProgress = true;

        console.log(
          'FIZYCZNY KONTAKT Z DRZWIAMI:',
          this.currentMapKey
        );

        if (this.currentMapKey === 'mapa001') {
          this.przelaczNaMape2();
        } else {
          this.przelaczNaMape1();
        }
      }
    );

    const g = this.add.graphics();
    this.drzwiPrzejscia = g;

    const x = p.x;
    const y = p.y;

    // Cień.
    g.fillStyle(0x17120d, 0.4);
    g.fillEllipse(x + 40, y + 46, 84, 9);

    // Zewnętrzna rama.
    g.fillStyle(0x382216, 1);
    g.fillRect(x, y, 80, 48);

    g.lineStyle(3, 0x21140c, 1);
    g.strokeRect(x, y, 80, 48);

    // Wewnętrzna rama.
    g.fillStyle(0x62401f, 1);
    g.fillRect(x + 4, y + 4, 72, 40);

    g.lineStyle(2, 0x29180e, 1);
    g.strokeRect(x + 4, y + 4, 72, 40);

    // Lewe skrzydło.
    g.fillStyle(0x80502a, 1);
    g.fillRect(x + 7, y + 7, 31, 34);

    // Prawe skrzydło.
    g.fillStyle(0x704321, 1);
    g.fillRect(x + 42, y + 7, 31, 34);

    // Pionowe deski.
    g.lineStyle(1, 0x412614, 1);

    [14, 23, 32].forEach(px => {
      g.lineBetween(x + px, y + 9, x + px, y + 39);
    });

    [49, 58, 67].forEach(px => {
      g.lineBetween(x + px, y + 9, x + px, y + 39);
    });

    // Poprzeczne wzmocnienia.
    g.fillStyle(0x4c2c17, 1);
    g.fillRect(x + 8, y + 14, 30, 4);
    g.fillRect(x + 8, y + 31, 30, 4);
    g.fillRect(x + 42, y + 14, 30, 4);
    g.fillRect(x + 42, y + 31, 30, 4);

    // Środkowe łączenie.
    g.lineStyle(2, 0x24150c, 1);
    g.lineBetween(x + 40, y + 5, x + 40, y + 43);

    // Metalowe zawiasy.
    g.fillStyle(0xb18a4d, 1);
    g.fillRect(x + 7, y + 10, 5, 6);
    g.fillRect(x + 7, y + 32, 5, 6);
    g.fillRect(x + 68, y + 10, 5, 6);
    g.fillRect(x + 68, y + 32, 5, 6);

    // Klamki.
    g.fillStyle(0xd6b66e, 1);
    g.fillCircle(x + 34, y + 24, 3);
    g.fillCircle(x + 46, y + 24, 3);

    g.setDepth(y + 47);

    console.log(
      'Utworzono drzwi i fizyczną strefę:',
      this.currentMapKey,
      strefaSzerokosc,
      'x',
      strefaWysokosc
    );
  }

  usunStrefePrzejscia() {
    if (this.przejscieOverlap) {
      this.przejscieOverlap.destroy();
      this.przejscieOverlap = null;
    }

    if (this.przejscieStrefa) {
      this.przejscieStrefa.destroy();
      this.przejscieStrefa = null;
    }
  }

  // =====================================================
  // SPRZĄTANIE MAPY
  // =====================================================

  usunAktualneWarstwyMapy() {
    if (this.mapCollider) {
      this.mapCollider.destroy();
      this.mapCollider = null;
    }

    this.usunStrefePrzejscia();

    if (this.drzwiPrzejscia) {
      this.drzwiPrzejscia.destroy();
      this.drzwiPrzejscia = null;
    }

    if (this.teksturaMapy) {
      this.teksturaMapy.destroy();
      this.teksturaMapy = null;
    }

    if (this.mapLayers) {
      this.mapLayers.forEach(layer => {
        if (layer) layer.destroy();
      });
    }

    this.mapLayers = [];

    if (this.walls) {
      this.walls.clear(true, true);
      this.walls.destroy(true);
      this.walls = null;
    }

    this.obstacleRects = [];
    this.path = [];
    this.pathIndex = 0;
    this.navigationGrid = [];
  }

  // =====================================================
  // MAPA 1 -> MAPA 2
  // =====================================================

  przelaczNaMape2() {
    if (this.currentMapKey !== 'mapa001') return;

    console.log('Przejście z mapy 1 na mapę 2');

    this.zatrzymajRuch();

    this.sterowanieReczne = false;
    this.path = [];
    this.pathIndex = 0;

    this.usunAktualneWarstwyMapy();

    // Ukrywamy NPC razem z jego etykietą.
    this.starzec.setVisible(false);
    this.starzec.setActive(false);
    this.starzec.disableInteractive();

    if (this.starzec.body) {
      this.starzec.body.enable = false;
    }

    this.ustawWidocznoscEtykietyNPC(this.starzec, false);

    // Ukrywamy wilka, ale zachowujemy stan jego HP i respawnu.
    this.celPotwora = null;
    this.currentMapKey = 'mapa002';
    this.aktualizujWidocznoscWilka();

    const map = this.make.tilemap({
      key: 'mapa002'
    });

    this.currentMap = map;

    this.utworzWarstwyMapy(map);
    this.utworzKolizjeMapy(map);
    this.ustawGraniceMapy(map);

    this.znajdzPrzejscieMapy2(map);
    this.utworzDrzwiPrzejscia();

    // Start poniżej drzwi, bez aktywowania ich od razu.
    this.player.body.reset(
      this.przejscieMapa2.x + 40,
      80
    );

    this.player.setVelocity(0, 0);

    this.dodajKolizjeGraczaZMapa();

    this.mapaNawigacji = map;
    this.zbudujSiatkeNawigacji(map);

    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.mapPanel?.onMapChanged();

    this.transitionInProgress = false;

    console.log('Załadowano mapę 2.');
  }

  // =====================================================
  // MAPA 2 -> MAPA 1
  // =====================================================

  przelaczNaMape1() {
    if (this.currentMapKey !== 'mapa002') return;

    console.log('Powrót z mapy 2 na mapę 1');

    this.zatrzymajRuch();

    this.sterowanieReczne = false;
    this.path = [];
    this.pathIndex = 0;

    this.usunAktualneWarstwyMapy();

    this.currentMapKey = 'mapa001';

    const map = this.make.tilemap({
      key: 'mapa001'
    });

    this.currentMap = map;

    this.utworzWarstwyMapy(map);
    this.utworzKolizjeMapy(map);
    this.ustawGraniceMapy(map);

    this.znajdzPrzejscieMapy1(map);
    this.utworzDrzwiPrzejscia();

    // Przywracamy NPC.
    this.starzec.setVisible(true);
    this.starzec.setActive(true);
    this.starzec.setPosition(JAN_SPAWN.x, JAN_SPAWN.y);
    this.starzec.setInteractive({ useHandCursor: true });

    if (this.starzec.body) {
      this.starzec.body.enable = true;
      this.starzec.body.reset(JAN_SPAWN.x, JAN_SPAWN.y);
    }

    this.ustawWidocznoscEtykietyNPC(this.starzec, true);
    this.aktualizujEtykieteNPC(this.starzec);

    // Przywracamy tylko żywego wilka; powrót nie skraca respawnu.
    this.celPotwora = null;
    this.aktualizujWidocznoscWilka();
    if (this.wilk.body.enable) this.wilk.body.reset(WOLF_SPAWN.x, WOLF_SPAWN.y);

    this.rysujRamkeWilka();

    this.wilk.setDepth(this.wilk.y + 48);
    this.ramkaWilka.setDepth(this.wilk.y + 49);
    this.nazwaWilka.setDepth(this.wilk.y + 50);

    // Powrót na dół mapy 1, poza strefą drzwi.
    const x = this.przejscieMapa1.x + 40;
    const y = map.heightInPixels - 96;

    this.player.body.reset(x, y);
    this.player.setVelocity(0, 0);

    this.dodajKolizjeGraczaZMapa();

    this.mapaNawigacji = map;
    this.zbudujSiatkeNawigacji(map);

    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.mapPanel?.onMapChanged();

    this.transitionInProgress = false;

    console.log('Załadowano ponownie mapę 1.');
  }

  // =====================================================
  // RAMKA WILKA
  // =====================================================

  rysujRamkeWilka() {
    this.ramkaWilka.clear();

    this.ramkaWilka.fillStyle(Theme.color(0x211a12), 0.93);
    this.ramkaWilka.lineStyle(1, Theme.color(0xc6a45c), 0.75);

    const monster=this.potwory.find(p=>p.obiekt===this.wilk);
    const labels=monsterLabels(monster?.type,Boolean(monster?.grouped||monster?.groupId));
    let bottom=this.wilk.y-26,wide=this.nazwaWilka.width;
    for(let i=this.etykietyRangi.length-1;i>=0;i--){
      const l=this.etykietyRangi[i],value=labels[i];
      l.setText(value?.text??'').setVisible(Boolean(value)&&monster?.aktywny&&this.currentMapKey==='mapa001');
      if(value){l.setColor(value.color).setPosition(this.wilk.x,bottom).setDepth(this.wilk.y+51);bottom-=l.height;wide=Math.max(wide,l.width);}
    }
    this.nazwaWilka.setPosition(this.wilk.x,bottom);
    const x=this.wilk.x-wide/2-4,y=bottom-this.nazwaWilka.height-2;
    const width=wide+8,height=this.wilk.y-26-y+2;

    this.ramkaWilka.fillRoundedRect(x, y, width, height, 3);
    this.ramkaWilka.strokeRoundedRect(x, y, width, height, 3);
  }

  // =====================================================
  // UPDATE
  // =====================================================

  update(time, delta) {
    this.dopasujRozmiarOkna(time);
    this.hudBar?.update();
    if(this.multiplayerMode){
      this.onlineScene?.update(time,delta);
      this.mapPanel?.update(time);
      this.odswiezPozycjeNaPanelu();
      this.itemPanel?.update(time);
      this.lootPanel?.update();
      return;
    }
    this.aktualizujRespawnPotworow();
    this.mapPanel?.update(time);
    this.odswiezPozycjeNaPanelu();
    this.itemPanel?.update(time);
    this.lootPanel?.update();
    this.localGroundDrops=this.localGroundDrops.filter(e=>e.expiresAt>Date.now());
    this.groundDropView?.sync(this.localGroundDrops);
    if (this.aktualizujWalke()) return;
    if (this.lootPanel?.blocking || this.worldMapOpen || this.inventoryBusy || this.skillPanelOpen) {
      this.player.setVelocity(0,0);
      this.player.anims.stop();
      return;
    }
    if (this.chatTyping) return;
    const k = this.keys;
    if (this.dialogOpen || this.journalOpen || this.ustawieniaOtwarte || this.menuNPC) {
      this.celPotwora = null;
    }

    if (this.ustawieniaOtwarte) {
      this.player.setVelocity(0, 0);
      this.player.anims.stop();
      if (Phaser.Input.Keyboard.JustDown(k.ESC)) this.zamknijUstawieniaGrafiki();
      return;
    }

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
      this.celPotwora = null;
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

    this.ograniczPozycjeGracza();
    this.sprawdzPodejscieDoPotwora();

    this.player.setDepth(this.player.y + 48);

    if (this.currentMapKey === 'mapa001') {
      this.starzec.setDepth(this.starzec.y + 48);
      this.aktualizujEtykieteNPC(this.starzec);
    }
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
  CharacterPanel,
  GraphicsSettings,
  CombatManager
);

export default GameScene;
