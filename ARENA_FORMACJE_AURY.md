# Ardea – próbna formacja i aura celów

Nakładka na poprzednią paczkę z kompaktowym panelem walki i dwuklikiem mikstur.
Zachowuje ścieżki src/, server/ i tests/. Nie zawiera grafik, map, bazy kont,
node_modules ani nowych zależności.

- Arena o wymiarach co najmniej 550×410 pikseli logicznych dla większej drużyny
  5–6 osób: jeden pionowy szereg w każdej kategorii (wręcz/dystans),
  naprzemienne przesunięcie o 16 px zgodnie z rzeczywistą linią silnika.
- Krok przesuwa postać poziomo, bez zmiany Y. Przy mniejszym polu lub przy 8
  jednostkach nadal stosowany jest stary układ. Krótszy jednoliniowy nick i
  poziom zostawiają miejsce na sylwetkę; pełny nick/HP/linia w podpowiedzi.
- Niebieska aura sylwetki: dostępny cel. Złota: wybrany/wymuszony cel.
  Cel poza zasięgiem nie świeci; klik może go wskazać do podejścia,
  lecz nie wykonuje ataku. Podpowiedź wskazuje powód blokady.
- Prowokacja, leczenie, tarcza, AoE korzystają z planu silnika. Prowokacja
  może obejmować cele z tylnej linii; wymuszenie celu jest uwzględniane.
  Jeśli wymuszony cel zajmuje cały limit umiejętności, inne nie świecą.
  Przy wielocelowej umiejętności klik ATAKUJ uruchamia dotychczasowy wybór.
- Po zakończeniu walki, przy automacie i po śmierci aury nie są pokazywane.
- W WebGL używamy miękkiej aury Phaser PreFX wokół sylwetki; Canvas ma
  lekkie warstwy tła wokół całego ciała. Brak nowych tekstur.
- Serwer dodaje do migawki walki dostępne cele i plany poznanych umiejętności.
  To jedynie podgląd – nie zmienia mechaniki, obrażeń ani zasad serwera.
  Walki grupowe nadal są lokalnym testem developerskim.

## Po rozpakowaniu

Zatrzymaj poprzednie procesy Ctrl+C. Uruchom w dwóch oknach PowerShell:
npm.cmd run server:mp
npm.cmd run dev

Adresy (port zależy od Vite):
- http://localhost:5173/?testLvl=25&testMob=1&testGroup=6&testAllies=6&testMelee=1
- http://localhost:5173/?testLvl=25&testMob=1&testGroup=6&testAllies=6&testMelee=1&arenaClassic=1
- http://localhost:5173/?multiplayer=1

W trybie testowym rozwiń Prowokację, wejdź w walkę i wybierz jej kafelek.
Porównaj zasięg zwykłego ataku i prowokacji przed podejściem.
Zalecane zmaksymalizowane okno/F11. GitHub dopiero po teście.
