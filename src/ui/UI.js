
import Phaser from 'phaser';

const UI = {

  // ==================================================
  // POMOCNICZA OBSŁUGA KAMERY PANELU
  // ==================================================

  ignorujKamerePanelu(element) {
    if (this.kameraPanelu && element) {
      this.kameraPanelu.ignore(element);
    }
    return element;
  },

  // ==================================================
  // MENU NPC
  // ==================================================

  pokazMenuNPC(x, y) {
    this.zamknijMenuNPC();

    const szerokosc = 140;
    const wysokosc = 42;

    const menuX = Phaser.Math.Clamp(x, 5, 800 - szerokosc - 5);
    const menuY = Phaser.Math.Clamp(y, 5, 600 - wysokosc - 5);

    const tlo = this.add.rectangle(
      menuX,
      menuY,
      szerokosc,
      wysokosc,
      0x222222,
      0.97
    );

    tlo.setOrigin(0, 0);
    tlo.setStrokeStyle(2, 0xc6a45c);
    tlo.setScrollFactor(0);
    tlo.setDepth(12000);

    this.ignorujKamerePanelu(tlo);

    tlo.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, szerokosc, wysokosc),
      Phaser.Geom.Rectangle.Contains
    );

    const napis = this.add.text(
      menuX + 15,
      menuY + 9,
      'Rozmawiaj',
      {
        fontSize: '18px',
        color: '#ffffff'
      }
    );

    napis.setScrollFactor(0);
    napis.setDepth(12001);

    this.ignorujKamerePanelu(napis);

    tlo.on('pointerover', () => {
      tlo.setFillStyle(0x444444, 0.98);
      napis.setColor('#ffdc83');
    });

    tlo.on('pointerout', () => {
      tlo.setFillStyle(0x222222, 0.97);
      napis.setColor('#ffffff');
    });

    tlo.on('pointerdown', () => {
      this.zamknijMenuNPC();
      this.pokazDialog();
    });

    this.menuNPC = [tlo, napis];
  },

  zamknijMenuNPC() {
    if (this.menuNPC) {
      this.menuNPC.forEach(element => element.destroy());
      this.menuNPC = null;
    }
  },

  // ==================================================
  // DIALOGUE TREE
  // ==================================================

  pokazDialog() {
    this.zamknijDialog();

    this.dialogOpen = true;
    this.zatrzymajRuch();

    this.dialogSciezka = {
      jan1: {
        osoba: 'Starzec Jan',
        kolor: '#ffdc83',
        tekst: 'Witaj, wędrowcze! Co przygnało cię w nasze strony?',
        odpowiedzi: [
          { tekst: 'Witaj. Trafiłem tu właściwie przez przypadek. Jest tu coś wartego uwagi?', nastepny: 'jan2' },
          { tekst: 'Zakończ rozmowę.', nastepny: null }
        ]
      },
      jan2: {
        osoba: 'Starzec Jan',
        kolor: '#ffdc83',
        tekst: 'Nic ciekawego u nas nie znajdziesz. Bagna, lasy i wszechobecne bestie, które zapuszczają się coraz bliżej naszych wiosek.',
        odpowiedzi: [
          { tekst: 'Widziałem w okolicy sporo wilków i niedźwiedzi. Może mógłbym wam pomóc?', nastepny: 'jan3' },
          { tekst: 'Rozumiem. Może jeszcze się rozejrzę.', nastepny: null }
        ]
      },
      jan3: {
        osoba: 'Starzec Jan',
        kolor: '#ffdc83',
        tekst: 'Doprawdy? Bardzo byś nam pomógł. W zamian mogę zaoferować ci strawę, nocleg i kilka sztuk złota.',
        odpowiedzi: [
          { tekst: 'Przyjmuję zlecenie.', akcja: 'przyjmij' },
          { tekst: 'Może później. Muszę się jeszcze rozejrzeć.', nastepny: null }
        ]
      },
      jan4: {
        osoba: 'Wędrowiec',
        kolor: '#a9d6ff',
        tekst: 'W takim razie ruszam!',
        odpowiedzi: [
          { tekst: 'Zakończ rozmowę.', nastepny: null }
        ]
      }
    };

    this.wyswietlWezelDialogu('jan1');
  },

  wyswietlWezelDialogu(id) {
    this.wyczyscElementyDialogu();

    const wezel = this.dialogSciezka[id];
    if (!wezel) {
      this.zamknijDialog();
      return;
    }

    this.utworzPanelDialogu();

    const imie = this.add.text(55, 438, wezel.osoba, {
      fontFamily: 'Georgia, serif',
      fontSize: '21px',
      color: wezel.kolor,
      fontStyle: 'bold'
    });
    imie.setScrollFactor(0);
    imie.setDepth(13001);
    this.ignorujKamerePanelu(imie);

    const tekst = this.add.text(55, 469, wezel.tekst, {
      fontFamily: 'Georgia, serif',
      fontSize: '17px',
      color: '#f1eadb',
      wordWrap: { width: 690 },
      lineSpacing: 3
    });
    tekst.setScrollFactor(0);
    tekst.setDepth(13001);
    this.ignorujKamerePanelu(tekst);

    this.dialogNPC.push(imie, tekst);

    wezel.odpowiedzi.forEach((odpowiedz, indeks) => {
      this.dodajOdpowiedzDialogu(
        45,
        520 + indeks * 34,
        710,
        29,
        indeks + 1,
        odpowiedz.tekst,
        () => this.wybierzOdpowiedz(odpowiedz)
      );
    });
  },

  wybierzOdpowiedz(odpowiedz) {
    if (odpowiedz.akcja === 'przyjmij') {
      const przyjeto = this.przyjmijZadanie('zlecenie_jana');

      if (przyjeto) {
        this.wyswietlWezelDialogu('jan4');
      } else {
        this.pokazKomunikatDialogu(
          'To zlecenie masz już przyjęte lub zostało wcześniej ukończone.'
        );
      }
      return;
    }

    if (odpowiedz.nastepny) {
      this.wyswietlWezelDialogu(odpowiedz.nastepny);
    } else {
      this.zamknijDialog();
    }
  },

  utworzPanelDialogu() {
    const tlo = this.add.rectangle(
      400, 510, 760, 170, 0x211a12, 0.97
    );
    tlo.setStrokeStyle(2, 0xc6a45c);
    tlo.setScrollFactor(0);
    tlo.setDepth(13000);
    this.ignorujKamerePanelu(tlo);
    this.dialogNPC.push(tlo);

    const ozdobnaLinia = this.add.rectangle(
      400, 462, 720, 1, 0x80613a, 0.9
    );
    ozdobnaLinia.setScrollFactor(0);
    ozdobnaLinia.setDepth(13001);
    this.ignorujKamerePanelu(ozdobnaLinia);
    this.dialogNPC.push(ozdobnaLinia);
  },

  dodajOdpowiedzDialogu(
    x, y, szerokosc, wysokosc, numer, napis, akcja
  ) {
    const tlo = this.add.rectangle(
      x, y, szerokosc, wysokosc, 0x382c20, 0.95
    );
    tlo.setOrigin(0, 0);
    tlo.setStrokeStyle(1, 0x80613a);
    tlo.setScrollFactor(0);
    tlo.setDepth(13002);

    this.ignorujKamerePanelu(tlo);

    tlo.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, szerokosc, wysokosc),
      Phaser.Geom.Rectangle.Contains
    );

    const tekst = this.add.text(
      x + 12, y + 5, numer + '.  ' + napis, {
        fontFamily: 'Georgia, serif',
        fontSize: '15px',
        color: '#e8d8b8'
      }
    );
    tekst.setScrollFactor(0);
    tekst.setDepth(13003);

    this.ignorujKamerePanelu(tekst);

    tlo.on('pointerover', () => {
      tlo.setFillStyle(0x665033, 1);
      tekst.setColor('#ffdc83');
    });

    tlo.on('pointerout', () => {
      tlo.setFillStyle(0x382c20, 0.95);
      tekst.setColor('#e8d8b8');
    });

    tlo.on('pointerdown', akcja);
    this.dialogNPC.push(tlo, tekst);
  },

  pokazKomunikatDialogu(wiadomosc) {
    this.wyczyscElementyDialogu();
    this.utworzPanelDialogu();

    const tekst = this.add.text(55, 470, wiadomosc, {
      fontFamily: 'Georgia, serif',
      fontSize: '17px',
      color: '#ffffff',
      wordWrap: { width: 690 }
    });
    tekst.setScrollFactor(0);
    tekst.setDepth(13001);
    this.ignorujKamerePanelu(tekst);
    this.dialogNPC.push(tekst);

    this.dodajOdpowiedzDialogu(
      45, 550, 710, 29, 1, 'Zakończ rozmowę.',
      () => this.zamknijDialog()
    );
  },

  wyczyscElementyDialogu() {
    if (this.dialogNPC) {
      this.dialogNPC.forEach(element => element.destroy());
    }
    this.dialogNPC = [];
  },

  zamknijDialog() {
    this.wyczyscElementyDialogu();
    this.dialogNPC = null;
    this.dialogOpen = false;
    this.dialogSciezka = null;
  }
};

export default UI;
