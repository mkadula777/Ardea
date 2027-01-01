import {roundedBox,resizeRoundedBox} from './WindowSkin.js';
import Phaser from 'phaser';
import { Theme, THEMES, LAYOUT } from './Theme.js';
import { measureViewport } from './Viewport.js';
import CombatPanel from './CombatPanel.js';

const STORAGE_KEY = 'ardea.grafika.v1';
const DEFAULTS = { mapa: 100, interfejs: 100 };
const {width:WIDTH,height:HEIGHT,panel:LEFT_PANEL}=LAYOUT;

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
    this.kameraInterfejsu = this.cameras.add(0, 0, this.szerokoscInterfejsu(), this.wysokoscInterfejsu());
    this.kameraInterfejsu.setScroll(0, 0);
    this.kameraInterfejsu.ignore(this.children.list);

    // Po zmianie mapy, znaczniki celu i inne nowe obiekty świata
    // domyślnie są widoczne wyłącznie w kamerze świata.
    const tylkoSwiat = element => {
      for(const kamera of this.cameras.cameras)if(kamera!==this.cameras.main)kamera.ignore(element);
    };
    this.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, tylkoSwiat);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, tylkoSwiat);
    });

    this.zastosujUstawieniaGrafiki();
  },

  // Nie zmieniamy bufora renderera w odpowiedzi na jego własne zdarzenie
  // resize. Czekamy na stabilny rozmiar i aktualizujemy kamery tylko raz.
  dopasujRozmiarOkna(time) {
    if(!this.ustawieniaGrafiki)return;
    if(time < (this.nastepneSprawdzenieRozmiaru??0))return;
    this.nastepneSprawdzenieRozmiaru=time+75;
    this.chatPanel?.ustawWidocznosc();
    const next=measureViewport(this.scale);
    if(!next){this.oczekujacyRozmiar=null;return;}
    const current=this.scale.gameSize;
    if(current.width===next.width && current.height===next.height){
      this.oczekujacyRozmiar=null;
      return;
    }
    const key=next.width+'x'+next.height;
    if(this.oczekujacyRozmiar?.key!==key){
      this.oczekujacyRozmiar={key,since:time};
      return;
    }
    if(time-this.oczekujacyRozmiar.since<120)return;
    this.oczekujacyRozmiar=null;
    // Zachowujemy trwającą walkę oraz historię; przebudowujemy tylko jej widok.
    const oldCombat=this.combatPanel;
    const wasAtBottom=oldCombat ? oldCombat.scroll>=oldCombat.maxScroll()-5 : false;
    const oldScroll=oldCombat?.scroll??0;
    if(oldCombat){oldCombat.destroy();this.combatPanel=null;}
    this.scale.getParentBounds?.();
    this.scale.setGameSize(next.width,next.height);
    this.zastosujUstawieniaGrafiki();
    if(oldCombat){
      this.combatPanel=new CombatPanel(this,oldCombat.selectedSkill);
      if(this.odpoczynekDo!=null){
        this.combatPanel.renderRecovery(Math.max(0,Math.ceil((this.odpoczynekDo-this.time.now)/1000)));
      }else if(this.combat){
        this.combatPanel.renderFight(this.combat,this.combatReward);
        if(!wasAtBottom)this.combatPanel.setScroll(oldScroll);
      }
    }
    console.info('[Ardea] Rozmiar gry: '+next.width+' × '+next.height);
  },

  szerokoscInterfejsu() { return this.scale?.gameSize?.width??WIDTH; },
  wysokoscInterfejsu() { return this.scale?.gameSize?.height??HEIGHT; },
  przesuniecieSrodka() { return (this.wysokoscInterfejsu()-HEIGHT)/2; },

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
    return Theme.track(this.przeniesDoKamery(element, this.kameraInterfejsu));
  },

  // Okna dialogów, zadań i opcji nie są przywiązane do 1280 px.
  // W normalnym oknie mieszczą się na mapie, w bardzo wąskim na całym
  // ekranie. Torba i panel pozostają w stałej skali.
  geometriaOkna(rodzaj) {
    const w=this.szerokoscInterfejsu(),h=this.wysokoscInterfejsu();
    const zoom=this.ustawieniaGrafiki.interfejs/100;
    const map=this.cameras.main;
    const design=rodzaj==='dialog'?800:rodzaj==='dziennik'?560:526;
    const overlap=map.width<design*zoom+24;
    const center=overlap?w/2:map.x+map.width/2;
    const factor=Math.min(1,(w-24)/(design*zoom));
    return {x:w/2+(center-w/2)/zoom,
      y:rodzaj==='dialog'?h/2+(h-8-h/2)/zoom:h/2,
      factor,overlap};
  },

  ustawElementOkna(element) {
    const p=element.ardeaOkno;
    if(!p)return;
    const g=this.geometriaOkna(p.rodzaj);
    const dialog=p.rodzaj==='dialog';
    element.x=g.x+(p.x-(dialog?400:640))*g.factor;
    element.y=g.y+(p.y-(dialog?600:300))*g.factor;
    element.setScale(p.sx*g.factor,p.sy*g.factor);
  },

  przeniesDoOkna(element,rodzaj,tematyczny=true) {
    element.ardeaOkno={rodzaj,x:element.x,y:element.y,sx:element.scaleX??1,sy:element.scaleY??1};
    element.setScrollFactor(0);
    this.przeniesDoKamery(element,this.kameraInterfejsu);
    this.ustawElementOkna(element);
    return tematyczny?Theme.track(element):element;
  },

  zastosujUstawieniaGrafiki() {
    const skala = this.ustawieniaGrafiki.interfejs / 100;
    const lewy = Math.round(LEFT_PANEL * skala);
    const height=this.wysokoscInterfejsu();
    const width=this.szerokoscInterfejsu();
    const changed=this.layoutHeight!==height||this.layoutWidth!==width||this.layoutZoom!==skala;
    this.layoutHeight=height;this.layoutWidth=width;this.layoutZoom=skala;
    const wysokosc = Math.round(height * skala);
    const gora = Math.round((height - wysokosc) / 2);
    if(this.tloPaneluPostaci){
      resizeRoundedBox(this.tloPaneluPostaci,360,height);
      this.tloPaneluPostaci.y=height/2;
    }
    if(changed && this.menuNPC)this.zamknijMenuNPC();

    // Panele mają własne współrzędne projektowe 360 x 600.
    this.kameraPostaci
      .setOrigin(0, 0)
      .setViewport(0, gora, lewy, wysokosc)
      .setScroll(0, 0)
      .setZoom(skala);
    const swiat = this.cameras.main;
    swiat.setViewport(lewy, 0, width - lewy, height);
    swiat.setZoom(this.ustawieniaGrafiki.mapa / 100);
    swiat.setRoundPixels(true);
    // Granice świata fizyki nie zmieniają się przy zmianie okna.
    if(this.currentMap)swiat.setBounds(0,0,this.currentMap.widthInPixels,this.currentMap.heightInPixels);
    if (this.player) swiat.centerOn(this.player.x, this.player.y);

    this.kameraInterfejsu.setViewport(0,0,width,height).setZoom(skala);
    for(const element of [...(this.elementyUstawien||[]),...(this.dziennikElementy||[]),...(this.dialogNPC||[])])this.ustawElementOkna(element);
    // Zoom kamery UI odbywa się wokół środka ekranu.
    this.chatPanel?.sync();
    this.mapPanel?.sync();
    this.itemPanel?.sync();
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

  pokazUstawieniaGrafiki() {
    if (this.worldMapOpen || this.combatPanel || this.ustawieniaOtwarte || this.dialogOpen || this.menuNPC || this.journalOpen) return;
    this.ustawieniaOtwarte = true;
    this.zatrzymajRuch();
    this.sterowanieReczne = false;
    this.elementyUstawien = [];

    const dodaj = (element, depth = 16000) => {
      this.elementyUstawien.push(element);
      return this.przeniesDoOkna(element.setDepth(depth), 'ustawienia');
    };
    const tekst = (x, y, value, size = 16, depth = 16003) => dodaj(
      this.add.text(x, y, value, {
        fontFamily: 'Georgia, serif', fontSize: size + 'px',
        color: '#fff0bd', align: 'center'
      }).setOrigin(0.5), depth
    );
    const przycisk = (x, y, w, label, action) => {
      const tlo = dodaj(roundedBox(this,x,y,w,36,0x8c6948,1,5)
        .setStrokeStyle(1, 0xe6c58e)
        .setInteractive({ useHandCursor: true }), 16004);
      const labelText=tekst(x, y, label, 15, 16005);
      tlo.on('pointerover', () => tlo.setFillStyle(0xb18a5d));
      tlo.on('pointerout', () => tlo.setFillStyle(0x8c6948));
      tlo.on('pointerdown', (pointer, lx, ly, event) => {
        event.stopPropagation();
        action();
      });
      return labelText;
    };

    // Duża przesłona blokuje wszystkie kliknięcia również przy UI 75%.
    const przeslona = dodaj(this.add.rectangle(640, 300, 2400, 1200, 0x000000, 0.65)
      .setInteractive(), 16000);
    przeslona.on('pointerdown', (pointer, x, y, event) => event.stopPropagation());

    dodaj(roundedBox(this,640,300,526,496,0x79583c,1,8).setStrokeStyle(2,0xc5a477),16001);
    tekst(640, 74, 'USTAWIENIA', 22);
    dodaj(this.add.rectangle(640, 96, 460, 2, 0xc5a477), 16002);

    tekst(640, 121, 'Przybliżenie mapy (75–150%)', 16);
    this.wartoscMapy = tekst(640, 155, this.ustawieniaGrafiki.mapa + '%', 21);
    przycisk(535, 155, 58, '−', () => this.zmienUstawieniaGrafiki(
      this.ustawieniaGrafiki.mapa - 5, this.ustawieniaGrafiki.interfejs));
    przycisk(745, 155, 58, '+', () => this.zmienUstawieniaGrafiki(
      this.ustawieniaGrafiki.mapa + 5, this.ustawieniaGrafiki.interfejs));

    tekst(640, 198, 'Skala interfejsu (75–100%)', 16);
    this.wartoscInterfejsu = tekst(640, 232, this.ustawieniaGrafiki.interfejs + '%', 21);
    przycisk(535, 232, 58, '−', () => this.zmienUstawieniaGrafiki(
      this.ustawieniaGrafiki.mapa, this.ustawieniaGrafiki.interfejs - 5));
    przycisk(745, 232, 58, '+', () => this.zmienUstawieniaGrafiki(
      this.ustawieniaGrafiki.mapa, this.ustawieniaGrafiki.interfejs + 5));

    tekst(640, 278, 'Motyw interfejsu', 16);
    const themeButtons=[];
    Object.entries(THEMES).forEach(([id,palette],i)=>{
      const x=480+(i%3)*160,y=313+Math.floor(i/3)*40;
      const bg=dodaj(roundedBox(this,x,y,150,32,Theme.id===id?0x987044:0x493628,1,4).setStrokeStyle(1,0xb9956c).setInteractive({useHandCursor:true}),16004);
      // Próbka rzeczywistej barwy tej palety, niezależna od bieżącego motywu.
      const sample=roundedBox(this,x-59,y,16,16,parseInt(palette.button.slice(1),16),1,3).setStrokeStyle(1,parseInt(palette.border.slice(1),16)).setDepth(16005).setScrollFactor(0);
      this.elementyUstawien.push(sample);
      this.przeniesDoOkna(sample,'ustawienia',false);
      tekst(x+8,y,palette.name,13,16005);
      themeButtons.push({id,bg});
      bg.on('pointerdown',(p,lx,ly,event)=>{
        event.stopPropagation();
        Theme.set(id);
        if(this.ramkaWilka)this.rysujRamkeWilka();
        if(this.starzec)this.aktualizujEtykieteNPC(this.starzec);
        themeButtons.forEach(b=>b.bg.setFillStyle(b.id===Theme.id?0x987044:0x493628));
        this.chatPanel?.render(false);
        this.statusUstawien?.setText('Wybrany motyw: '+palette.name);
      });
    });
    const lootLabel=()=> 'Autozamykaj zwykłe i unikaty: '+(this.lootPanel?.autoClose?'WŁ.':'WYŁ.');
    const lootToggle=przycisk(640,397,340,lootLabel(),()=>{
      this.lootPanel?.setAutoClose(!this.lootPanel.autoClose);lootToggle.setText(lootLabel());
    });
    const online=this.multiplayerMode&&this.onlineScene;
    if(online){
      const modes={all:'Od wszystkich',friends:'Tylko kamraci',none:'Zablokowane'};
      this.partyPrivacyLabel=przycisk(640,435,340,'Zaproszenia: '+(modes[this.onlineScene.partyPanel.data.privacy]??modes.all),()=>this.onlineScene.partyPanel.cyclePrivacy());
    }
    this.statusUstawien=tekst(640,online?460:426,online?'Grafika: przeglądarka · zaproszenia: postać.':'Zmiany zapisywane w tej przeglądarce.',12);
    przycisk(555,online?483:462,150,'Domyślne',()=>this.zmienUstawieniaGrafiki(100,100));
    przycisk(725,online?483:462,150,'Zamknij',()=>this.zamknijUstawieniaGrafiki());
    przycisk(640, online?522:508, 320, 'Pełny ekran / okno', () => {
      this.scale.toggleFullscreen();
    });
  },

  zamknijUstawieniaGrafiki() {
    for (const element of this.elementyUstawien) element.destroy();
    this.elementyUstawien = [];
    this.wartoscMapy = null;
    this.wartoscInterfejsu = null;
    this.statusUstawien = null;this.partyPrivacyLabel=null;
    this.ustawieniaOtwarte = false;
    this.chatPanel?.ustawWidocznosc();
  },

  // Współrzędne świata -> ekran -> współrzędne niezależnego UI.
  pozycjaNPCNaInterfejsie(npc) {
    const c = this.cameras.main;
    const ekranX = c.x + c.width / 2 + (npc.x - c.scrollX - c.width / 2) * c.zoom;
    const ekranY = c.y + c.height / 2 + (npc.y - c.scrollY - c.height / 2) * c.zoom;
    const s = this.ustawieniaGrafiki.interfejs / 100;
    const width=this.szerokoscInterfejsu();
    const odwrocX = x => width / 2 + (x - width / 2) / s;
    const height=this.wysokoscInterfejsu();
    const odwrocY = y => height / 2 + (y - height / 2) / s;
    return {
      x: Phaser.Math.Clamp(odwrocX(ekranX), odwrocX(c.x + 5), odwrocX(c.x + c.width - 5) - 140),
      y: Phaser.Math.Clamp(odwrocY(ekranY), odwrocY(5), odwrocY(height - 5) - 42)
    };
  }
};

export default GraphicsSettings;
