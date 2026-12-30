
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
        this.czyOdcinekWolny(px, py, pole.cx, pole.cy, 0)
      ) {
        return { x: pole.x, y: pole.y };
      }
    }

    return null;
  },

  ustawCel(x, y) {
    this.zatrzymajRuch();

    const celX = Math.floor(x / this.gridCellSize);
    const celY = Math.floor(y / this.gridCellSize);

    const start = this.znajdzPoleStartowe();
    const cel = this.znajdzNajblizszeWolnePole(celX, celY);

    console.log('START NAWIGACJI:', start, 'CEL:', cel);

    if (!start || !cel) {
      console.log('Nie znaleziono dostępnego pola startowego lub celu.');
      return;
    }

    const trasa = this.znajdzTrase(start, cel);

    if (!trasa || trasa.length === 0) {
      console.log('Nie można dotrzeć do celu.');
      return;
    }

    this.path = trasa.map(punkt => ({
      x: punkt.x * this.gridCellSize + this.gridCellSize / 2,
      y: punkt.y * this.gridCellSize + this.gridCellSize / 2
    }));

    this.pathIndex = 0;
    this.lastPathDistance = null;
    this.trackedPathIndex = -1;
    this.noProgressTime = 0;

    this.pokazZnacznikCelu(x, y);

    console.log('Wyznaczono trasę. Liczba punktów:', this.path.length);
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
