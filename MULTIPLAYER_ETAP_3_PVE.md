# Ardea – multiplayer etap 3: pojedynki PvE

Nakładka na etap 2 z historią czatu. Protokół 4. Nie wymaga nowych paczek
npm ani zmian w mapach, katalogu public czy grafikach.

## Uruchomienie

Zatrzymaj Vite i serwer w obu terminalach (Ctrl+C). Rozpakuj ZIP do
C:\Users\User\Desktop\MargonemProjekt z nadpisaniem plików.

Terminal 1:

    cd "$env:USERPROFILE\Desktop\MargonemProjekt"
    npm.cmd run test:multiplayer
    npm.cmd run server:mp

Terminal 2:

    cd "$env:USERPROFILE\Desktop\MargonemProjekt"
    npm.cmd run dev

Otwórz dwa okna pod adresem Local wypisanym przez Vite, z parametrem
?multiplayer=1. Jeżeli port 5173 jest zajęty, użyj portu podanego przez Vite.

## Test

- Kliknij wilka. Gracz podchodzi i otwiera istniejące okno walki.
- Wykonaj ręczny atak lub włącz AUTO. Serwer wyznacza ruchy, 8-sekundowy
  limit tury, obrażenia, HP, zasoby i wynik.
- Drugi gracz widzi napis „w walce” przy wilku i nie może rozpocząć
  własnego pojedynku z tym samym osobnikiem.
- Wygrana daje 15 EXP, wilk znika dla wszystkich i wraca po 60 s.
- Zakończ walkę, następnie sprawdź ruch i przejścia.
- Porażka przenosi do mapy 2 i uruchamia rekonwalescencję (1–3 minuty
  według poziomu); serwer odblokowuje ruch po przywróceniu HP.
- Po rozłączeniu w trakcie pojedynku wilk jest zwalniany i odzyskuje HP.
- Offline bez parametru multiplayer=1 pozostaje dotychczasową grą.

Serwer ma mechanizm przyznawania łupów z tabeli potwora.
Format wpisu: {id, quantity, chance} – chance w procentach 0–100.
Wilk nadal posiada pustą tabelę łupów, nie wprowadzamy nowych przedmiotów
ani szans na drop bez projektu balansu. W teście sprawdzono przyznanie
przedmiotu jednorazowo do torby zwycięzcy.

Etap obejmuje wyłącznie pojedynek gracz–potwór. Konta, baza danych,
wyposażanie postaci, mikstury, nauka umiejętności, PvP i grupy są kolejnymi
etapami. Na razie postać, EXP i łupy są w RAM, więc po rozłączeniu stan
postaci nie zostaje zapisany. Serwer jest wyłącznie lokalny.
