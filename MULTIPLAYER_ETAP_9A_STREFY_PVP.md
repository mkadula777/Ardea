# Ardea – etap 9A: strefy PvP i ustawienia

Paczka nakładkowa do etapu 8d (commit 2cb7330). Zatrzymaj Vite i serwer przez Ctrl+C w obu PowerShellach. Wypakuj do głównego katalogu projektu obok package.json i potwierdź nadpisanie. Nie usuwaj public/, map, kont ani bazy SQLite. Protokół 12 wymaga ponownego uruchomienia obu silników.

## Zakres 9A
- Trzy rodzaje map: safe (zielona), disputed (żółta za dnia, czerwona po zmierzchu), open (czerwona zawsze).
- Mapa 001 bezpieczna, mapa 002 sporna, o ile nie ma jawnej właściwości Tiled zmieniającej strefę. W Tiled właściwość tekstowa pvpZone: safe / disputed / open.
- Stan stref na podstawie zegara serwera Europe/Warsaw, także CET/CEST. Wiosna 7/19, lato 6/20, jesień 7/18, zima 8/17 (świt/zmierzch).
- Kolor nazwy mapy, ostrzeżenie na czacie w ostatniej minucie przed zmierzchem, komunikat po zmianie strefy.
- Nowe zakładki ustawień: Grafika, Rozgrywka, Społeczność, Sterowanie.
- Zgoda PvP w Rozgrywce: domyślnie wyłączona, zapisywana na postaci w SQLite. Włączenie natychmiast, wyłączenie po 30 sekundach. Ponowne włączenie anuluje odliczanie. Ponowny login nie resetuje timera. Zgoda nie zmienia się na żądanie podczas walki.
- Zabezpieczenia i kwalifikacja strefy przygotowane dla następnego etapu. Sama walka PvP i skrót X jeszcze niedostępne. Nie zmieniono PvE, czasu tur, mechanik łupów ani obrazów map. Wizualne oświetlenie dnia/nocy zostaje na etap świata.

## Uruchomienie
PowerShell 1:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run test:pvp
npm.cmd run server:mp
```
PowerShell 2:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run dev -- --force
```
Otwórz http://localhost:5173/?multiplayer=1 i zrób Ctrl+F5 w obu oknach.

## Testy na dwóch kontach
1. Otwórz ustawienia: sprawdź cztery zakładki, skalowanie, motyw, pełny ekran, prywatność drużyny i opcję łupów.
2. W Rozgrywce włącz PvP na jednej postaci, druga pozostaje wyłączona. Wyłącz, sprawdź odliczanie i możliwość anulowania. Wyloguj podczas odliczania i zaloguj ponownie.
3. Na mapie 001 nazwa jest zielona; na mapie 002 żółta za dnia, czerwona w nocy.
4. Sprawdź PvE, drużynę, kamratów i czat tak jak wcześniej.

### Opcjonalny test zmierzchu bez czekania
Zatrzymaj sam serwer, w jego PowerShellu wpisz:
```powershell
$env:ARDEA_TEST_ZONE_TIME="2027-01-01T16:57:30+01:00"
npm.cmd run server:mp
```
Po uruchomieniu masz 2 minuty 30 sekund do testowego zmierzchu o 17:00. Wejdź na mapę 002: kolor żółty, ostrzeżenie od 16:59, kolor czerwony o 17:00. Mapa 001 pozostaje zielona. Testowy zegar działa tylko dla reguł stref, nie dla respawnu, zgody ani odpoczynku.
Po teście zatrzymaj serwer i wróć do rzeczywistego czasu:
```powershell
Remove-Item Env:ARDEA_TEST_ZONE_TIME -ErrorAction SilentlyContinue
npm.cmd run server:mp
```
Odśwież przeglądarki.

## Weryfikacja
Nowe testy: 12/12. Dotychczasowe party/loot/combat: 146/147 (jeden test wymaga lokalnej grafiki public/assets/combat/lesna-polana.png). Kompilacja Vite przeszła. Pełne testy sieciowe i końcowy wygląd okna wymagają lokalnego projektu z ws i grafikami. W nowej paczce jest też test integracyjny WebSocket. Nie wykonuj commita/push przed zakończeniem testów.

## Następny etap
9B: 1v1 PvP, X/menu gracza, 10 s na turę, auto po 3 pominiętych turach bez szybkiej walki, premia do krytyka od różnicy 8 poziomów (wartości do symulacji), śmierć i odrodzenie. 9C: drużyny do 6v6 z automatycznym udziałem pobliskich członków po zainicjowaniu legalnego PvP, bez późniejszych dołączeń. Kamraci i klanowicze nie mają immunitetu; własna drużyna nie może się atakować.
