ARDEA – łupy, rangi potworów i zaznaczenie celów

INSTALACJA
1. Zatrzymaj serwer multiplayer i Vite przez Ctrl+C w każdym terminalu.
2. Wypakuj archiwum do głównego katalogu projektu obok package.json i potwierdź podmianę.
   Zawiera też zmianę prywatności statystyk z poprzedniej paczki.
   Nie podmieniaj katalogu public ani bazy data. Nie trzeba instalować nowych zależności.
3. Uruchom w oddzielnych terminalach npm.cmd run server:mp oraz npm.cmd run dev.
   Zmieniono wersję protokołu, więc potrzebne są jednocześnie nowe klient i serwer.
4. Odśwież stronę Ctrl+F5. Nie aktualizuj GitHuba, dopóki nie sprawdzisz.

TESTY W PRZEGLĄDARCE (tylko lokalny tryb DEV, bez kont multiplayer)
- Wszystkie cztery rzadkości, natychmiast:
  http://localhost:5173/?testLoot=all&testLootPreview=1
- Legenda i obie pełne torby – kliknij przedmiot w torbie, Zniszcz/Wyrzuć,
  potwierdź przed upływem 20 sekund; następnie spróbuj ponownie i nie zwalniaj miejsca:
  http://localhost:5173/?testLoot=legendary&testLootFull=1&testLootPreview=1
- Głosowanie przy Władcy, symulowani członkowie drużyny:
  http://localhost:5173/?testLoot=all&testLootPreview=1&testRank=lord&testLootTeam=6
- Po wygranej walki lokalnej, złoty znacznik, oznaczenie Władca i W grupie,
  6 na 6, następnie okno z głosowaniem:
  http://localhost:5173/?testLvl=25&testMob=1&testGroup=6&testAllies=6&testMelee=1&testRank=lord&testLoot=all
- Przełącz testLoot=common / unique / epic / legendary, by obejrzeć osobne poświaty.
- W ustawieniach gry można włączyć autozamknięcie zwykłych i unikatowych łupów (domyślnie wyłączone).
- Tryb online: http://localhost:5173/?multiplayer=1

MECHANIKA
- Złoty znacznik pod stopami wybranego celu, mocniejszy obrys; cel poza zasięgiem
  zachowuje jedynie znacznik, nie błędną aurę dostępności. Prowokacja pozostaje.
- Zwykły (bez napisu), Alfa, Władca, Widmo. Osobne kolory na mapie i ranga w walce.
- Użytkowy panel łupów z ikonami, opisami i poświatą najwyższej rzadkości.
- Zdobyto: [przedmiot] w kolorze rzadkości w logu.
- Ostrzeżenia o 3/2/1/0 wolnych slotach obu toreb. Jeśli wylosowany stos nie mieści się
  w torbie, serwer daje 20 s od zdobycia. Uwolnienie slotu automatycznie rozlicza
  oczekujący łup; po terminie przepada, niezależnie od rzadkości. Czas zapisany
  w prywatnym stanie postaci/SQLite, ponowne logowanie go nie przedłuża.
- Menu torby Zniszcz/Wyrzuć (potwierdzenie całego stosu). Podczas oczekującego łupu
  wolno usuwać, wyrzucać i przenosić stosy; nie można używać mikstur i zmieniać EQ.
- Ręcznie wyrzucone przedmioty są widoczne na mapie 120 s, dowolny bliski gracz
  może je podnieść jednokrotnie, jeśli ma miejsce. Na mapie maks. 128 stosów.
  Przedmioty na ziemi są tymczasowe i znikają przy restarcie serwera.
  Nie dotyczy to łupu, który przepadł po 20 s – ten nigdy nie trafia na mapę.
- Losowania tabeli: 1 dla 1–2 osób, 1 +33% na drugi przebieg dla 3–4,
  1 +66% dla 5–6; jedno losowanie nie gwarantuje przedmiotu.
- Logika głosowania: tylko Władca/Widmo w grupie, osobny głos na przedmiot,
  20 s, brak głosu = CHCĘ, wszyscy NIE CHCĘ = losuj wszystkich.
  Lista uprawnionych obejmuje poległych. W online istnieje dziś PvE solo;
  klasę podziału wykorzystuje serwer dla solo i lokalny symulator dla grupy.
  Przy dodaniu rzeczywistych grup należy podłączyć ich sesje i głosy
  do tego modelu. Nie dodano rzeczywistych spawnów Władców/Widm ani ich
  losowego respawnu, produkcyjnej tabeli dropu wilka ani limitów poziomowych.
  Próbki przedmiotów używają aktualnego katalogu, tylko w lokalnym DEV.

WERYFIKACJA
npm.cmd run test:loot
npm.cmd run test:multiplayer
npm.cmd run test:combat
npm.cmd run build

Brak rzeczywistych grafik/map w kopii testowej: istniejący test zasobu
lesna-polana.png nie może przejść. Wygląd sprawdź w swojej przeglądarce.
