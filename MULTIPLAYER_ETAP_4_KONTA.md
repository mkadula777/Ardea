# Ardea – etap 4: konta graczy i baza SQLite

Nakładka na działający multiplayer etap 3, z historią czatu. Protokół 5.
Nie wymaga npm install – korzysta z wbudowanego node:sqlite dostępnego
w używanej wersji Node.js 26 (testy wykonane w Node.js 24.24).

## Uruchomienie

Zatrzymaj Vite i serwer multiplayer (Ctrl+C w obu oknach).
Rozpakuj ZIP do folderu projektu z nadpisaniem, również .gitignore
i vite.config.js.

Terminal 1:

    cd "$env:USERPROFILE\Desktop\MargonemProjekt"
    npm.cmd run test:multiplayer
    npm.cmd run server:mp

Terminal 2:

    cd "$env:USERPROFILE\Desktop\MargonemProjekt"
    npm.cmd run dev

Otwórz adres Local podany przez Vite z parametrem ?multiplayer=1.
Jeżeli 5173 jest zajęty, użyj faktycznego portu, np. 5174.

Na ekranie wybierz „Załóż konto”, wpisz:

- login: 3–24 znaków ASCII (litery, cyfry, podkreślenie);
- hasło testowe: 8–128 znaków (nie używaj prawdziwego hasła z innych usług);
- nick postaci: 3–24 znaki, litery/cyfry, opcjonalnie spacja lub myślnik;
- jedną z pięciu profesji.

Po rejestracji od razu wchodzisz do świata. Przycisk „Wyloguj” jest przy
nagłówku czatu. Następnym razem wybierz „Zaloguj się” i podaj ten sam
login oraz hasło. Do testów w dwóch oknach użyj dwóch różnych kont.
Drugie logowanie na tym samym koncie podczas gry jest blokowane.
Postaci z wcześniejszego trybu gościa nie były zapisane – teraz tworzymy
nowe postaci i zachowujemy ich postęp.

## Co się zapisuje

- Dane konta, stała tożsamość postaci, nick i profesja.
- Poziom, EXP, zasoby, statystyki, punkty, ekwipunek, torby i złoto.
- Aktualna mapa, pozycja i czas rekonwalescencji po śmierci.
- Automatycznie co 5 sekund, po zmianie mapy, zmianie stanu walki,
  przy wylogowaniu/rozłączeniu i normalnym zamknięciu serwera.
- Aktywny pojedynek jest przerywany przy rozłączeniu; HP i porażki
  nie są w ten sposób cofane.

Baza: data/ardea.sqlite (z możliwymi plikami SQLite -wal i -shm).
Baza nie jest częścią ZIP i powstanie automatycznie przy uruchomieniu.
Cały folder data/ jest ignorowany przez Git i blokowany przez Vite.
Nie usuwaj go – usunięcie bazy spowoduje utratę kont i postaci!
Aby wykonać kopię, zatrzymaj serwer i skopiuj folder data w bezpieczne miejsce,
poza GitHubem. GitHub służy wyłącznie do backupu kodu.

## Test ręczny

1. Załóż konto, pokonaj wilka, zakończ walkę – sprawdź EXP.
2. Przejdź do mapy 2 i wyloguj się.
3. Zaloguj się na to samo konto: sprawdź mapę, pozycję i EXP.
4. Zatrzymaj serwer; uruchom ponownie i zaloguj się jeszcze raz.
5. Załóż drugie konto i zweryfikuj multiplayer.
6. Sprawdź, czy offline bez parametru multiplayer=1 działa jak wcześniej.

Wyniki automatyczne: 35/35 testów multiplayera, build poprawny.
Testy walki offline 75/76 (brak public/assets/combat/lesna-polana.png
w kopii samego kodu). Rzeczywiste mapy i grafiki nie były dostępne do
testu wizualnego.

Nadal jest to lokalny serwer developerski, nie wystawiać do internetu.
Hasła przekazywane są przez lokalne WebSocket; na dysku są solone skróty
scrypt. Wdrożenie publiczne wymaga HTTPS/WSS i dodatkowych zabezpieczeń.
Tryb online: ekwipunek i umiejętności pozostają tylko do podglądu; ich
obsługa po stronie serwera to kolejny etap. Czat i respawny świata nadal
są w RAM, nie w bazie.
