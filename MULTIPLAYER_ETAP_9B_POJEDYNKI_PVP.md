# Ardea – etap 9B: pierwsze pojedynki PvP

Nakładka do działającego etapu 9A (protokół 12). Nowy protokół 13 wymaga
zatrzymania i ponownego uruchomienia obu procesów. Paczka nie zawiera ani nie
nadpisuje public/, map, kont, bazy SQLite, package.json ani node_modules.

## Co działa
- Pojedynek 1 na 1 na wspólnym autorytatywnym silniku GroupFight. Każdy gracz
  widzi własną postać po lewej i przeciwnika po prawej.
- X wybiera pobliskiego gracza (wskazanego w otwartym menu lub najbliższego),
  kliknięcie postaci na dozwolonej mapie daje także opcję „Atakuj (X)”.
  Nie ma automatycznego podchodzenia. Zasięg 76 px i brak ściany w linii wzroku.
- Zielona: zakaz. Żółta: zgodę muszą mieć obaj inicjujący. Czerwona:
  bez zgody. Kamraci (ani przyszli klanowicze) nie mają immunitetu.
  Po rozpoczęciu pojedynku zmiany pory dnia nie kończą walki.
- 10 sekund na ruch w PvP, 8 sekund w PvE bez zmiany. Szybka walka PvP i
  auto lidera są niedostępne. Pierwsze 2 timeouty = zwykły atak,
  po 3 kolejnych własnych pominiętych turach = automat tylko danej postaci,
  nigdy hurtowe rozstrzygnięcie walki. Pojawia się przycisk powrotu do ręcznej.
- Identyfikator walki, kolejka, zasoby, cooldown tury, cele i wynik
  sprawdzane na serwerze. Przeciwnik widzi procent HP, nie EQ, dokładne HP
  czy prywatne zasoby. Bez atakowania siebie, walczących, martwych,
  odpoczywających i graczy z oczekującym łupem.
- Robocza premia przewagi poziomu działa tylko w PvP: od różnicy 8 poziomów,
  +2 p.p. szansy na krytyk oraz +0,07 mnożnika za każdy poziom od progu
  włącznie; maksymalnie +80 p.p. i +4,00. To wartości wyjściowe, nie ostateczny balans.
- Porażka: po zamknięciu wyniku odrodzenie na zielonej mapie (aktualnie mapa
  001), odpoczynek 3 min (1–10), 5 min (11–30), 7 min (31–60), 10 min (61+).
  Odpoczynek liczony od porażki, zapisany w SQLite; relog ani restart nie
  skracają go. Po zakończeniu pełne HP. Zwycięzca zachowuje pozostałe HP.
  Obaj odzyskują manę i energię. Nie traci się złota, EXP ani przedmiotów.
- Wylogowanie/rozłączenie nie kasuje aktywnego pojedynku, dopóki serwer
  działa. Zegar nie staje; ponowny login przywraca widok. Oba stany są
  zapisywane razem, w transakcji. Wynik zamyka się automatycznie po 60 s,
  jeśli nie kliknięto „Zakończ walkę” lub Z.
- Przed nazwą mapy widoczna kropka 12 px z delikatną poświatą, w kolorze
  obowiązującej strefy. Zmienia się razem z nazwą i stanem serwera.

## Świadome granice 9B
- Obecnie 1v1 solo, dla testów należy opuścić drużyny. Nie da się zaatakować
  członka własnej grupy. Ataki z udziałem drużyn są tymczasowo blokowane,
  dopóki w 9C nie dojdzie symetryczny udział wszystkich pobliskich członków.
- PvP nie przyznaje jeszcze punktów chwały, EXP, złota ani łupów. System
  chwały i zabezpieczenia przed farmieniem będą osobnym etapem.
- Aktywny pojedynek (tak jak istniejący grupowy PvE) jest przechowywany
  w pamięci serwera. Relog podczas działania serwera go nie kasuje, ale
  pełny restart procesu nie odtwarza bieżącej kolejki. HP i nałożona już
  rekonwalescencja są zapisywane.
- W testowym projekcie mapy i public/ nie są duplikowane. Wygląd w
  przeglądarce trzeba sprawdzić w pełnym lokalnym projekcie.

## Instalacja (Windows, Visual Studio Code)
1. Ctrl+C w obu PowerShellach.
2. Wypakuj ZIP do katalogu projektu obok package.json; potwierdź nadpisanie.
3. PowerShell 1:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run test:pvp
npm.cmd run server:mp
```
4. PowerShell 2:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run dev -- --force
```
5. Otwórz http://localhost:5173/?multiplayer=1 na dwóch kontach, Ctrl+F5
   w obu oknach. Nie rób backupu przed testami.

## Testy manualne
1. Opuść drużyny, stań obok drugiej postaci na mapie 001. Wciśnij X:
   nie ma pojedynku. Sprawdź kółeczko.
2. Wejdź na mapę 002. Jeśli jest czerwona, przy wylaczonym PvP na obu
   kontach X powinien rozpocząć pojedynek. Oba okna otwierają walkę.
3. Wykonaj ruchy na zmianę według aktualnej kolejki SA (niekoniecznie
   naprzemiennie). Sprawdź licznik 10 s, brak przycisku szybkiej walki,
   mana/energia i procent HP przeciwnika.
4. Odczekaj 3 własne ruchy jednej postaci, drugą atakuj. Jeżeli walka
   nie skończyła się wcześniej, pojawi się „Wróć do ręcznej”.
5. Po walce Z: zwycięzca zostaje, przegrany trafia na zieloną mapę na
   3 min w przypadku niskiego poziomu. Sprawdź, że nie zniknęły rzeczy.
6. Opcjonalnie wymuś żółtą mapę w dzień. Zatrzymaj tylko serwer i wpisz:
```powershell
$env:ARDEA_TEST_ZONE_TIME="2027-01-01T12:00:00+01:00"
npm.cmd run server:mp
```
   Odśwież obie przeglądarki. Na mapie 002 atak bez dwóch zgód ma być
   zablokowany; po włączeniu zgody na obu kontach ma się rozpocząć.
   Po teście zatrzymaj serwer, usuń zmienną i uruchom ze zwykłym czasem:
```powershell
Remove-Item Env:ARDEA_TEST_ZONE_TIME -ErrorAction SilentlyContinue
npm.cmd run server:mp
```

## Weryfikacja
- 24/24 testy PvP.
- 224/225 pełnego zestawu, w tym rzeczywiste połączenia WebSocket na dwóch
  kontach, relog, wynik, odrodzenie, pozostałe testy multiplayer, grup i łupów.
  Jeden niezaliczony test wyłącznie dlatego, że w roboczej kopii brakuje
  lokalnej grafiki public/assets/combat/lesna-polana.png, której ta paczka
  nie modyfikuje.
- Vite build działa. Ostrzeżenie o dużym bundlu Phaser/Vite nie blokuje gry.
