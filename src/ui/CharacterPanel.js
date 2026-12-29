
import PlayerStats from '../player/PlayerStats.js';

const CharacterPanel = {

  utworzPanelPostaci() {
    this.elementyPaneluPostaci = [];

    this.kameraPostaci = this.cameras.add(0, 0, 240, 600);
    this.kameraPostaci.setScroll(0, 0);
    this.kameraPostaci.ignore(this.children.list);

    const dodaj = element => {
      element.setDepth(15000);
      this.elementyPaneluPostaci.push(element);

      this.cameras.main.ignore(element);

      if (this.kameraPanelu) {
        this.kameraPanelu.ignore(element);
      }

      return element;
    };

    // TŁO PANELU – LEKKO CIEMNIEJSZY BRĄZ
    const tlo = this.add.rectangle(
      120, 300, 236, 596, 0x765638, 1
    );
    tlo.setStrokeStyle(3, 0xb9956c);
    dodaj(tlo);

    this.postacGracza = PlayerStats.createCharacter(
      'Wędrowiec',
      'wojownik'
    );

    this.dodajTekstPostaci(
      120, 21, 'POSTAĆ', 21, '#fff0bd', true, dodaj
    );

    this.dodajTekstPostaci(
      120, 49, this.postacGracza.nickname,
      16, '#ffffff', true, dodaj
    );

    this.dodajTekstPostaci(
      120, 72,
      'Poziom 1 • ' + PlayerStats.getProfessionName(this.postacGracza),
      11, '#f0d5a5', false, dodaj
    );

    this.dodajLiniePostaci(120, 88, dodaj);

    // TYLKO HP
    this.dodajPasekPostaci(
      120, 99,
      'ŻYCIE',
      this.postacGracza.resources.hp.current,
      this.postacGracza.resources.hp.max,
      0x9e3430,
      dodaj
    );

    this.dodajLiniePostaci(120, 137, dodaj);

    this.dodajTekstPostaci(
      120, 151, 'EKWIPUNEK',
      12, '#fff0bd', true, dodaj
    );

    // EKWIPUNEK – SYMETRYCZNA PIRAMIDKA
    // Rząd 1: sam hełm
    this.dodajSlotPostaci(120, 178, 'H', 'Hełm', dodaj);

    // Rząd 2: naszyjnik i pierścień
    this.dodajSlotPostaci(101, 216, 'N', 'Naszyjnik', dodaj);
    this.dodajSlotPostaci(139, 216, 'P', 'Pierścień', dodaj);

    // Rząd 3: dwie bronie i zbroja
    this.dodajSlotPostaci(82, 254, 'B', 'Broń lewa', dodaj);
    this.dodajSlotPostaci(120, 254, 'Z', 'Zbroja', dodaj);
    this.dodajSlotPostaci(158, 254, 'B', 'Broń prawa', dodaj);

    // Rząd 4: buty
    this.dodajSlotPostaci(120, 292, 'B', 'Buty', dodaj);

    this.dodajLiniePostaci(120, 319, dodaj);

    this.dodajTekstPostaci(
      120, 332, 'PLECAK',
      12, '#fff0bd', true, dodaj
    );

    // PLECAK – 25 SLOTÓW 32 x 32
    const rozmiar = 32;
    const odstep = 3;
    const startX = 34;
    const startY = 350;

    for (let wiersz = 0; wiersz < 5; wiersz++) {
      for (let kolumna = 0; kolumna < 5; kolumna++) {
        const x = startX + kolumna * (rozmiar + odstep);
        const y = startY + wiersz * (rozmiar + odstep);

        const slot = this.add.rectangle(
          x + rozmiar / 2,
          y + rozmiar / 2,
          rozmiar,
          rozmiar,
          0x55402d,
          1
        );

        slot.setStrokeStyle(1, 0xb9956c);
        dodaj(slot);

        slot.setInteractive({ useHandCursor: true });

        slot.on('pointerover', () => {
          slot.setFillStyle(0x765638, 1);
        });

        slot.on('pointerout', () => {
          slot.setFillStyle(0x55402d, 1);
        });
      }
    }

    // STATYSTYKI
    this.dodajLiniePostaci(120, 533, dodaj);

    const statystyki = PlayerStats.getStats(this.postacGracza);

    const tekstStatystyk =
      'SIŁA: ' + statystyki.strength +
      '     ZRĘCZNOŚĆ: ' + statystyki.dexterity +
      '\nINTELIGENCJA: ' + statystyki.intelligence +
      '\nPANCERZ: ' + statystyki.armor +
      '     UNIK: ' + statystyki.dodge;

    const statystykiTekst = this.add.text(
      120, 542, tekstStatystyk, {
        fontFamily: 'Georgia, serif',
        fontSize: '10px',
        color: '#fff0bd',
        align: 'center',
        lineSpacing: 2
      }
    );

    statystykiTekst.setOrigin(0.5, 0);
    dodaj(statystykiTekst);
  },

  dodajTekstPostaci(x, y, tekst, rozmiar, kolor, pogrubienie, dodaj) {
    const element = this.add.text(x, y, tekst, {
      fontFamily: 'Georgia, serif',
      fontSize: rozmiar + 'px',
      color: kolor,
      fontStyle: pogrubienie ? 'bold' : 'normal'
    });

    element.setOrigin(0.5);
    dodaj(element);

    return element;
  },

  dodajLiniePostaci(x, y, dodaj) {
    const linia = this.add.rectangle(
      x, y, 205, 1, 0xb9956c, 1
    );

    dodaj(linia);
  },

  dodajPasekPostaci(x, y, nazwa, aktualne, maksymalne, kolor, dodaj) {
    const szerokosc = 190;

    const etykieta = this.add.text(
      x - 95, y,
      nazwa + ': ' + aktualne + '/' + maksymalne,
      {
        fontFamily: 'Georgia, serif',
        fontSize: '10px',
        color: '#fff0bd'
      }
    );

    dodaj(etykieta);

    const tlo = this.add.rectangle(
      x, y + 15, szerokosc, 8, 0x39291e, 1
    );

    tlo.setStrokeStyle(1, 0xb9956c);
    dodaj(tlo);

    const procent = maksymalne > 0
      ? Math.max(0, Math.min(1, aktualne / maksymalne))
      : 0;

    const szerokoscPaska = szerokosc * procent;

    if (szerokoscPaska > 0) {
      const pasek = this.add.rectangle(
        x - szerokosc / 2 + szerokoscPaska / 2,
        y + 15,
        szerokoscPaska,
        6,
        kolor,
        1
      );

      dodaj(pasek);
    }
  },

  dodajSlotPostaci(x, y, symbol, nazwa, dodaj) {
    const slot = this.add.rectangle(
      x, y, 32, 32, 0x55402d, 1
    );

    slot.setStrokeStyle(1, 0xb9956c);
    dodaj(slot);

    slot.setInteractive({ useHandCursor: true });

    const napis = this.add.text(x, y, symbol, {
      fontFamily: 'Georgia, serif',
      fontSize: '11px',
      color: '#e5cda9',
      fontStyle: 'bold'
    });

    napis.setOrigin(0.5);
    dodaj(napis);

    slot.on('pointerover', () => {
      slot.setFillStyle(0x765638, 1);
    });

    slot.on('pointerout', () => {
      slot.setFillStyle(0x55402d, 1);
    });

    slot.on('pointerdown', () => {
      console.log('Slot ekwipunku:', nazwa);
    });
  }
};

export default CharacterPanel;
