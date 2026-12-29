
import Phaser from 'phaser';

const NPC = {
  dodajNPC(x, y, tekstura, klatka = 1, imie = 'NPC') {
    const npc = this.physics.add.sprite(x, y, tekstura, klatka);

    npc.setScale(1.3);
    npc.body.setImmovable(true);
    npc.body.setAllowGravity(false);
    npc.body.setSize(16, 8);
    npc.body.setOffset(8, 24);

    this.physics.add.collider(this.player, npc);

    const nazwa = this.add.text(x, y - 25, imie, {
      fontFamily: 'Georgia, serif',
      fontSize: '10px',
      color: '#f4dfae',
      padding: { x: 5, y: 3 }
    });

    nazwa.setOrigin(0.5, 1);

    const ramka = this.add.graphics();

    npc.imie = imie;
    npc.nazwaEtykieta = nazwa;
    npc.ramkaEtykiety = ramka;

    this.aktualizujEtykieteNPC(npc);

    return npc;
  },

  aktualizujEtykieteNPC(npc) {
    if (!npc || !npc.nazwaEtykieta || !npc.ramkaEtykiety) return;

    const nazwa = npc.nazwaEtykieta;
    const ramka = npc.ramkaEtykiety;

    nazwa.setPosition(npc.x, npc.y - 25);

    const x = npc.x - nazwa.width / 2 - 4;
    const y = npc.y - 25 - nazwa.height - 2;
    const width = nazwa.width + 8;
    const height = nazwa.height + 4;

    ramka.clear();
    ramka.fillStyle(0x211a12, 0.92);
    ramka.lineStyle(1, 0xc6a45c, 0.95);
    ramka.fillRoundedRect(x, y, width, height, 3);
    ramka.strokeRoundedRect(x, y, width, height, 3);

    ramka.setDepth(npc.y + 49);
    nazwa.setDepth(npc.y + 50);
  },

  ustawWidocznoscEtykietyNPC(npc, widoczny) {
    if (!npc) return;

    if (npc.nazwaEtykieta) {
      npc.nazwaEtykieta.setVisible(widoczny);
      npc.nazwaEtykieta.setActive(widoczny);
    }

    if (npc.ramkaEtykiety) {
      npc.ramkaEtykiety.setVisible(widoczny);
      npc.ramkaEtykiety.setActive(widoczny);
    }
  },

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

  otworzMenuPrzyNPC(npc) {
    const ekranX = npc.x - this.cameras.main.scrollX;
    const ekranY = npc.y - this.cameras.main.scrollY;

    this.pokazMenuNPC(ekranX, ekranY);
  }
};

export default NPC;
