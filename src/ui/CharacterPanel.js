import Phaser from 'phaser';
import PlayerStats from '../player/PlayerStats.js';

const CharacterPanel = {
  utworzPanelPostaci() {
    this.elementyPaneluPostaci = [];
    this.polaWyposazenia = [];
    this.kameraPostaci = this.cameras.add(0, 0, 280, 720);
    this.kameraPostaci.setScroll(0, 0);
    this.kameraPostaci.ignore(this.children.list);

    const dodaj = element => {
      element.setDepth(15000 + (element.type === 'Text' || element.type === 'Image' ? 1 : 0));
      this.elementyPaneluPostaci.push(element);
      // Późniejsze ikony przedmiotów nie mogą pojawić się na kamerze walki.
      if (this.przeniesDoKamery) this.przeniesDoKamery(element, this.kameraPostaci);
      else {
        for (const kamera of this.cameras.cameras) {
          if (kamera !== this.kameraPostaci) kamera.ignore(element);
        }
      }
      return element;
    };
    this.dodajElementPostaci = dodaj;

    dodaj(this.add.rectangle(140, 360, 276, 716, 0x765638).setStrokeStyle(3, 0xb9956c));
    this.postacGracza = PlayerStats.createCharacter('Evan Lestrange', 'wojownik');

    dodaj(this.add.rectangle(140, 31, 254, 38, 0x49301f).setStrokeStyle(1, 0xc5a477));
    this.tekstNickuPostaci = this.dodajTekstPostaci(140, 31, this.postacGracza.nickname + ' (' + this.postacGracza.level + ')', 23, '#ffdf94', true, dodaj);
    this.tekstPoziomuPostaci = this.dodajTekstPostaci(140, 59, '', 14, '#fff0bd', true, dodaj);

    this.pasekEXPPostaci = this.dodajPasekPostaci(140, 71, 'Doświadczenie', 0, 100, 0xc5a052, dodaj);
    this.pasekHPPostaci = this.dodajPasekPostaci(140, 110, 'Punkty życia', 0, 100, 0xa63832, dodaj);

    this.dodajLiniePostaci(140, 151, dodaj);
    this.dodajTekstPostaci(83, 166, 'WYPOSAŻENIE', 13, '#ffedbd', true, dodaj);

    // Cztery rzędy, wyśrodkowana piramida slotów 44 × 44.
    [
      [83, 203, 'H', 'Hełm', 'helmet'],
      [59, 258, 'N', 'Naszyjnik', 'necklace'],
      [107, 258, 'P', 'Pierścień', 'ring'],
      [35, 313, 'B', 'Broń lewa', 'weaponLeft'],
      [83, 313, 'Z', 'Zbroja', 'armor'],
      [131, 313, 'B', 'Broń prawa', 'weaponRight'],
      [83, 368, 'B', 'Buty', 'boots']
    ].forEach(([x, y, symbol, nazwa, key]) => {
      this.dodajSlotPostaci(x, y, symbol, nazwa, dodaj, key);
    });

    this.dodajLiniePostaci(140, 400, dodaj);
    this.dodajTekstPostaci(140, 414, 'PLECAK', 13, '#ffedbd', true, dodaj);
    this.ekwipunekStrony = [Array(36).fill(null), Array(36).fill(null)];
    this.aktywnaStronaEkwipunku = 0;
    this.polaEkwipunku = [];
    this.przyciskiZakladekEkwipunku = [];

    [0, 1].forEach(numer => {
      const x = numer === 0 ? 83 : 197;
      const tlo = dodaj(this.add.rectangle(x, 680, 102, 20, 0x493628).setStrokeStyle(1, 0xc5a477));
      const napis = this.dodajTekstPostaci(x, 680, 'Torba ' + (numer + 1), 12, '#fff0bd', true, dodaj);
      tlo.setInteractive({ useHandCursor: true });
      tlo.on('pointerdown', () => this.ustawStroneEkwipunku(numer));
      this.przyciskiZakladekEkwipunku.push({ tlo, napis });
    });

    const rozmiar = 34, odstep = 3;
    const startX = (280 - (6 * rozmiar + 5 * odstep)) / 2;
    const startY = 433;
    for (let strona = 0; strona < 2; strona++) {
      for (let indeks = 0; indeks < 36; indeks++) {
        const x = startX + (indeks % 6) * (rozmiar + odstep) + rozmiar / 2;
        const y = startY + Math.floor(indeks / 6) * (rozmiar + odstep) + rozmiar / 2;
        const slot = dodaj(this.add.rectangle(x, y, rozmiar, rozmiar, 0x493628).setStrokeStyle(1, 0xb9956c));
        slot.setInteractive({ useHandCursor: true });
        slot.on('pointerover', () => slot.setFillStyle(0x665038));
        slot.on('pointerout', () => slot.setFillStyle(0x493628));
        slot.on('pointerdown', () => {
          console.log('Strona:', strona + 1, 'Miejsce:', indeks + 1, 'Przedmiot:', this.ekwipunekStrony[strona][indeks]);
        });
        this.polaEkwipunku.push({ slot, strona, indeks, ikona: null, kluczIkony: null });
      }
    }

    this.dodajLiniePostaci(140, 663, dodaj);
    this.utworzStatystykiPostaci();
    
    this.ustawStroneEkwipunku(0);
    this.odswiezPanelPostaci();
  },

  odswiezPanelPostaci() {
    const character = this.postacGracza;
    const hp = character.resources.hp;
    this.tekstNickuPostaci.setText(character.nickname + ' (' + character.level + ')');
    // Dłuższy nick lub wielocyfrowy poziom nie wychodzi poza ramkę.
    this.tekstNickuPostaci.setScale(1);
    if(this.tekstNickuPostaci.width > 244) this.tekstNickuPostaci.setScale(244 / this.tekstNickuPostaci.width);
    // Profesja samodzielnie, poniżej nicku z poziomem.
    this.tekstPoziomuPostaci.setText(PlayerStats.getProfessionName(character));
    this.aktualizujPasekPostaci(this.pasekEXPPostaci, character.experience, character.experienceRequired);
    this.aktualizujPasekPostaci(this.pasekHPPostaci, hp.current, hp.max);
    const stats = PlayerStats.getStats(character);
    this.odswiezStatystykiPostaci(stats);
    this.odswiezIkonyPrzedmiotow();
  },

  utworzStatystykiPostaci() {
    this.statystykiRozwiniete = false;
    this.wierszeStatystyk = [];
    this.dodatkoweStatystyki = [];
    const dodaj = this.dodajElementPostaci;
    const pole = (element, depth = 15100) => dodaj(element).setDepth(depth);
    const tekst = (x, y, value, size, originX = 0, depth = 15102) => pole(
      this.add.text(x, y, value, {
        fontFamily: 'Georgia, serif', fontSize: size + 'px', color: '#fff0bd'
      }).setOrigin(originX, .5), depth);
    const naglowek = pole(this.add.rectangle(219, 166, 108, 24, 0x493628)
      .setStrokeStyle(1, 0xc5a477).setInteractive({useHandCursor:true}), 15103);
    this.przyciskStatystyk = naglowek;
    this.naglowekStatystyk = tekst(219, 166, 'STATYSTYKI ▾', 11, .5, 15104);
    naglowek.on('pointerdown', (p,x,y,event) => {
      event.stopPropagation();
      this.zmienWidocznoscStatystyk(!this.statystykiRozwiniete);
    });
    const podst = ['Atak fizyczny','Atak magiczny','Szybkość ataku'];
    const extra = ['Pancerz','Panc. magiczny','Unik','Krytyk','Siła','Zręczność','Inteligencja','HP','Mana','Energia','Blok','Punkty stat.'];
    // Trzy spokojnie rozłożone pola w kolumnie obok wyposażenia.
    const startY=184, rowH=64;
    const basicBG=pole(this.add.rectangle(219,startY+1.5*rowH,108,3*rowH,0x62462e)
      .setStrokeStyle(1,0xb9956c),15100);
    podst.forEach((label,i)=>{
      const y=startY+i*rowH;
      tekst(219,y+19,label,12,.5,15102);
      const value=tekst(219,y+41,'',19,.5,15102).setFontStyle('bold');
      if(i<2)pole(this.add.rectangle(219,y+rowH,92,1,0xb9956c,.65),15101);
      this.wierszeStatystyk.push(value);
    });
    // Po rozwinięciu dalsze parametry są ciągiem tej samej kolumny.
    const extraY=startY+podst.length*rowH;
    const extraH=23;
    const tlo=pole(this.add.rectangle(165,extraY,108,extra.length*extraH+4,0x62462e)
      .setOrigin(0).setStrokeStyle(1,0xb9956c).setInteractive(),15200);
    tlo.on('pointerdown',(p,x,y,event)=>event.stopPropagation());
    this.dodatkoweStatystyki.push(tlo);
    extra.forEach((label,i)=>{
      const y=extraY+i*extraH;
      const name=tekst(170,y+12,label,label==='Panc. magiczny'?10:11,0,15201);
      const value=tekst(268,y+12,'',12,1,15202).setFontStyle('bold');
      const line=pole(this.add.rectangle(219,y+extraH,94,1,0xa38560,.45),15201);
      this.wierszeStatystyk.push(value);
      this.dodatkoweStatystyki.push(name,value,line);
    });
    this.zmienWidocznoscStatystyk(false);
  },

  zmienWidocznoscStatystyk(visible) {
    this.statystykiRozwiniete=visible;
    this.naglowekStatystyk.setText('STATYSTYKI '+(visible?'▴':'▾'));
    for(const element of this.dodatkoweStatystyki) {
      element.setVisible(visible);
      if(element.input) element.input.enabled=visible;
    }
  },

  odswiezStatystykiPostaci(s) {
    if(!this.wierszeStatystyk) return;
    const c=this.postacGracza, r=c.resources;
    const range=(base,low,high)=>{
      const min=Math.max(0,Math.floor(low??base*.8));
      const max=Math.max(min,Math.ceil(high??base*1.2));
      return min===max?String(min):min+'–'+max;
    };
    const pct=v=>Number((v??0).toFixed(1))+'%';
    const res=v=>v.current+'/'+v.max;
    const values=[range(s.physicalDamage,s.physicalDamageMin,s.physicalDamageMax),
      range(s.magicDamage,s.magicDamageMin,s.magicDamageMax),
      s.attackSpeed.toFixed(2).replace('.',','),s.armor,s.magicResistance,
      pct(s.dodge),pct(s.criticalChance),s.strength,s.dexterity,s.intelligence,res(r.hp),
      res(r.mana),res(r.energy),s.block==null?'—':pct(s.block),c.statPoints??0];
    values.forEach((v,i)=>this.wierszeStatystyk[i].setText(String(v)));
  },

  ustawStroneEkwipunku(numer) {
    if (numer !== 0 && numer !== 1) return;
    this.aktywnaStronaEkwipunku = numer;
    this.polaEkwipunku.forEach(pole => {
      const visible = pole.strona === numer;
      pole.slot.setVisible(visible);
      pole.ikona?.setVisible(visible);
    });
    this.przyciskiZakladekEkwipunku.forEach((zakladka, indeks) => {
      const aktywna = indeks === numer;
      zakladka.tlo.setFillStyle(aktywna ? 0x987044 : 0x493628);
      zakladka.napis.setColor(aktywna ? '#ffffff' : '#d8bd94');
    });
  },

  dodajPrzedmiotDoEkwipunku(przedmiot) {
    for (let strona = 0; strona < 2; strona++) {
      const wolneMiejsce = this.ekwipunekStrony[strona].findIndex(miejsce => miejsce === null);
      if (wolneMiejsce !== -1) {
        this.ekwipunekStrony[strona][wolneMiejsce] = przedmiot;
        this.odswiezIkonyPrzedmiotow();
        return { strona: strona + 1, miejsce: wolneMiejsce + 1 };
      }
    }
    return false;
  },

  // Jeden asset PNG, dwa rozmiary renderowania. Nie wymaga drugiego pliku.
  odswiezIkonyPrzedmiotow() {
    if (!this.dodajElementPostaci) return;
    for (const pole of this.polaEkwipunku || []) {
      this.ustawIkonePrzedmiotu(pole, this.ekwipunekStrony[pole.strona][pole.indeks], 32,
        pole.strona === this.aktywnaStronaEkwipunku);
    }
    for (const pole of this.polaWyposazenia || []) {
      this.ustawIkonePrzedmiotu(pole, this.postacGracza.equipment[pole.key], 38, true);
      pole.napis.setVisible(!pole.ikona);
    }
  },

  ustawIkonePrzedmiotu(pole, przedmiot, rozmiar, visible) {
    const texture = przedmiot?.texture;
    const frame = przedmiot?.frame;
    const klucz = texture && this.textures.exists(texture) ? texture + ':' + (frame ?? '') : null;
    if (klucz !== pole.kluczIkony) {
      if (pole.ikona) {
        const index = this.elementyPaneluPostaci.indexOf(pole.ikona);
        if (index >= 0) this.elementyPaneluPostaci.splice(index, 1);
        pole.ikona.destroy();
      }
      pole.ikona = null;
      pole.kluczIkony = klucz;
      if (klucz) {
        const img = this.add.image(pole.slot.x, pole.slot.y, texture, frame);
        img.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        const skala = rozmiar / Math.max(img.width, img.height);
        pole.ikona = this.dodajElementPostaci(img.setScale(skala));
      }
    }
    pole.ikona?.setVisible(visible);
  },

  dodajTekstPostaci(x, y, tekst, rozmiar, kolor, pogrubienie, dodaj) {
    return dodaj(this.add.text(x, y, tekst, {
      fontFamily: 'Georgia, serif', fontSize: rozmiar + 'px',
      color: kolor, fontStyle: pogrubienie ? 'bold' : 'normal'
    }).setOrigin(0.5));
  },

  dodajLiniePostaci(x, y, dodaj) {
    dodaj(this.add.rectangle(x, y, 252, 1, 0xb9956c));
  },

  dodajPasekPostaci(x, y, nazwa, aktualne, maksymalne, kolor, dodaj) {
    const szerokosc = 252;
    const etykieta = dodaj(this.add.text(x - 126, y, nazwa, { fontFamily: 'Georgia, serif', fontSize: '11px', color: '#fff0bd' }));
    const wartosc = dodaj(this.add.text(x + 126, y, '', { fontFamily: 'Georgia, serif', fontSize: '11px', color: '#fff0bd' }).setOrigin(1, 0));
    dodaj(this.add.rectangle(x, y + 23, szerokosc, 22, 0x39291e).setStrokeStyle(1, 0xb9956c));
    const pasek = dodaj(this.add.rectangle(x - 125, y + 23, 250, 20, kolor).setOrigin(0, 0.5));
    const procent = this.dodajTekstPostaci(x, y + 23, '', 13, '#ffffff', true, dodaj).setStroke('#211a12', 2);
    const bar = { etykieta, wartosc, pasek, procent };
    this.aktualizujPasekPostaci(bar, aktualne, maksymalne);
    return bar;
  },

  aktualizujPasekPostaci(bar, aktualne, maksymalne) {
    const ratio = maksymalne > 0 ? Math.max(0, Math.min(1, aktualne / maksymalne)) : 0;
    bar.wartosc.setText(aktualne + '/' + maksymalne);
    bar.pasek.setScale(ratio, 1);
    bar.procent.setText(Math.round(ratio * 100) + '%');
  },

  dodajSlotPostaci(x, y, symbol, nazwa, dodaj, key) {
    const slot = dodaj(this.add.rectangle(x, y, 44, 44, 0x493628).setStrokeStyle(1, 0xc5a477));
    const napis = this.dodajTekstPostaci(x, y, symbol, 13, '#ad9479', true, dodaj);
    slot.setInteractive({ useHandCursor: true });
    slot.on('pointerover', () => slot.setFillStyle(0x665038));
    slot.on('pointerout', () => slot.setFillStyle(0x493628));
    slot.on('pointerdown', () => console.log('Slot wyposażenia:', nazwa));
    this.polaWyposazenia.push({ slot, napis, key, ikona: null, kluczIkony: null });
  }
};

export default CharacterPanel;
