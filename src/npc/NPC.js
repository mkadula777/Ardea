
import Phaser from 'phaser';

const NPC = {

  // ==================================================
  // DODAWANIE NPC
  // ==================================================

  dodajNPC(x, y, tekstura, klatka = 1) {

    const npc = this.physics.add.sprite(x, y, tekstura, klatka);

    npc.setScale(1.3);
    npc.body.setImmovable(true);
    npc.body.setAllowGravity(false);
    npc.body.setSize(16, 8);
    npc.body.setOffset(8, 24);

    this.physics.add.collider(this.player, npc);

    // RAMKA Z NAZWĄ NPC

    const nazwa = this.add.text(x, y - 25, 'Starzec Jan', {
      fontFamily: 'Georgia, serif',
      fontSize: '10px',
      color: '#f4dfae',
      padding: {
        x: 5,
        y: 3
      }
    });

    nazwa.setOrigin(0.5, 1);

    const ramka = this.add.graphics();

    ramka.fillStyle(0x211a12, 0.92);
    ramka.lineStyle(1, 0xc6a45c, 0.95);

    ramka.fillRoundedRect(
      x - nazwa.width / 2 - 4,
      y - 25 - nazwa.height - 2,
      nazwa.width + 8,
      nazwa.height + 4,
      3
    );

    ramka.strokeRoundedRect(
      x - nazwa.width / 2 - 4,
      y - 25 - nazwa.height - 2,
      nazwa.width + 8,
      nazwa.height + 4,
      3
    );

    nazwa.setDepth(y + 50);
    ramka.setDepth(y + 49);

    npc.nazwaEtykieta = nazwa;
    npc.ramkaEtykiety = ramka;

    return npc;
  },

  // ==================================================
  // PODCHODZENIE DO NPC
  // ==================================================

  podejdzDoNPC(npc) {

    this.zatrzymajRuch();

    const dystans = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      npc.x,
      npc.y
    );

    if (dystans <= 90) {
      this.otworzMenuPrzyNPC(npc);
      return;
    }

    const startX = Math.floor(this.player.x / this.gridCellSize);
    const startY = Math.floor(this.player.y / this.gridCellSize);

    const start = this.znajdzNajblizszeWolnePole(startX, startY);

    if (!start) {
      console.log('Nie znaleziono drogi do NPC.');
      return;
    }

    const kandydaci = [];

    for (let y = 0; y < this.gridHeight; y++) {
      for (let x = 0; x < this.gridWidth; x++) {

        if (!this.navigationGrid[y][x]) continue;

        const px = x * this.gridCellSize + this.gridCellSize / 2;
        const py = y * this.gridCellSize + this.gridCellSize / 2;

        const odleglosc = Phaser.Math.Distance.Between(
          px,
          py,
          npc.x,
          npc.y
        );

        if (odleglosc <= 90 && odleglosc >= 35) {
          kandydaci.push({ x, y });
        }
      }
    }

    let najlepszaTrasa = null;

    for (const kandydat of kandydaci) {

      const trasa = this.znajdzTrase(start, kandydat);

      if (!trasa || trasa.length === 0) continue;

      if (!najlepszaTrasa || trasa.length < najlepszaTrasa.length) {
        najlepszaTrasa = trasa;
      }
    }

    if (!najlepszaTrasa) {
      console.log('Nie można znaleźć dostępnej drogi do NPC.');
      return;
    }

    this.path = najlepszaTrasa.map(punkt => ({
      x: punkt.x * this.gridCellSize + this.gridCellSize / 2,
      y: punkt.y * this.gridCellSize + this.gridCellSize / 2
    }));

    this.pathIndex = 0;
    this.oczekujeNaNPC = true;
    this.celInterakcjiNPC = npc;

    this.lastPathDistance = null;
    this.trackedPathIndex = -1;
    this.noProgressTime = 0;

    const ostatniPunkt = this.path[this.path.length - 1];

    this.pokazZnacznikCelu(ostatniPunkt.x, ostatniPunkt.y);

    console.log('Postać podchodzi do NPC.');
  },

  // ==================================================
  // MENU NPC
  // ==================================================

  otworzMenuPrzyNPC(npc) {

    const ekranX = npc.x - this.cameras.main.scrollX;
    const ekranY = npc.y - this.cameras.main.scrollY;

    this.pokazMenuNPC(ekranX, ekranY);
  }

};

export default NPC;
