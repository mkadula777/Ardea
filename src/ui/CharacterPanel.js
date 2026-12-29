
import PlayerStats from '../player/PlayerStats.js';

const CharacterPanel = {

  utworzPanelPostaci() {
    this.elementyPaneluPostaci = [];

    // LEWY PANEL – 200 × 600
    this.kameraPostaci = this.cameras.add(0, 0, 200, 600);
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

    // TŁO PANELU
    const tlo = this.add.rectangle(
      100, 300, 196, 596, 0x765638, 1
    );

    tlo.setStrokeStyle(5, 0xb9956c);
    dodaj(tlo);

    // POSTAĆ GRACZA
    this.postacGracza = PlayerStats.createCharacter(
      'Wędrowiec',
      'wojownik'
    );

    this.dodajTekstPostaci(
      100, 21, 'POSTAĆ', 21, '#fff0bd', true, dodaj
    );

    this.dodajTekstPostaci(
      100, 49, this.postacGracza.nickname,
      16, '#ffffff', true, dodaj
    );

    this.dodajTekstPostaci(
      100, 72,
      'Poziom 1 • ' + PlayerStats.getProfessionName(this.postacGracza),
      10, '#f0d5a5', false, dodaj
    );

    this.dodajLiniePostaci(100, 88, dodaj);

    // ŻYCIE
    this.dodajPasekPostaci(
      100, 99,
      'ŻYCIE',
      this.postacGracza.resources.hp.current,
      this.postacGracza.resources.hp.max,
      0x9e3430,
      dodaj
    );

    this.dodajLiniePostaci(100, 137, dodaj);

    // WYPOSAŻENIE POSTACI
    this.dodajTekstPostaci(
      100, 151, 'WYPOSAŻENIE',
      12, '#fff0bd', true, dodaj
    );

    this.dodajSlotPostaci(
      100, 178, 'H', 'Hełm', dodaj
    );

    this.dodajSlotPostaci(
      81, 216, 'N', 'Naszyjnik', dodaj
    );

    this.dodajSlotPostaci(
      119, 216, 'P', 'Pierścień', dodaj
    );

    this.dodajSlotPostaci(
      62, 254, 'B', 'Broń lewa', dodaj
    );

    this.dodajSlotPostaci(
      100, 254, 'Z', 'Zbroja', dodaj
    );

    this.dodajSlotPostaci(
      138, 254, 'B', 'Broń prawa', dodaj
    );

    this.dodajSlotPostaci(
      100, 292, 'B', 'Buty', dodaj
    );

    this.dodajLiniePostaci(100, 317, dodaj);

    // EKWIPUNEK – DWIE STRONY PO 36 MIEJSC
    this.dodajTekstPostaci(
      100, 328, 'PLECAK',
      12, '#fff0bd', true, dodaj
    );

    this.ekwipunekStrony = [
      Array(36).fill(null),
      Array(36).fill(null)
    ];

    this.aktywnaStronaEkwipunku = 0;
    this.polaEkwipunku = [];
    this.przyciskiZakladekEkwipunku = [];

    // ZAKŁADKI 1 I 2
    const szerokoscZakladki = 48;
    const wysokoscZakladki = 20;

    [0, 1].forEach(numer => {
      const x = numer === 0 ? 72 : 128;

      const tloZakladki = this.add.rectangle(
        x, 350,
        szerokoscZakladki,
        wysokoscZakladki,
        0x55402d,
        1
      );

      tloZakladki.setStrokeStyle(1, 0xb9956c);
      dodaj(tloZakladki);

      const napisZakladki = this.add.text(
        x, 350,
        String(numer + 1),
        {
          fontFamily: 'Georgia, serif',
          fontSize: '12px',
          color: '#fff0bd',
          fontStyle: 'bold'
        }
      );

      napisZakladki.setOrigin(0.5);
      dodaj(napisZakladki);

      tloZakladki.setInteractive({
        useHandCursor: true
      });

      tloZakladki.on('pointerdown', () => {
        this.ustawStroneEkwipunku(numer);
      });

      this.przyciskiZakladekEkwipunku.push({
        tlo: tloZakladki,
        napis: napisZakladki
      });
    });

    // SIATKA 6 × 6
    const rozmiar = 24;
    const odstep = 3;

    const startX = 20.5;
    const startY = 366;

    for (let strona = 0; strona < 2; strona++) {
      for (let wiersz = 0; wiersz < 6; wiersz++) {
        for (let kolumna = 0; kolumna < 6; kolumna++) {

          const indeks = wiersz * 6 + kolumna;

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

          slot.setInteractive({
            useHandCursor: true
          });

          slot.on('pointerover', () => {
            slot.setFillStyle(0x765638, 1);
          });

          slot.on('pointerout', () => {
            slot.setFillStyle(0x55402d, 1);
          });

          slot.on('pointerdown', () => {
            const przedmiot =
              this.ekwipunekStrony[strona][indeks];

            console.log(
              'Strona:', strona + 1,
              'Miejsce:', indeks + 1,
              'Przedmiot:', przedmiot
            );
          });

          this.polaEkwipunku.push({
            slot,
            strona,
            indeks
          });
        }
      }
    }

    this.ustawStroneEkwipunku(0);

    // STATYSTYKI
    this.dodajLiniePostaci(100, 533, dodaj);

    const statystyki = PlayerStats.getStats(
      this.postacGracza
    );

    const tekstStatystyk =
      'SIŁA: ' + statystyki.strength +
      '   ZRĘCZNOŚĆ: ' + statystyki.dexterity +
      '\nINTELIGENCJA: ' + statystyki.intelligence +
      '\nPANCERZ: ' + statystyki.armor +
      '   UNIK: ' + statystyki.dodge;

    const statystykiTekst = this.add.text(
      100, 542, tekstStatystyk, {
        fontFamily: 'Georgia, serif',
        fontSize: '9px',
        color: '#fff0bd',
        align: 'center',
        lineSpacing: 2
      }
    );

    statystykiTekst.setOrigin(0.5, 0);
    dodaj(statystykiTekst);
  },

  // PRZEŁĄCZANIE STRON PLECAKA
  ustawStroneEkwipunku(numer) {
    if (numer !== 0 && numer !== 1) return;

    this.aktywnaStronaEkwipunku = numer;

    this.polaEkwipunku.forEach(pole => {
      pole.slot.setVisible(pole.strona === numer);
    });

    this.przyciskiZakladekEkwipunku.forEach(
      (zakladka, indeks) => {
        const aktywna = indeks === numer;

        zakladka.tlo.setFillStyle(
          aktywna ? 0x987044 : 0x55402d,
          1
        );

        zakladka.napis.setColor(
          aktywna ? '#ffffff' : '#d8bd94'
        );
      }
    );
  },

  // DODAWANIE PRZEDMIOTU DO PLECAKA
  dodajPrzedmiotDoEkwipunku(przedmiot) {
    for (let strona = 0; strona < 2; strona++) {
      const wolneMiejsce =
        this.ekwipunekStrony[strona].findIndex(
          miejsce => miejsce === null
        );

      if (wolneMiejsce !== -1) {
        this.ekwipunekStrony[strona][wolneMiejsce] =
          przedmiot;

        return {
          strona: strona + 1,
          miejsce: wolneMiejsce + 1
        };
      }
    }

    return false;
  },

  dodajTekstPostaci(
    x, y, tekst, rozmiar, kolor, pogrubienie, dodaj
  ) {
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
      x, y, 176, 1, 0xb9956c, 1
    );

    dodaj(linia);
  },

  dodajPasekPostaci(
    x, y, nazwa, aktualne, maksymalne, kolor, dodaj
  ) {
    const szerokosc = 170;

    const etykieta = this.add.text(
      x - 85, y,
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

    slot.setInteractive({
      useHandCursor: true
    });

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
      console.log('Slot wyposażenia:', nazwa);
    });
  }
};

export default CharacterPanel;
