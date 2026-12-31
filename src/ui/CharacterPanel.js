import Phaser from 'phaser';
import { Theme, LAYOUT } from './Theme.js';
import PlayerStats, { PROFESSIONS } from '../player/PlayerStats.js';
import { mapInfo } from '../world/MapCatalog.js';
import InventorySystem from '../items/InventorySystem.js';
import { itemDefinition, RARITIES } from '../items/ItemCatalog.js';

const CharacterPanel = {
  utworzPanelPostaci() {
    this.elementyPaneluPostaci = [];
    this.polaWyposazenia = [];
    this.kameraPostaci = this.cameras.add(0, 0, LAYOUT.panel, this.scale?.gameSize?.height??LAYOUT.height);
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
      return Theme.track(element);
    };
    this.dodajElementPostaci = dodaj;

    const h=this.scale?.gameSize?.height??LAYOUT.height;
    this.tloPaneluPostaci=dodaj(this.add.rectangle(180, h/2, 356, h-4, 0x765638).setStrokeStyle(1, 0xb9956c));
    // Tymczasowy wybór profesji przez adres URL, bez zmieniania istniejącego UI.
    const requested = new URLSearchParams(window.location.search).get('profesja');
    const profession = Object.hasOwn(PROFESSIONS, requested) ? requested : 'wojownik';
    this.postacGracza = PlayerStats.createCharacter('Evan Lestrange', profession);
    // Tylko lokalny dev Vite: łatwy test drzewka bez ręcznego expienia.
    const lvl = Number(new URLSearchParams(window.location.search).get('testLvl'));
    this.skillTestLevel = import.meta.env.DEV && Number.isInteger(lvl) && lvl>=15 && lvl<=200 ? lvl : null;
    if(this.skillTestLevel){
      PlayerStats.addExperience(this.postacGracza,50*(lvl-1)*lvl);
      PlayerStats.restoreResources(this.postacGracza);
    }

    // Kolejność jak w V3.1: nick i profesja, EXP, następnie HP, przed EQ.
    dodaj(this.add.rectangle(180, 18, 336, 26, 0x49301f).setStrokeStyle(1, 0xc5a477));
    this.tekstNickuPostaci = this.dodajTekstPostaci(180, 18, this.postacGracza.nickname + ' (' + this.postacGracza.level + ')', 22, '#ffdf94', true, dodaj);
    // Jedna linia pod nickiem: 40% profesja / 60% lokacja i pozycja.
    const rowLeft=12,rowWidth=336,professionWidth=rowWidth*2/5,locationWidth=rowWidth*3/5;
    const classX=rowLeft+professionWidth/2,locationX=rowLeft+professionWidth+locationWidth/2,rowY=43;
    dodaj(this.add.rectangle(classX,rowY,professionWidth,18,0x493628).setStrokeStyle(1,0xb9956c));
    dodaj(this.add.rectangle(locationX,rowY,locationWidth,18,0x493628).setStrokeStyle(1,0xb9956c));
    this.tekstPoziomuPostaci = this.dodajTekstPostaci(classX,rowY,'',13,'#fff0bd',true,dodaj);
    this.tekstNazwyMapy=this.dodajTekstPostaci(locationX,rowY,'',11,'#fff0bd',false,dodaj);
    this.szerokoscPolaLokacji=locationWidth-10;
    this.aktualizujNazweMapy(mapInfo(this.currentMapKey||'mapa001',this.currentMap).name);

    // Paski o 6 px niżej; dolny koniec HP na 112, EQ zaczyna się na 127.
    this.pasekEXPPostaci = this.dodajPasekPostaci(180,58,'Doświadczenie',0,100,0xc5a052,dodaj);
    this.pasekHPPostaci = this.dodajPasekPostaci(180,86,'Punkty życia',0,100,0xa63832,dodaj);

    // Zachowujemy dotychczasowe pozycje EQ/torby/czatu, bez starego paska lokacji.
    const przesuniecie=LAYOUT.mapNameRow;

    // Dwa środkowe sloty są symetryczne (odstęp 4 px). Wszystkie 38x38.
    [
      [73, 130, 'H', 'Hełm', 'helmet'],
      [52, 172, 'N', 'Naszyjnik', 'necklace'],
      [94, 172, 'P', 'Pierścień', 'ring'],
      [31, 214, 'B', 'Broń główna', 'weaponRight'],
      [73, 214, 'Z', 'Zbroja', 'armor'],
      [115, 214, 'P', 'Wyposażenie pomocnicze', 'weaponLeft'],
      [73, 256, 'B', 'Buty', 'boots'],
      [115, 256, '✦', 'Błogosławieństwo', 'blessing']
    ].forEach(([x, y, symbol, nazwa, key]) => this.dodajSlotPostaci(x, y+przesuniecie, symbol, nazwa, dodaj, key));

    this.inventorySystem = new InventorySystem(this.postacGracza,{starter:true});
    this.ekwipunekStrony = this.inventorySystem.pages;
    this.aktywnaStronaEkwipunku = 0;
    this.polaEkwipunku = [];
    this.przyciskiZakladekEkwipunku = [];

    // Złoto i obie zakładki nad pełną torbą 6×6.
    dodaj(this.add.rectangle(246, 122+przesuniecie, 192, 22, 0x493628).setStrokeStyle(1,0xb9956c));
    dodaj(this.add.circle(162,122+przesuniecie,6,0xc9a047).setStrokeStyle(1,0x80613a));
    this.tekstZlota = dodaj(this.add.text(173,122+przesuniecie,'0',{fontFamily:'Georgia, serif',fontSize:'13px',fontStyle:'bold',color:'#d9b45d'}).setOrigin(0,.5));
    [0, 1].forEach(numer => {
      const x = 299+numer*28;
      const tlo = dodaj(this.add.rectangle(x, 122+przesuniecie, 24, 18, 0x493628).setStrokeStyle(1, 0xc5a477));
      const napis = this.dodajTekstPostaci(x, 122+przesuniecie, String(numer+1), 12, '#fff0bd', true, dodaj);
      tlo.setInteractive({ useHandCursor: true });
      tlo.on('pointerdown', (p,x,y,event) => {event.stopPropagation();this.ustawStroneEkwipunku(numer);});
      this.przyciskiZakladekEkwipunku.push({ tlo, napis });
    });
    const rozmiar=32, startX=150, startY=136+przesuniecie;
    for (let strona=0;strona<2;strona++){
      for(let indeks=0;indeks<36;indeks++){
        const x=startX+(indeks%6)*rozmiar+16, y=startY+Math.floor(indeks/6)*rozmiar+16;
        const slot=dodaj(this.add.rectangle(x,y,rozmiar,rozmiar,0x383c3e).setStrokeStyle(1,0x667074));
        slot.setInteractive({useHandCursor:true});
        slot.on('pointerdown',(p,x,y,event)=>event.stopPropagation());
        this.polaEkwipunku.push({slot,strona,indeks,ikona:null,kluczIkony:null});
      }
    }
    this.utworzStatystykiPostaci();
    this.utworzMenuLewegoPanelu();
    this.ustawStroneEkwipunku(0);
    this.odswiezPanelPostaci();
  },

  aktualizujNazweMapy(name) {
    this.nazwaBiezacejMapy=typeof name==='string'&&name.trim()?name.trim():'Mapa';
    this.odswiezPozycjeNaPanelu(true);
  },

  odswiezPozycjeNaPanelu(force=false) {
    const label=this.tekstNazwyMapy;
    if(!label)return;
    const name=this.nazwaBiezacejMapy??'Mapa';
    const p=this.player?.body?.center??this.player;
    const map=this.currentMap;
    let suffix='';
    if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&map){
      const tx=map.tileWidth||32,ty=map.tileHeight||32;
      const x=Math.max(0,Math.min((map.width||Infinity)-1,Math.floor(p.x/tx)));
      const y=Math.max(0,Math.min((map.height||Infinity)-1,Math.floor(p.y/ty)));
      suffix=' '+x+', '+y;
    }
    const full=name+suffix;
    // Phaser przebudowuje teksturę napisu tylko gdy gracz zmieni kafelek.
    if(!force&&this.ostatniaLokacjaNaPanelu===full)return;
    this.ostatniaLokacjaNaPanelu=full;this.tekstPelnejLokacji=full;
    label.setScale(1);label.setText(full);
    // Długą nazwę skracamy, ale zawsze zachowujemy współrzędne w całości.
    let short=name;
    while(label.width>this.szerokoscPolaLokacji&&short.length>1){
      short=short.slice(0,-1);
      label.setText(short.trimEnd()+'…'+suffix);
    }
    if(label.width>this.szerokoscPolaLokacji)label.setScale(this.szerokoscPolaLokacji/label.width);
  },

  odswiezPanelPostaci() {
    const character = this.postacGracza;
    const hp = character.resources.hp;
    this.tekstNickuPostaci.setText(character.nickname + ' (' + character.level + ')');
    // Dłuższy nick lub wielocyfrowy poziom nie wychodzi poza ramkę.
    this.tekstNickuPostaci.setScale(1);
    if(this.tekstNickuPostaci.width > 326) this.tekstNickuPostaci.setScale(326 / this.tekstNickuPostaci.width);
    // Profesja wycentrowana w lewej, węższej części wiersza.
    this.tekstPoziomuPostaci.setText(PlayerStats.getProfessionName(character));
    this.odswiezPozycjeNaPanelu();
    this.aktualizujPasekPostaci(this.pasekEXPPostaci, character.experience, character.experienceRequired);
    this.aktualizujPasekPostaci(this.pasekHPPostaci, hp.current, hp.max);
    this.tekstZlota.setText(Number(character.gold ?? 0).toLocaleString('pl-PL')).setScale(1);
    if(this.tekstZlota.width>106)this.tekstZlota.setScale(106/this.tekstZlota.width);
    const stats = PlayerStats.getStats(character);
    this.odswiezStatystykiPostaci(stats);
    this.odswiezIkonyPrzedmiotow();
    this.itemPanel?.refresh();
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
    const naglowek = pole(this.add.rectangle(73,284+LAYOUT.mapNameRow,126,16,0x493628).setStrokeStyle(1,0xc5a477).setInteractive({useHandCursor:true}),15103);
    this.przyciskStatystyk = naglowek;
    this.naglowekStatystyk = tekst(73,284+LAYOUT.mapNameRow,'STATYSTYKI ▾',10,.5,15104);
    naglowek.on('pointerdown',(p,x,y,event)=>{
      event.stopPropagation();
      this.zmienWidocznoscStatystyk(!this.statystykiRozwiniete);
    });
    const podst=['Atak fiz.','Atak mag.','Szybkość ataku'];
    const extra=['Pancerz','Panc. magiczny','Unik','Krytyk','Siła','Zręczność','Inteligencja','HP','Mana','Energia','Blok','Punkty stat.'];
    const startY=292+LAYOUT.mapNameRow,rowH=14;
    pole(this.add.rectangle(73,startY+21,126,42,0x62462e).setStrokeStyle(1,0xb9956c));
    podst.forEach((label,i)=>{
      tekst(14,startY+i*rowH+7,label,10);
      const value=tekst(132,startY+i*rowH+7,'',11,1).setFontStyle('bold');
      if(i<2)value.setColor('#e7a1a1');
      this.wierszeStatystyk.push(value);
    });
    const extraY=LAYOUT.statsEnd,extraH=LAYOUT.extraRow;
    const tlo=pole(this.add.rectangle(10,extraY,126,extra.length*extraH,0x62462e).setOrigin(0).setStrokeStyle(1,0xb9956c).setInteractive(),15200);
    tlo.on('pointerdown',(p,x,y,event)=>event.stopPropagation());
    this.dodatkoweStatystyki.push(tlo);
    extra.forEach((label,i)=>{
      const y=extraY+i*extraH;
      const name=tekst(14,y+9,label,10,0,15201);
      const value=tekst(132,y+9,'',11,1,15202).setFontStyle('bold');
      if(label==='Unik')value.setColor('#91c9ef');
      const line=pole(this.add.rectangle(73,y+extraH,118,1,0xa38560,.45),15201);
      this.wierszeStatystyk.push(value);
      this.dodatkoweStatystyki.push(name,value,line);
    });
    this.zmienWidocznoscStatystyk(false);
  },

  zmienWidocznoscStatystyk(visible) {
    this.statystykiRozwiniete=visible;
    this.chatPanel?.sync();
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
      pole.slot.input.enabled=visible;
      pole.ikona?.setVisible(visible);
      pole.licznik?.setVisible(visible && (this.ekwipunekStrony[pole.strona][pole.indeks]?.quantity??0)>1);
    });
    this.przyciskiZakladekEkwipunku.forEach((zakladka, indeks) => {
      const aktywna = indeks === numer;
      zakladka.tlo.setFillStyle(aktywna ? 0x987044 : 0x493628);
      zakladka.napis.setColor(aktywna ? '#fff0bd' : '#d8bd94');
    });
    this.odswiezIkonyPrzedmiotow();
    this.itemPanel?.refresh();
  },

  dodajPrzedmiotDoEkwipunku(przedmiot) {
    const result=this.inventorySystem.add(typeof przedmiot==='string'?przedmiot:przedmiot?.id,przedmiot?.quantity??1);
    if(!result.ok)return false;
    this.odswiezIkonyPrzedmiotow();
    this.itemPanel?.refresh();
    return {strona:result.page+1,miejsce:result.index+1};
  },

  // Jeden asset PNG, dwa rozmiary renderowania. Nie wymaga drugiego pliku.
  odswiezIkonyPrzedmiotow() {
    if (!this.dodajElementPostaci) return;
    for (const pole of this.polaEkwipunku || []) {
      this.ustawIkonePrzedmiotu(pole, this.ekwipunekStrony[pole.strona][pole.indeks], 32,
        pole.strona === this.aktywnaStronaEkwipunku);
    }
    for (const pole of this.polaWyposazenia || []) {
      this.ustawIkonePrzedmiotu(pole, this.postacGracza.equipment[pole.key], 36, true);
      if(pole.key==='weaponLeft'){
        const main=itemDefinition(this.postacGracza.equipment.weaponRight);
        pole.napis.setText(main?.weaponCategory==='twoHanded'?'—':main?.weaponCategory==='ranged'?'A':'P');
      }
      pole.napis.setVisible(!pole.ikona);
    }
  },

  ustawIkonePrzedmiotu(pole, przedmiot, rozmiar, visible) {
    const def=itemDefinition(przedmiot);
    const rarity=def?RARITIES[def.rarity]:null;
    const kolor=hex=>parseInt(hex.slice(1),16);
    pole.slot.setFillStyle(rarity?kolor(rarity.bg):0x383c3e);
    pole.slot.setStrokeStyle(1,rarity?kolor(rarity.border):0x667074);
    const texture = def?.texture;
    const frame = def?.frame;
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
    // Liczba sztuk tylko dla stosów, nad ikoną, nie pod nią.
    const count=przedmiot?.quantity??0;
    if(count>1&&!pole.licznik){
      pole.licznik=this.dodajElementPostaci(this.add.text(pole.slot.x+15,pole.slot.y+15,String(count),{
        fontFamily:'Arial,sans-serif',fontSize:'10px',fontStyle:'bold',color:'#ffffff',
        stroke:'#181818',strokeThickness:2
      }).setOrigin(1,1)).setDepth(15004);
    }
    if(pole.licznik){pole.licznik.setText(String(count));pole.licznik.setVisible(visible&&count>1);}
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
    const szerokosc = 336;
    const etykieta = dodaj(this.add.text(x - 168, y, nazwa, { fontFamily: 'Georgia, serif', fontSize: '11px', color: '#fff0bd' }));
    const wartosc = dodaj(this.add.text(x + 168, y, '', { fontFamily: 'Georgia, serif', fontSize: '11px', color: '#fff0bd' }).setOrigin(1, 0));
    dodaj(this.add.rectangle(x, y + 19, szerokosc, 14, 0x39291e).setStrokeStyle(1, 0xb9956c));
    const pasek = dodaj(this.add.rectangle(x - 167, y + 19, 334, 12, kolor).setOrigin(0, 0.5));
    const procent = this.dodajTekstPostaci(x, y + 19, '', 11, '#ffffff', true, dodaj).setStroke('#302b26', 1);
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

  utworzMenuLewegoPanelu() {
    const dodaj=this.dodajElementPostaci;
    const items=[
      ['Zadania',()=>this.pokazDziennikZadan()],
      ['Znajomi',null],
      ['Umiejęt.',()=>this.skillPanel?.toggle()],
      ['Klan',null],
      ['Opcje',()=>this.pokazUstawieniaGrafiki()]
    ];
    items.forEach(([label,action],i)=>{
      const x=44+i*68,y=358+LAYOUT.mapNameRow;
      const bg=dodaj(this.add.rectangle(x,y,64,32,action?0x8c6948:0x493628).setStrokeStyle(1,0xb9956c));
      this.dodajTekstPostaci(x,y,label,11,'#fff0bd',true,dodaj).setAlpha(action?1:.64);
      if(action){
        bg.setInteractive({useHandCursor:true});
        bg.on('pointerover',()=>bg.setFillStyle(0x9b7752));
        bg.on('pointerout',()=>bg.setFillStyle(0x8c6948));
        bg.on('pointerdown',(p,x,y,event)=>{event.stopPropagation();action();});
      }
    });
  },

  dodajSlotPostaci(x, y, symbol, nazwa, dodaj, key) {
    const slot = dodaj(this.add.rectangle(x, y, 38, 38, 0x383c3e).setStrokeStyle(1, 0x667074));
    const napis = this.dodajTekstPostaci(x, y, symbol, 13, '#ad9479', true, dodaj);
    slot.setInteractive({ useHandCursor: true });
    slot.on('pointerdown',(p,x,y,event)=>event.stopPropagation());
    this.polaWyposazenia.push({ slot, napis, key, nazwa, ikona: null, kluczIkony: null });
  }
};

export default CharacterPanel;
