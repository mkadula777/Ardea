import Phaser from 'phaser';

const STORAGE_KEY = 'ardea.grafika.v1';
const DEFAULTS = { mapa: 100, interfejs: 100 };
const WIDTH = 1280;
const HEIGHT = 720;
const LEFT_PANEL = 280;
const RIGHT_PANEL = 200;

function procent(value, min, max, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value / 5) * 5));
}

const GraphicsSettings = {
  inicjalizujUstawieniaGrafiki() {
    this.ustawieniaOtwarte = false;
    this.elementyUstawien = [];
    let zapisane = {};
    try {
      zapisane = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch {
      // Gra działa również przy zablokowanym localStorage.
    }
    this.ustawieniaGrafiki = {
      mapa: procent(zapisane.mapa, 75, 150, DEFAULTS.mapa),
      interfejs: procent(zapisane.interfejs, 75, 100, DEFAULTS.interfejs)
    };

    // Osobna kamera UI: dialogi, dziennik, menu NPC i ustawienia.
    this.kameraInterfejsu = this.cameras.add(0, 0, WIDTH, HEIGHT);
    this.kameraInterfejsu.setScroll(0, 0);
    this.kameraInterfejsu.ignore(this.children.list);

    // Po zmianie mapy, znaczniki celu i inne nowe obiekty świata
    // domyślnie są widoczne wyłącznie w kamerze świata.
    const tylkoSwiat = element => {
      this.kameraPanelu.ignore(element);
      this.kameraPostaci.ignore(element);
      this.kameraInterfejsu.ignore(element);
    };
    this.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, tylkoSwiat);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, tylkoSwiat);
    });

    this.przeniesDoKamery(this.titleText, this.kameraInterfejsu);
    this.dodajPrzyciskUstawien();
    this.zastosujUstawieniaGrafiki();
  },

  przeniesDoKamery(element, kamera) {
    for (const inna of this.cameras.cameras) {
      if (inna === kamera) {
        element.cameraFilter &= ~inna.id;
      } else {
        inna.ignore(element);
      }
    }
    return element;
  },

  przeniesNaInterfejs(element, przesuniecieX = 0, przesuniecieY = 0) {
    element.x += przesuniecieX;
    element.y += przesuniecieY;
    element.setScrollFactor(0);
    return this.przeniesDoKamery(element, this.kameraInterfejsu);
  },

  zastosujUstawieniaGrafiki() {
    const skala = this.ustawieniaGrafiki.interfejs / 100;
    const lewy = Math.round(LEFT_PANEL * skala);
    const prawy = Math.round(RIGHT_PANEL * skala);
    const wysokosc = Math.round(HEIGHT * skala);
    const gora = Math.round((HEIGHT - wysokosc) / 2);

    // Panele mają własne współrzędne projektowe 280/200 x 720.
    this.kameraPostaci
      .setOrigin(0, 0)
      .setViewport(0, gora, lewy, wysokosc)
      .setScroll(0, 0)
      .setZoom(skala);
    this.kameraPanelu
      .setOrigin(0, 0)
      .setViewport(WIDTH - prawy, gora, prawy, wysokosc)
      .setScroll(WIDTH - RIGHT_PANEL, 0)
      .setZoom(skala);

    const swiat = this.cameras.main;
    swiat.setViewport(lewy, 0, WIDTH - lewy - prawy, HEIGHT);
    swiat.setZoom(this.ustawieniaGrafiki.mapa / 100);
    swiat.setRoundPixels(true);
    if (this.currentMap) {
      this.ustawGraniceMapy(this.currentMap);
    }
    if (this.player) swiat.centerOn(this.player.x, this.player.y);

    this.kameraInterfejsu.setZoom(skala);
    // Zoom kamery UI odbywa się wokół środka ekranu.
    this.chatPanel?.sync();
    this.titleText.setPosition(
      WIDTH / 2 + (lewy + 12 - WIDTH / 2) / skala,
      HEIGHT / 2 + (12 - HEIGHT / 2) / skala
    );
  },

  zmienUstawieniaGrafiki(mapa, interfejs) {
    this.ustawieniaGrafiki = {
      mapa: procent(mapa, 75, 150, DEFAULTS.mapa),
      interfejs: procent(interfejs, 75, 100, DEFAULTS.interfejs)
    };
    this.zastosujUstawieniaGrafiki();
    if (this.wartoscMapy) this.wartoscMapy.setText(this.ustawieniaGrafiki.mapa + '%');
    if (this.wartoscInterfejsu) this.wartoscInterfejsu.setText(this.ustawieniaGrafiki.interfejs + '%');
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.ustawieniaGrafiki));
      if (this.statusUstawien) this.statusUstawien.setText('Ustawienia zapisane automatycznie.');
    } catch {
      if (this.statusUstawien) this.statusUstawien.setText('Brak dostępu do zapisu w przeglądarce.');
    }
  },

  dodajPrzyciskUstawien() {
    const tlo = this.add.rectangle(1180, 374, 164, 44, 0x8c6948)
      .setStrokeStyle(2, 0xe6c58e).setDepth(11003)
      .setInteractive({ useHandCursor: true });
    const napis = this.add.text(1180, 374, 'USTAWIENIA', {
      fontFamily: 'Georgia, serif', fontSize: '15px',
      color: '#fff5d6', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(11004);
    for (const element of [tlo, napis]) {
      this.dodajElementPanelu(element);
      this.przeniesDoKamery(element, this.kameraPanelu);
    }
    tlo.on('pointerover', () => tlo.setFillStyle(0x9b7752));
    tlo.on('pointerout', () => tlo.setFillStyle(0x8c6948));
    tlo.on('pointerdown', (pointer, x, y, event) => {
      event.stopPropagation();
      this.pokazUstawieniaGrafiki();
    });
  },

  pokazUstawieniaGrafiki() {
    if (this.combatPanel || this.ustawieniaOtwarte || this.dialogOpen || this.menuNPC || this.journalOpen) return;
    this.ustawieniaOtwarte = true;
    this.zatrzymajRuch();
    this.sterowanieReczne = false;
    this.elementyUstawien = [];

    const dodaj = (element, depth = 16000) => {
      this.elementyUstawien.push(element);
      return this.przeniesNaInterfejs(element.setDepth(depth), 0, 60);
    };
    const tekst = (x, y, value, size = 16, depth = 16003) => dodaj(
      this.add.text(x, y, value, {
        fontFamily: 'Georgia, serif', fontSize: size + 'px',
        color: '#fff0bd', align: 'center'
      }).setOrigin(0.5), depth
    );
    const przycisk = (x, y, w, label, action) => {
      const tlo = dodaj(this.add.rectangle(x, y, w, 36, 0x8c6948)
        .setStrokeStyle(1, 0xe6c58e)
        .setInteractive({ useHandCursor: true }), 16004);
      tekst(x, y, label, 15, 16005);
      tlo.on('pointerover', () => tlo.setFillStyle(0xb18a5d));
      tlo.on('pointerout', () => tlo.setFillStyle(0x8c6948));
      tlo.on('pointerdown', (pointer, lx, ly, event) => {
        event.stopPropagation();
        action();
      });
    };

    // Duża przesłona blokuje wszystkie kliknięcia również przy UI 75%.
    const przeslona = dodaj(this.add.rectangle(640, 300, 1800, 1100, 0x000000, 0.65)
      .setInteractive(), 16000);
    przeslona.on('pointerdown', (pointer, x, y, event) => event.stopPropagation());

    dodaj(this.add.rectangle(640, 320, 480, 408, 0x79583c)
      .setStrokeStyle(3, 0xc5a477), 16001);
    tekst(640, 141, 'USTAWIENIA GRAFIKI', 22);
    dodaj(this.add.rectangle(640, 164, 420, 2, 0xc5a477), 16002);

    tekst(640, 192, 'Przybliżenie mapy (75–150%)', 16);
    this.wartoscMapy = tekst(640, 226, this.ustawieniaGrafiki.mapa + '%', 21);
    przycisk(535, 226, 58, '−', () => this.zmienUstawieniaGrafiki(
      this.ustawieniaGrafiki.mapa - 5, this.ustawieniaGrafiki.interfejs));
    przycisk(745, 226, 58, '+', () => this.zmienUstawieniaGrafiki(
      this.ustawieniaGrafiki.mapa + 5, this.ustawieniaGrafiki.interfejs));

    tekst(640, 270, 'Skala interfejsu (75–100%)', 16);
    this.wartoscInterfejsu = tekst(640, 304, this.ustawieniaGrafiki.interfejs + '%', 21);
    przycisk(535, 304, 58, '−', () => this.zmienUstawieniaGrafiki(
      this.ustawieniaGrafiki.mapa, this.ustawieniaGrafiki.interfejs - 5));
    przycisk(745, 304, 58, '+', () => this.zmienUstawieniaGrafiki(
      this.ustawieniaGrafiki.mapa, this.ustawieniaGrafiki.interfejs + 5));

    tekst(640, 351, 'Ostre piksele: włączone', 14);
    this.statusUstawien = tekst(640, 378, 'Zmiany zapisywane w tej przeglądarce.', 13);
    przycisk(555, 432, 150, 'Domyślne', () => this.zmienUstawieniaGrafiki(100, 100));
    przycisk(725, 432, 150, 'Zamknij', () => this.zamknijUstawieniaGrafiki());
    przycisk(640, 477, 320, 'Pełny ekran / okno', () => {
      this.scale.toggleFullscreen();
    });
  },

  zamknijUstawieniaGrafiki() {
    for (const element of this.elementyUstawien) element.destroy();
    this.elementyUstawien = [];
    this.wartoscMapy = null;
    this.wartoscInterfejsu = null;
    this.statusUstawien = null;
    this.ustawieniaOtwarte = false;
  },

  // Współrzędne świata -> ekran -> współrzędne niezależnego UI.
  pozycjaNPCNaInterfejsie(npc) {
    const c = this.cameras.main;
    const ekranX = c.x + c.width / 2 + (npc.x - c.scrollX - c.width / 2) * c.zoom;
    const ekranY = c.y + c.height / 2 + (npc.y - c.scrollY - c.height / 2) * c.zoom;
    const s = this.ustawieniaGrafiki.interfejs / 100;
    const odwrocX = x => WIDTH / 2 + (x - WIDTH / 2) / s;
    const odwrocY = y => HEIGHT / 2 + (y - HEIGHT / 2) / s;
    return {
      x: Phaser.Math.Clamp(odwrocX(ekranX), odwrocX(c.x + 5), odwrocX(c.x + c.width - 5) - 140),
      y: Phaser.Math.Clamp(odwrocY(ekranY), odwrocY(5), odwrocY(HEIGHT - 5) - 42)
    };
  }
};

export default GraphicsSettings;
