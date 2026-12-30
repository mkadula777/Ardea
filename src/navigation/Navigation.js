
const Navigation = {

  zbudujSiatkeNawigacji(map) {
    // Dokładniejsza siatka: 8x8 px zamiast 32x32 px.
    // Nie zmienia rozmiaru kafelków mapy ani fizycznego ruchu postaci.
    this.gridCellSize = 8;

    this.gridWidth = Math.ceil(map.widthInPixels / this.gridCellSize);
    this.gridHeight = Math.ceil(map.heightInPixels / this.gridCellSize);

    this.navigationGrid = [];

    for (let y = 0; y < this.gridHeight; y++) {
      this.navigationGrid[y] = [];

      for (let x = 0; x < this.gridWidth; x++) {
        const px = x * this.gridCellSize + this.gridCellSize / 2;
        const py = y * this.gridCellSize + this.gridCellSize / 2;

        this.navigationGrid[y][x] = this.czyPoleWolne(px, py);
      }
    }

    console.log('Siatka nawigacji:', this.gridWidth, 'x', this.gridHeight);
    console.log('Rozmiar pola nawigacji:', this.gridCellSize, 'px');
    console.log('Aktywne potwory:', this.potwory?.filter(p => p.aktywny).length || 0);
  },

  // SPRAWDZANIE KOLIZJI W DANYM PUNKCIE
  czyPoleWolne(x, y, marginesWymuszony = null) {
    const playerBody = this.player.body;

    const offsetX = playerBody.x - this.player.x;
    const offsetY = playerBody.y - this.player.y;

    const playerLeft = x + offsetX;
    const playerTop = y + offsetY;
    const playerRight = playerLeft + playerBody.width;
    const playerBottom = playerTop + playerBody.height;

    // KOLIZJE MAPY
    if (this.obstacleRects) {
      for (const obiekt of this.obstacleRects) {
        const margines = marginesWymuszony ?? 3;

        const nachodzi =
          playerRight > obiekt.x - margines &&
          playerLeft < obiekt.x + obiekt.width + margines &&
          playerBottom > obiekt.y - margines &&
          playerTop < obiekt.y + obiekt.height + margines;

        if (nachodzi) return false;
      }
    }

    // KOLIZJE NPC
    if (this.starzec && this.starzec.body && this.starzec.body.enable) {
      const body = this.starzec.body;
      const margines = marginesWymuszony ?? 3;

      const nachodzi =
        playerRight > body.x - margines &&
        playerLeft < body.right + margines &&
        playerBottom > body.y - margines &&
        playerTop < body.bottom + margines;

      if (nachodzi) return false;
    }

    // KOLIZJE AKTYWNYCH POTWORÓW
    if (this.potwory) {
      for (const potwor of this.potwory) {
        if (!potwor.aktywny || !potwor.obiekt || !potwor.obiekt.body) {
          continue;
        }

        const body = potwor.obiekt.body;

        if (!body.enable) continue;

        const margines = marginesWymuszony ?? 0;

        const nachodzi =
          playerRight > body.x - margines &&
          playerLeft < body.right + margines &&
          playerBottom > body.y - margines &&
          playerTop < body.bottom + margines;

        if (nachodzi) return false;
      }
    }

    return true;
  },

  // SPRAWDZANIE CAŁEGO ODCINKA DROGI
  czyOdcinekWolny(x1, y1, x2, y2, marginesWymuszony = null) {
    const dystans = Phaser.Math.Distance.Between(
      x1, y1, x2, y2
    );

    // Przy opuszczaniu miejsca styku z przeszkodą sprawdzamy trasę co 1 px.
    const krok = marginesWymuszony === null ? 4 : 1;
    const kroki = Math.max(1, Math.ceil(dystans / krok));

    for (let i = 0; i <= kroki; i++) {
      const t = i / kroki;

      const x = Phaser.Math.Linear(x1, x2, t);
      const y = Phaser.Math.Linear(y1, y2, t);

      if (!this.czyPoleWolne(x, y, marginesWymuszony)) {
        return false;
      }
    }

    return true;
  },

  // Połączenie dwóch pozycji wyłącznie ruchem poziomym/pionowym.
  // Próbujemy obu możliwych zakrętów, zawsze testując pełne odcinki.
  znajdzOdcinekOsiowy(x1, y1, x2, y2, margines = null) {
    if (x1 === x2 && y1 === y2) return [];
    if (x1 === x2 || y1 === y2) {
      return this.czyOdcinekWolny(x1, y1, x2, y2, margines)
        ? [{ x: x2, y: y2 }] : null;
    }

    const zakrety = [{ x: x2, y: y1 }, { x: x1, y: y2 }];
    if (Math.abs(y2 - y1) > Math.abs(x2 - x1)) zakrety.reverse();

    for (const p of zakrety) {
      if (this.czyOdcinekWolny(x1, y1, p.x, p.y, margines) &&
          this.czyOdcinekWolny(p.x, p.y, x2, y2, margines)) {
        return [p, { x: x2, y: y2 }];
      }
    }
    return null;
  },

  // WŁĄCZANIE LUB WYŁĄCZANIE POTWORA
  zmienStanPotwora(potwor, aktywny) {
    if (!potwor || !potwor.obiekt) return;

    const obiekt = potwor.obiekt;

    potwor.aktywny = aktywny;

    obiekt.setVisible(aktywny);

    if (obiekt.body) {
      if (aktywny) {
        obiekt.body.updateFromGameObject();
        obiekt.body.enable = true;
      } else {
        obiekt.body.enable = false;
      }
    }

    // ZATRZYMANIE STAREJ TRASY
    if (this.zatrzymajRuch) {
      this.zatrzymajRuch();
    }

    // PONOWNE ZBUDOWANIE SIATKI
    if (this.mapaNawigacji) {
      this.zbudujSiatkeNawigacji(this.mapaNawigacji);
    }

    console.log(
      aktywny ? 'Potwór pojawił się na mapie.' : 'Potwór zniknął z mapy.'
    );
  },

  znajdzNajblizszeWolnePole(gx, gy) {
    if (
      gx >= 0 &&
      gy >= 0 &&
      gx < this.gridWidth &&
      gy < this.gridHeight &&
      this.navigationGrid[gy][gx]
    ) {
      return { x: gx, y: gy };
    }

    // 32 pola x 8 px = 256 px.
    // Zachowujemy dotychczasowy zasięg wyszukiwania.
    for (let promien = 1; promien <= 32; promien++) {
      const kandydaci = [];

      for (let y = gy - promien; y <= gy + promien; y++) {
        for (let x = gx - promien; x <= gx + promien; x++) {
          if (
            x >= 0 &&
            y >= 0 &&
            x < this.gridWidth &&
            y < this.gridHeight &&
            this.navigationGrid[y][x]
          ) {
            kandydaci.push({
              x,
              y,
              odleglosc: Math.abs(x - gx) + Math.abs(y - gy)
            });
          }
        }
      }

      if (kandydaci.length > 0) {
        kandydaci.sort((a, b) => a.odleglosc - b.odleglosc);

        return {
          x: kandydaci[0].x,
          y: kandydaci[0].y
        };
      }
    }

    return null;
  },

  // Początek trasy musi być osiągalny z bieżącej pozycji gracza.
  // Tylko ten pierwszy odcinek nie wymaga dodatkowego marginesu A*.
  znajdzPoleStartowe() {
    const px = this.player.x;
    const py = this.player.y;
    const rozmiar = this.gridCellSize;
    const gx = Math.floor(px / rozmiar);
    const gy = Math.floor(py / rozmiar);
    const kandydaci = [];

    // Wystarcza lokalne otoczenie: 8 pól × 8 px = 64 px.
    for (let y = Math.max(0, gy - 8); y <= Math.min(this.gridHeight - 1, gy + 8); y++) {
      for (let x = Math.max(0, gx - 8); x <= Math.min(this.gridWidth - 1, gx + 8); x++) {
        if (!this.navigationGrid[y][x]) continue;

        const cx = x * rozmiar + rozmiar / 2;
        const cy = y * rozmiar + rozmiar / 2;

        kandydaci.push({
          x, y, cx, cy,
          odleglosc: (cx - px) ** 2 + (cy - py) ** 2
        });
      }
    }

    kandydaci.sort((a, b) => a.odleglosc - b.odleglosc);

    for (const pole of kandydaci) {
      // Nie pozwalamy przejść przez ścianę/NPC/potwora:
      // na startowym odcinku obowiązuje rzeczywista kolizja bez zapasu 3 px.
      if (
        this.czyPoleWolne(pole.cx, pole.cy) &&
        this.znajdzOdcinekOsiowy(px, py, pole.cx, pole.cy, 0) !== null
      ) {
        return { x: pole.x, y: pole.y };
      }
    }

    return null;
  },

  ustawCel(x, y) {
    this.zatrzymajRuch();

    // Kliknięcie wskazuje kafelek mapy 32 x 32, a nie pojedynczy piksel.
    // Siatka A* 8 x 8 nadal służy wyłącznie omijaniu przeszkód.
    const kafel = 32;
    const mapa = this.mapaNawigacji || this.currentMap;
    const maxX = mapa ? mapa.widthInPixels : this.gridWidth * this.gridCellSize;
    const maxY = mapa ? mapa.heightInPixels : this.gridHeight * this.gridCellSize;
    const kolumna = Phaser.Math.Clamp(Math.floor(x / kafel), 0, Math.ceil(maxX / kafel) - 1);
    const wiersz = Phaser.Math.Clamp(Math.floor(y / kafel), 0, Math.ceil(maxY / kafel) - 1);
    const srodekX = Phaser.Math.Clamp(kolumna * kafel + kafel / 2, 16, maxX - 16);
    const srodekY = Phaser.Math.Clamp(wiersz * kafel + kafel / 2, 24, maxY - 24);

    const px = this.player.x;
    const py = this.player.y;
    // Jeśli kliknięto ten sam kafelek, nie wymuszamy centrowania.
    if (Math.floor(px / kafel) === kolumna && Math.floor(py / kafel) === wiersz) return;

    // W tej samej kolumnie/wierszu nie zmieniamy prostopadłej współrzędnej.
    // Dzięki temu pionowe kliknięcie nie powoduje najpierw mini-kroku w bok.
    const celX = Math.floor(px / kafel) === kolumna ? px : srodekX;
    const celY = Math.floor(py / kafel) === wiersz ? py : srodekY;
    const prosta = this.znajdzOdcinekOsiowy(px, py, celX, celY);

    if (prosta && prosta.length > 0) {
      this.path = prosta;
    } else {
      const gx = Math.floor(srodekX / this.gridCellSize);
      const gy = Math.floor(srodekY / this.gridCellSize);
      const start = this.znajdzPoleStartowe();

      // Najpierw szukamy wolnych pól wewnątrz klikniętego kafelka.
      const kandydaci = [];
      for (let j = Math.floor(wiersz * kafel / this.gridCellSize);
           j < Math.ceil((wiersz + 1) * kafel / this.gridCellSize) && j < this.gridHeight; j++) {
        for (let i = Math.floor(kolumna * kafel / this.gridCellSize);
             i < Math.ceil((kolumna + 1) * kafel / this.gridCellSize) && i < this.gridWidth; i++) {
          if (!this.navigationGrid[j]?.[i]) continue;
          const cx = (i + 0.5) * this.gridCellSize;
          const cy = (j + 0.5) * this.gridCellSize;
          if (cx < 16 || cx > maxX - 16 || cy < 24 || cy > maxY - 24) continue;
          kandydaci.push({ x: i, y: j, d: (cx - srodekX) ** 2 + (cy - srodekY) ** 2 });
        }
      }
      kandydaci.sort((a, b) => a.d - b.d);
      if (!start) return;
      let trasa = null;
      for (const cel of kandydaci) {
        trasa = this.znajdzTrase(start, cel);
        if (trasa?.length) break;
      }

      // Gdy kliknięty kafelek jest zablokowany lub nieosiągalny,
      // wybieramy najbliższy osiągalny punkt z obszaru dostępnego graczowi.
      if (!trasa?.length) {
        trasa = this.znajdzTrasePrzyKolizji(start, srodekX, srodekY, maxX, maxY);
      }
      if (!trasa?.length) return;

      this.path = trasa.map(punkt => ({
        x: (punkt.x + 0.5) * this.gridCellSize,
        y: (punkt.y + 0.5) * this.gridCellSize
      }));
      // Jeśli środek kafelka jest osiągalny, domykamy trasę właśnie tam.
      const ostatni = this.path[this.path.length - 1];
      const domkniecie = this.znajdzOdcinekOsiowy(ostatni.x, ostatni.y, srodekX, srodekY);
      if (domkniecie) this.path.push(...domkniecie);
    }

    this.pathIndex = 0;
    this.lastPathDistance = null;
    this.trackedPathIndex = -1;
    this.noProgressTime = 0;

    const rzeczywistyCel = this.path[this.path.length - 1];
    this.pokazZnacznikCelu(rzeczywistyCel.x, rzeczywistyCel.y);

    console.log('Wyznaczono trasę. Liczba punktów:', this.path.length);
  },

  // Jedno przeszukanie osiągalnego obszaru zamiast wielu prób A*.
  znajdzTrasePrzyKolizji(start, celX, celY, maxX, maxY) {
    const r = this.gridCellSize;
    const kolejka = [{ x: start.x, y: start.y, parent: null }];
    const odwiedzone = new Set([`${start.x},${start.y}`]);
    const kierunki = [[0,-1], [0,1], [-1,0], [1,0]];
    let najlepszy = null;
    let minD = Infinity;

    for (let i = 0; i < kolejka.length; i++) {
      const p = kolejka[i];
      const px = (p.x + 0.5) * r;
      const py = (p.y + 0.5) * r;
      const d = (px - celX) ** 2 + (py - celY) ** 2;
      if (d < minD) {
        najlepszy = p;
        minD = d;
      }
      for (const [dx, dy] of kierunki) {
        const x = p.x + dx;
        const y = p.y + dy;
        const klucz = `${x},${y}`;
        if (odwiedzone.has(klucz) || !this.navigationGrid[y]?.[x]) continue;
        const nx = (x + 0.5) * r;
        const ny = (y + 0.5) * r;
        if (nx < 16 || nx > maxX - 16 || ny < 24 || ny > maxY - 24) continue;
        if (!this.czyOdcinekWolny(px, py, nx, ny)) continue;
        odwiedzone.add(klucz);
        kolejka.push({ x, y, parent: p });
      }
    }
    const wynik = [];
    while (najlepszy) {
      wynik.push({ x: najlepszy.x, y: najlepszy.y });
      najlepszy = najlepszy.parent;
    }
    return wynik.reverse();
  },

  znajdzTrase(start, cel) {
    const klucz = (x, y) => `${x},${y}`;

    const heurystyka = (a, b) =>
      Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

    const open = [];
    const closed = new Set();

    const hStart = heurystyka(start, cel);

    open.push({
      x: start.x,
      y: start.y,
      g: 0,
      h: hStart,
      f: hStart,
      parent: null
    });

    const kierunki = [
      { x: 0, y: -1 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
      { x: 1, y: 0 }
    ];

    while (open.length > 0) {
      open.sort((a, b) => a.f - b.f);

      const aktualny = open.shift();
      const aktualnyKlucz = klucz(aktualny.x, aktualny.y);

      if (closed.has(aktualnyKlucz)) continue;

      if (aktualny.x === cel.x && aktualny.y === cel.y) {
        const wynik = [];
        let punkt = aktualny;

        while (punkt) {
          wynik.unshift({
            x: punkt.x,
            y: punkt.y
          });

          punkt = punkt.parent;
        }

        return wynik;
      }

      closed.add(aktualnyKlucz);

      for (const kierunek of kierunki) {
        const nx = aktualny.x + kierunek.x;
        const ny = aktualny.y + kierunek.y;

        if (
          nx < 0 ||
          ny < 0 ||
          nx >= this.gridWidth ||
          ny >= this.gridHeight
        ) {
          continue;
        }

        if (!this.navigationGrid[ny][nx]) continue;

        const aktualnyX =
          aktualny.x * this.gridCellSize + this.gridCellSize / 2;
        const aktualnyY =
          aktualny.y * this.gridCellSize + this.gridCellSize / 2;

        const nowyX =
          nx * this.gridCellSize + this.gridCellSize / 2;
        const nowyY =
          ny * this.gridCellSize + this.gridCellSize / 2;

        if (!this.czyOdcinekWolny(
          aktualnyX,
          aktualnyY,
          nowyX,
          nowyY
        )) {
          continue;
        }

        const nowyKlucz = klucz(nx, ny);

        if (closed.has(nowyKlucz)) continue;

        const g = aktualny.g + 1;

        const istniejacy = open.find(
          punkt => punkt.x === nx && punkt.y === ny
        );

        if (istniejacy && g >= istniejacy.g) continue;

        const h = heurystyka({ x: nx, y: ny }, cel);

        const nowy = {
          x: nx,
          y: ny,
          g,
          h,
          f: g + h,
          parent: aktualny
        };

        if (istniejacy) {
          Object.assign(istniejacy, nowy);
        } else {
          open.push(nowy);
        }
      }
    }

    return null;
  }

};

export default Navigation;
