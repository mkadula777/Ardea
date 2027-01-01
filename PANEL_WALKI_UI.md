# Ardea – kompaktowy panel walki i dwuklik mikstur

Paczka jest nakładką na poprzedni etap 5 (ekwipunek online).
Rozpakuj do głównego folderu gry, zachowując ścieżki src/ i tests/.
Nie zawiera public/, bazy danych, ustawień kont ani node_modules.
Nie wymaga instalacji nowych zależności ani zmiany protokołu.

- Niższy panel sterowania, dwie akcje w kolumnie po lewej, zasób i kafelki po prawej.
- Wybierz poznaną umiejętność, następnie ATAKUJ. Drugi klik wybranego kafelka odznacza.
- Brak zasobu: złoty obrys zostaje, kafelek jest wygaszony, ATAKUJ nie wysyła ruchu
  z niedostępną umiejętnością. Podpowiedź wskazuje przyczynę.
- Umiejętności można przygotować w oczekiwaniu na swoją turę.
- Mechanika automatycznych ruchów po upływie zegara oraz automat pozostają bez zmian.
- Jaśniejsze zielone tło naszych wpisów, magiczne obrażenia niebieskie,
  ogień czerwony, grom żółty, trucizna zielona.
- Dwuklik w miksturę poza walką wysyła dotychczasowe activate dokładnie raz.
  Pojedynczy klik w miksturę otwiera menu po 300 ms. EQ działa jak wcześniej.
  Teleporty nie istnieją jeszcze w katalogu przedmiotów.
- Walka 6vs6 pozostaje lokalnym trybem developerskim; online nadal działa PvE solo.

Testy lokalne (port podany przez Vite może się zmienić):
- http://localhost:5173/?multiplayer=1
- http://localhost:5173/?testLvl=25&testMob=1&profesja=mag
- http://localhost:5173/?testLvl=25&testMob=1&testGroup=6&testAllies=6&testMelee=1&testAdvanced=1

W trybie testowym mag najpierw rozwija umiejętność, potem wchodzi do walki.
