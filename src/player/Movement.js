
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

  wykonajRuchMyszka() {
    if (!this.path || this.pathIndex >= this.path.length) {
      this.player.setVelocity(0, 0);
      this.player.anims.stop();

      // Dotarliśmy do celu podejścia do NPC
      if (this.oczekujeNaNPC && this.celInterakcjiNPC) {
        const npc = this.celInterakcjiNPC;

        this.oczekujeNaNPC = false;
        this.celInterakcjiNPC = null;

        this.usunZnacznikCelu(true);

        const dystans = Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          npc.x,
          npc.y
        );

        if (dystans <= 90) {
          this.otworzMenuPrzyNPC(npc);
        } else {
          console.log('Nie udało się podejść wystarczająco blisko NPC.');
        }
      }

      return;
    }

    const cel = this.path[this.pathIndex];

    const dx = cel.x - this.player.x;
    const dy = cel.y - this.player.y;

    const dystans = Math.sqrt(dx * dx + dy * dy);

    if (dystans < 5) {
      this.pathIndex++;

      if (this.pathIndex >= this.path.length) {
        this.zatrzymajRuch();
      }

      return;
    }

    const predkosc = 180;

    const vx = (dx / dystans) * predkosc;
    const vy = (dy / dystans) * predkosc;

    this.player.setVelocity(vx, vy);

    if (Math.abs(dx) > Math.abs(dy)) {
      this.player.anims.play(dx > 0 ? 'right' : 'left', true);
    } else {
      this.player.anims.play(dy > 0 ? 'down' : 'up', true);
    }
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
