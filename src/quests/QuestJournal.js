import {roundedBox} from '../ui/WindowSkin.js';

import Phaser from 'phaser';

const QuestJournal = {

  pokazDziennikZadan() {

    if (this.worldMapOpen || this.combatPanel || this.dialogOpen || this.menuNPC || this.journalOpen || this.ustawieniaOtwarte) return;

    this.journalOpen = true;
    this.zatrzymajRuch();

    this.zakladkaDziennika = 'wszystkie';
    this.dziennikElementy = [];

    const przyciemnienie = this.add.rectangle(
      640, 300, 920, 1200, 0x000000, 0.72
    );
    this.dodajElementDziennika(przyciemnienie, 14000);

    const panel = roundedBox(this,640,300,560,390,0x79583c,.99,8);
    panel.setStrokeStyle(2,0xc5a477);
    this.dodajElementDziennika(panel,14001);

    const tytul = this.add.text(640, 112, 'DZIENNIK ZADAŃ', {
      fontFamily: 'Georgia, serif',
      fontSize: '23px',
      color: '#fff0bd',
      fontStyle: 'bold'
    });
    tytul.setOrigin(0.5);
    this.dodajElementDziennika(tytul, 14002);

    const linia = this.add.rectangle(
      640, 140, 500, 2, 0xc5a477
    );
    this.dodajElementDziennika(linia,14002);
    this.dziennikStaleElementy=this.dziennikElementy.length;

    this.odswiezZakladkiDziennika();
  },

  odswiezZakladkiDziennika() {

    this.usunElementyZakladek();

    const zakladki = [
      { id: 'wszystkie', nazwa: 'WSZYSTKIE', x: 460 },
      { id: 'aktywne', nazwa: 'AKTYWNE', x: 640 },
      { id: 'ukonczone', nazwa: 'UKOŃCZONE', x: 820 }
    ];

    zakladki.forEach(zakladka => {

      const wybrana = this.zakladkaDziennika === zakladka.id;

      const tlo=roundedBox(this,zakladka.x,170,150,34,wybrana?0xa07a53:0x896745,1,5);

      tlo.setStrokeStyle(
        1,
        wybrana ? 0xe6c58e : 0xb9966d
      );

      tlo.setInteractive({ useHandCursor: true });

      tlo.on('pointerover', () => {
        tlo.setFillStyle(0xb18a5d);
      });

      tlo.on('pointerout', () => {
        tlo.setFillStyle(
          wybrana ? 0xa07a53 : 0x896745
        );
      });

      tlo.on('pointerdown', () => {
        this.zakladkaDziennika = zakladka.id;
        this.odswiezZakladkiDziennika();
      });

      this.dodajElementDziennika(tlo, 14003);

      const napis = this.add.text(
        zakladka.x, 170, zakladka.nazwa, {
          fontFamily: 'Georgia, serif',
          fontSize: '13px',
          color: '#fff5d6',
          fontStyle: 'bold'
        }
      );

      napis.setOrigin(0.5);
      this.dodajElementDziennika(napis, 14004);
    });

    const separator = this.add.rectangle(
      640, 198, 500, 2, 0xc5a477
    );
    this.dodajElementDziennika(separator, 14003);

    this.wyswietlZawartoscZakladki();
    this.dodajPrzyciskZamknijDziennik();
  },

  wyswietlZawartoscZakladki() {

    if (this.zakladkaDziennika === 'wszystkie') {
      this.wyswietlWszystkieZadania();
    }

    if (this.zakladkaDziennika === 'aktywne') {
      this.wyswietlAktywneZadania();
    }

    if (this.zakladkaDziennika === 'ukonczone') {
      this.wyswietlUkonczoneZadania();
    }
  },

  wyswietlWszystkieZadania() {

    const zadania = Object.entries(this.questDefinicje || {});
    let y = 225;

    if (zadania.length === 0) {
      this.dodajTekstDziennika(
        370, y, 'Nie odkryto jeszcze żadnych zadań.', '#fff0bd'
      );
      return;
    }

    zadania.forEach(([id, zadanie]) => {

      const aktywne = this.questAktywne[id];
      const ukonczone = this.questUkonczone.includes(id);

      let status = 'DOSTĘPNE';
      let kolor = '#fff0bd';

      if (aktywne) {
        status = '● AKTYWNE';
        kolor = '#9bea91';
      }

      if (ukonczone) {
        status = '✓ UKOŃCZONE';
        kolor = '#b9edaa';
      }

      this.dodajTekstDziennika(
        370, y, zadanie.nazwa, '#fff0bd', 17, 390
      );

      this.dodajTekstDziennika(
        795, y + 2, status, kolor, 11, 100
      );

      y += 27;

      this.dodajTekstDziennika(
        370, y, zadanie.opis || '', '#fff5df', 13, 420
      );

      y += 38;

      (zadanie.cele || []).forEach(cel => {

        const postep = aktywne
          ? aktywne.cele.find(c => c.id === cel.id)?.postep || 0
          : ukonczone ? cel.wymagane : 0;

        this.dodajTekstDziennika(
          390, y,
          '• ' + cel.nazwa + ': ' + postep + '/' + cel.wymagane,
          aktywne ? '#b9edaa' : '#fff0d0',
          12,
          400
        );

        y += 20;
      });

      y += 8;
    });
  },

  wyswietlAktywneZadania() {

    const zadania = this.pobierzAktywneZadania();
    let y = 225;

    if (zadania.length === 0) {
      this.dodajTekstDziennika(
        370, y, 'Nie masz obecnie żadnych aktywnych zadań.', '#fff0bd'
      );
      return;
    }

    zadania.forEach(zadanie => {

      this.dodajTekstDziennika(
        370, y, '● ' + zadanie.nazwa, '#9bea91', 17
      );

      y += 28;

      this.dodajTekstDziennika(
        370, y, zadanie.opis, '#fff5df', 13
      );

      y += 38;

      zadanie.cele.forEach(cel => {

        const gotowy = cel.postep >= cel.wymagane;

        this.dodajTekstDziennika(
          390, y,
          (gotowy ? '✓ ' : '• ') +
            cel.nazwa + ': ' + cel.postep + '/' + cel.wymagane,
          gotowy ? '#9bea91' : '#fff5df',
          13
        );

        y += 23;
      });

      if (zadanie.status === 'gotowe') {
        this.dodajTekstDziennika(
          390, y, 'Zadanie gotowe do oddania.', '#9bea91', 12
        );
        y += 26;
      }

      y += 10;
    });
  },

  wyswietlUkonczoneZadania() {

    const zadania = this.questUkonczone || [];
    let y = 225;

    if (zadania.length === 0) {
      this.dodajTekstDziennika(
        370, y, 'Nie ukończono jeszcze żadnego zadania.', '#fff0bd'
      );
      return;
    }

    zadania.forEach(id => {

      const definicja = this.questDefinicje[id];
      const nazwa = definicja ? definicja.nazwa : id;

      this.dodajTekstDziennika(
        370, y, '✓ ' + nazwa, '#b9edaa', 16
      );

      y += 30;

      if (definicja && definicja.opis) {
        this.dodajTekstDziennika(
          390, y, definicja.opis, '#fff0d0', 12
        );
        y += 36;
      }
    });
  },

  dodajTekstDziennika(
    x, y, tekst, kolor = '#ffffff', rozmiar = 16, szerokosc = 420
  ) {

    const element = this.add.text(x, y, tekst, {
      fontFamily: 'Georgia, serif',
      fontSize: rozmiar + 'px',
      color: kolor,
      wordWrap: { width: szerokosc },
      lineSpacing: 3
    });

    this.dodajElementDziennika(element, 14004);
    return element;
  },

  dodajElementDziennika(element, depth) {
    element.setScrollFactor(0);
    element.setDepth(depth);

    this.dziennikElementy.push(element);

    this.przeniesDoOkna(element, 'dziennik');
  },

  usunElementyZakladek() {

    if (!this.dziennikElementy) return;

    const stale = this.dziennikElementy.splice(0,this.dziennikStaleElementy??3);

    this.dziennikElementy.forEach(element => element.destroy());

    this.dziennikElementy = stale;
  },

  dodajPrzyciskZamknijDziennik() {

    const tlo=roundedBox(this,640,465,100,32,0xa07a53,1,5);

    tlo.setStrokeStyle(1, 0xe6c58e);
    tlo.setInteractive({ useHandCursor: true });

    tlo.on('pointerover', () => {
      tlo.setFillStyle(0xb18a5d);
    });

    tlo.on('pointerout', () => {
      tlo.setFillStyle(0xa07a53);
    });

    tlo.on('pointerdown', (pointer, x, y, event) => {
      event.stopPropagation();
      this.zamknijDziennikZadan();
    });

    this.dodajElementDziennika(tlo, 14005);

    const napis = this.add.text(640, 465, 'Zamknij', {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      color: '#fff5d6'
    });

    napis.setOrigin(0.5);
    this.dodajElementDziennika(napis, 14006);
  },

  zamknijDziennikZadan() {

    if (this.dziennikElementy) {
      this.dziennikElementy.forEach(element => element.destroy());
      this.dziennikElementy = null;
    }

    this.journalOpen = false;
  }
};

export default QuestJournal;
