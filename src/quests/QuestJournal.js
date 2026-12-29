
import Phaser from 'phaser';

const QuestJournal = {

  // ==================================================
  // PANEL BOCZNY ARDEI
  // ==================================================

  utworzPanelBoczny() {

    this.panelElementy = [];

    this.kameraPanelu = this.cameras.add(800, 0, 240, 600);
    this.kameraPanelu.setScroll(800, 0);
    this.kameraPanelu.ignore(this.children.list);

    const tlo = this.add.rectangle(
      920, 300, 236, 596, 0x896745, 1
    );
    tlo.setStrokeStyle(3, 0xc5a477);
    tlo.setDepth(11000);
    this.dodajElementPanelu(tlo);

    const tytul = this.add.text(920, 32, 'ARDEA', {
      fontFamily: 'Georgia, serif',
      fontSize: '28px',
      color: '#fff0bd',
      fontStyle: 'bold'
    });
    tytul.setOrigin(0.5);
    tytul.setDepth(11002);
    this.dodajElementPanelu(tytul);

    const podtytul = this.add.text(920, 62, 'PANEL GRACZA', {
      fontFamily: 'Georgia, serif',
      fontSize: '12px',
      color: '#e5cda9'
    });
    podtytul.setOrigin(0.5);
    podtytul.setDepth(11002);
    this.dodajElementPanelu(podtytul);

    const linia = this.add.rectangle(920, 85, 205, 2, 0xc5a477);
    linia.setDepth(11002);
    this.dodajElementPanelu(linia);

    this.dodajKafelekPanelu('ZADANIA', 125, true);
    this.dodajKafelekPanelu('ZNAJOMI', 185, false);
    this.dodajKafelekPanelu('EKWIPUNEK', 245, false);
    this.dodajKafelekPanelu('POSTAĆ', 305, false);
    this.dodajKafelekPanelu('UMIEJĘTNOŚCI', 365, false);
    this.dodajKafelekPanelu('GILDIA', 425, false);

    const stopka = this.add.text(920, 560, 'ŚWIAT ARDEI', {
      fontFamily: 'Georgia, serif',
      fontSize: '12px',
      color: '#e5cda9'
    });
    stopka.setOrigin(0.5);
    stopka.setDepth(11002);
    this.dodajElementPanelu(stopka);

    this.cameras.main.ignore(this.panelElementy);
  },

  dodajElementPanelu(element) {
    this.panelElementy.push(element);
    return element;
  },

  dodajKafelekPanelu(nazwa, y, aktywny) {

    const kolorTla = aktywny ? 0xa07a53 : 0x936f4c;

    const kafelek = this.add.rectangle(
      920, y, 190, 44, kolorTla, 1
    );

    kafelek.setStrokeStyle(
      aktywny ? 2 : 1,
      aktywny ? 0xe6c58e : 0xb9966d
    );

    kafelek.setDepth(11003);
    this.dodajElementPanelu(kafelek);

    const napis = this.add.text(920, y, nazwa, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#fff5d6',
      fontStyle: 'bold'
    });

    napis.setOrigin(0.5);
    napis.setDepth(11004);
    this.dodajElementPanelu(napis);

    if (aktywny) {
      kafelek.setInteractive({ useHandCursor: true });

      kafelek.on('pointerover', () => {
        kafelek.setFillStyle(0xb18a5d, 1);
      });

      kafelek.on('pointerout', () => {
        kafelek.setFillStyle(0xa07a53, 1);
      });

      kafelek.on('pointerdown', () => {
        this.pokazDziennikZadan();
      });
    }
  },

  // ==================================================
  // OTWIERANIE DZIENNIKA
  // ==================================================

  pokazDziennikZadan() {

    if (this.dialogOpen || this.menuNPC || this.journalOpen) return;

    this.journalOpen = true;
    this.zatrzymajRuch();

    this.zakladkaDziennika = 'wszystkie';
    this.dziennikElementy = [];

    const przyciemnienie = this.add.rectangle(
      400, 300, 790, 590, 0x000000, 0.72
    );
    this.dodajElementDziennika(przyciemnienie, 14000);

    const panel = this.add.rectangle(
      400, 300, 560, 390, 0x79583c, 0.99
    );
    panel.setStrokeStyle(3, 0xc5a477);
    this.dodajElementDziennika(panel, 14001);

    const tytul = this.add.text(400, 112, 'DZIENNIK ZADAŃ', {
      fontFamily: 'Georgia, serif',
      fontSize: '23px',
      color: '#fff0bd',
      fontStyle: 'bold'
    });
    tytul.setOrigin(0.5);
    this.dodajElementDziennika(tytul, 14002);

    const linia = this.add.rectangle(
      400, 140, 500, 2, 0xc5a477
    );
    this.dodajElementDziennika(linia, 14002);

    this.odswiezZakladkiDziennika();
  },

  // ==================================================
  // ZAKŁADKI
  // ==================================================

  odswiezZakladkiDziennika() {

    this.usunElementyZakladek();

    const zakladki = [
      { id: 'wszystkie', nazwa: 'WSZYSTKIE', x: 220 },
      { id: 'aktywne', nazwa: 'AKTYWNE', x: 400 },
      { id: 'ukonczone', nazwa: 'UKOŃCZONE', x: 580 }
    ];

    zakladki.forEach(zakladka => {

      const wybrana = this.zakladkaDziennika === zakladka.id;

      const tlo = this.add.rectangle(
        zakladka.x, 170, 150, 34,
        wybrana ? 0xa07a53 : 0x896745
      );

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
      400, 198, 500, 2, 0xc5a477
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

  // ==================================================
  // WSZYSTKIE ZADANIA
  // ==================================================

  wyswietlWszystkieZadania() {

    const zadania = Object.entries(this.questDefinicje || {});
    let y = 225;

    if (zadania.length === 0) {
      this.dodajTekstDziennika(
        130, y, 'Nie odkryto jeszcze żadnych zadań.', '#fff0bd'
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
        130, y, zadanie.nazwa, '#fff0bd', 17, 390
      );

      this.dodajTekstDziennika(
        555, y + 2, status, kolor, 11, 100
      );

      y += 27;

      this.dodajTekstDziennika(
        130, y, zadanie.opis || '', '#fff5df', 13, 420
      );

      y += 38;

      (zadanie.cele || []).forEach(cel => {

        const postep = aktywne
          ? aktywne.cele.find(c => c.id === cel.id)?.postep || 0
          : ukonczone ? cel.wymagane : 0;

        this.dodajTekstDziennika(
          150, y,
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

  // ==================================================
  // AKTYWNE ZADANIA
  // ==================================================

  wyswietlAktywneZadania() {

    const zadania = this.pobierzAktywneZadania();
    let y = 225;

    if (zadania.length === 0) {
      this.dodajTekstDziennika(
        130, y, 'Nie masz obecnie żadnych aktywnych zadań.', '#fff0bd'
      );
      return;
    }

    zadania.forEach(zadanie => {

      this.dodajTekstDziennika(
        130, y, '● ' + zadanie.nazwa, '#9bea91', 17
      );

      y += 28;

      this.dodajTekstDziennika(
        130, y, zadanie.opis, '#fff5df', 13
      );

      y += 38;

      zadanie.cele.forEach(cel => {

        const gotowy = cel.postep >= cel.wymagane;

        this.dodajTekstDziennika(
          150, y,
          (gotowy ? '✓ ' : '• ') +
            cel.nazwa + ': ' + cel.postep + '/' + cel.wymagane,
          gotowy ? '#9bea91' : '#fff5df',
          13
        );

        y += 23;
      });

      if (zadanie.status === 'gotowe') {
        this.dodajTekstDziennika(
          150, y, 'Zadanie gotowe do oddania.', '#9bea91', 12
        );
        y += 26;
      }

      y += 10;
    });
  },

  // ==================================================
  // UKOŃCZONE ZADANIA
  // ==================================================

  wyswietlUkonczoneZadania() {

    const zadania = this.questUkonczone || [];
    let y = 225;

    if (zadania.length === 0) {
      this.dodajTekstDziennika(
        130, y, 'Nie ukończono jeszcze żadnego zadania.', '#fff0bd'
      );
      return;
    }

    zadania.forEach(id => {

      const definicja = this.questDefinicje[id];
      const nazwa = definicja ? definicja.nazwa : id;

      this.dodajTekstDziennika(
        130, y, '✓ ' + nazwa, '#b9edaa', 16
      );

      y += 30;

      if (definicja && definicja.opis) {
        this.dodajTekstDziennika(
          150, y, definicja.opis, '#fff0d0', 12
        );
        y += 36;
      }
    });
  },

  // ==================================================
  // ELEMENTY OKNA
  // ==================================================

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

    // Dziennik należy do głównego widoku, nie do bocznej kamery.
    if (this.kameraPanelu) {
      this.kameraPanelu.ignore(element);
    }
  },

  usunElementyZakladek() {

    if (!this.dziennikElementy) return;

    const stale = this.dziennikElementy.splice(0, 3);

    this.dziennikElementy.forEach(element => element.destroy());

    this.dziennikElementy = stale;
  },

  dodajPrzyciskZamknijDziennik() {

    const tlo = this.add.rectangle(
      400, 465, 100, 32, 0xa07a53
    );

    tlo.setStrokeStyle(1, 0xe6c58e);
    tlo.setInteractive({ useHandCursor: true });

    tlo.on('pointerover', () => {
      tlo.setFillStyle(0xb18a5d);
    });

    tlo.on('pointerout', () => {
      tlo.setFillStyle(0xa07a53);
    });

    tlo.on('pointerdown', () => {
      this.zamknijDziennikZadan();
    });

    this.dodajElementDziennika(tlo, 14005);

    const napis = this.add.text(400, 465, 'Zamknij', {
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
