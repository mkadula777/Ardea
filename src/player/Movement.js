
import Phaser from 'phaser';

const Movement = {

  // ==================================================
  // ZNACZNIK CELU
  // ==================================================

  pokazZnacznikCelu(x, y) {
    this.usunZnacznikCelu(false);

    const zewnetrzny = this.add.circle(
      x,
      y,
      11,
      0xc6a45c,
      0.25
    );

    zewnetrzny.setStrokeStyle(2, 0xffdc83, 0.95);
    zewnetrzny.setDepth(y + 20);

    const wewnetrzny = this.add.circle(
      x,
      y,
      3,
      0xffdc83,
      1
    );

    wewnetrzny.setDepth(y + 21);

    this.celMarker = [zewnetrzny, wewnetrzny];

    this.tweens.add({
      targets: zewnetrzny,
      scale: 1.25,
      alpha: 0.65,
      duration: 500,
      yoyo: true,
      repeat: -1
    });
  },

  usunZnacznikCelu(stopniowo = true) {
    if (!this.celMarker) return;

    const elementy = this.celMarker;
    this.celMarker = null;

    elementy.forEach(element => {
      this.tweens.killTweensOf(element);

      if (!stopniowo) {
        element.destroy();
        return;
      }

      this.tweens.add({
        targets: element,
        alpha: 0,
        duration: 450,
        onComplete: () => element.destroy()
      });
    });
  },

  // ==================================================
  // ZATRZYMYWANIE RUCHU
  // ==================================================

  zatrzymajRuch() {
    this.path = [];
    this.pathIndex = 0;
    this.przygotowanaTrasa = null;
    this.poczatekTrasy = null;

    this.lastPathDistance = null;
    this.trackedPathIndex = -1;
    this.noProgressTime = 0;

    this.oczekujeNaNPC = false;
    this.celInterakcjiNPC = null;

    if (this.player && this.player.body) {
      this.player.setVelocity(0, 0);
      this.player.anims.stop();
    }

    this.usunZnacznikCelu(true);
  },

  // ==================================================
  // AUTOMATYCZNE CHODZENIE
  // ==================================================

  // Budujemy bezpieczne odcinki osiowe; łączymy sąsiednie punkty
  // położone na jednej prostej. Nie ścinamy zakrętów w A*.
  przygotujTraseMyszka() {
    if (this.przygotowanaTrasa === this.path) return true;
    const poczatek = { x: this.player.x, y: this.player.y };
    const wynik = [];
    let poprzedni = poczatek;

    for (let i = this.pathIndex; i < this.path.length; i++) {
      const cel = this.path[i];
      const odcinki = this.znajdzOdcinekOsiowy(
        poprzedni.x, poprzedni.y, cel.x, cel.y,
        i === this.pathIndex ? 0 : null
      );
      if (odcinki === null) return false;

      for (const p of odcinki) {
        const ostatni = wynik.at(-1);
        const przedostatni = wynik.length > 1 ? wynik.at(-2) : poczatek;
        if (ostatni) {
          const ax = ostatni.x - przedostatni.x;
          const ay = ostatni.y - przedostatni.y;
          const bx = p.x - ostatni.x;
          const by = p.y - ostatni.y;
          if ((ax === 0 && bx === 0 && ay * by > 0) ||
              (ay === 0 && by === 0 && ax * bx > 0)) {
            wynik[wynik.length - 1] = p;
          } else {
            wynik.push(p);
          }
        } else {
          wynik.push(p);
        }
      }
      poprzedni = cel;
    }

    this.path = wynik;
    this.pathIndex = 0;
    this.przygotowanaTrasa = wynik;
    this.poczatekTrasy = poczatek;
    return true;
  },

  zakonczTraseMyszka() {
    const npc = this.oczekujeNaNPC ? this.celInterakcjiNPC : null;
    this.zatrzymajRuch();

    if (npc && Phaser.Math.Distance.Between(
      this.player.x, this.player.y, npc.x, npc.y
    ) <= 90) {
      this.otworzMenuPrzyNPC(npc);
    }
  },

  wykonajRuchMyszka() {
    if (!this.path?.length) return;
    if (!this.przygotujTraseMyszka()) {
      this.zatrzymajRuch();
      return;
    }

    const gracz = this.player;

    // W każdej klatce tylko jedna składowa prędkości może być niezerowa.
    while (this.pathIndex < this.path.length) {
      const cel = this.path[this.pathIndex];
      const start = this.pathIndex === 0
        ? this.poczatekTrasy : this.path[this.pathIndex - 1];
      const poziomo = start.y === cel.y;
      const dx = cel.x - gracz.x;
      const dy = cel.y - gracz.y;
      const pozostalo = poziomo ? dx : dy;
      const prostopadle = poziomo ? dy : dx;

      // Fizyczna kolizja mogła przesunąć ciało poza linię. Nie teleportujemy
      // go przez przeszkodę; w takiej sytuacji zachowuje się jak dotychczas.
      if (Math.abs(prostopadle) > 0.1) {
        this.przygotowanaTrasa = null;
        if (!this.przygotujTraseMyszka()) {
          this.zatrzymajRuch();
          return;
        }
        continue;
      }

      if (Math.abs(pozostalo) < 5) {
        // Domykamy maksymalnie ostatnie 5 px odcinka, tylko jeśli
        // pełna droga do punktu jest wolna dla rzeczywistego body.
        if (this.czyOdcinekWolny(gracz.x, gracz.y, cel.x, cel.y, 0)) {
          gracz.body.reset(cel.x, cel.y);
          this.pathIndex++;
          continue;
        }
        this.zatrzymajRuch();
        return;
      }

      // Prędkość bazowa pozostaje 180; bez skosu i bez nadbiegania
      // punktu przy wolniejszym odświeżaniu ekranu.
      const sekundy = Math.max(1 / 60, (this.game?.loop?.delta || 1000 / 60) / 1000);
      const predkosc = Math.min(180, Math.abs(pozostalo) / sekundy);
      const znak = Math.sign(pozostalo);
      gracz.setVelocity(poziomo ? znak * predkosc : 0, poziomo ? 0 : znak * predkosc);
      gracz.anims.play(poziomo
        ? (znak > 0 ? 'right' : 'left')
        : (znak > 0 ? 'down' : 'up'), true);
      return;
    }

    this.zakonczTraseMyszka();
  },

  // ==================================================
  // WYKRYWANIE ZABLOKOWANIA
  // ==================================================

  sprawdzPostepRuchu(delta) {
    if (!this.path || this.path.length === 0) {
      this.lastPathDistance = null;
      this.trackedPathIndex = -1;
      this.noProgressTime = 0;
      return;
    }

    if (this.pathIndex >= this.path.length) return;

    const cel = this.path[this.pathIndex];

    const dystans = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      cel.x,
      cel.y
    );

    if (this.trackedPathIndex !== this.pathIndex) {
      this.trackedPathIndex = this.pathIndex;
      this.lastPathDistance = dystans;
      this.noProgressTime = 0;
      return;
    }

    if (dystans < this.lastPathDistance - 0.5) {
      this.lastPathDistance = dystans;
      this.noProgressTime = 0;
      return;
    }

    this.noProgressTime += delta;

    if (this.noProgressTime >= 1200) {
      console.log('Droga zablokowana. Postać zatrzymana.');
      this.zatrzymajRuch();
    }
  }

};

export default Movement;
