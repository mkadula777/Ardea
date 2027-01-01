# Ardea – etap 5: ekwipunek po stronie serwera

Nakładka na działający multiplayer etap 4 (konta, SQLite). Protokół 6.
Nie zmienia katalogu przedmiotów, balansu, grafik, map ani bazy SQLite.
Zachowuje obecny interfejs wyposażenia i toreb oraz tryb offline.

## Uruchomienie

Zatrzymaj oba terminale (Ctrl+C), rozpakuj ZIP do projektu z nadpisaniem.

Terminal 1:

    cd "$env:USERPROFILE\Desktop\MargonemProjekt"
    npm.cmd run test:multiplayer
    npm.cmd run server:mp

Terminal 2:

    cd "$env:USERPROFILE\Desktop\MargonemProjekt"
    npm.cmd run dev

Otwórz adres Local podany przez Vite z parametrem ?multiplayer=1.
Zaloguj się na istniejące konto. Nie usuwaj folderu data/.

## Test ręczny

- Kliknij miecz (jeśli profesja na to pozwala) i „Załóż”, sprawdź statystyki.
- Przeciągnij przedmiot do innego slotu, przenieś go do torby 2, zdejmij wyposażenie.
- Pokonaj wilka, użyj mikstury po walce; HP ma wzrosnąć, a liczba mikstur zmaleć.
- Spróbuj wyposażyć przedmiot dla innej profesji lub wymagający wyższego poziomu.
- Sprawdź, że zmiana przedmiotów w trakcie pojedynku jest zablokowana.
- Wyloguj się, zrestartuj serwer i sprawdź, czy wyposażenie, torby i HP są zachowane.
- Druga postać ma swój własny ekwipunek; jej stan nie jest zmieniany.

Każda zatwierdzona operacja zapisywana jest w bazie przed wysłaniem
potwierdzenia. Klient wysyła intencję, numer rewizji i adresy slotów,
nigdy ilości, obrażenia, statystyki czy HP. Serwer korzysta z istniejącego
InventorySystem, w tym reguł wymagań, stosów, wolnego miejsca, broni
dwuręcznej i slotu pomocniczego. Operacje poza walką; nie rozszerzamy
istniejącej listy przedmiotów. Powtórzenie starego polecenia nie wykona
drugiej operacji. Po utracie potwierdzenia klient nie ponawia go automatycznie.
Przy okazji zaokrąglono czas rekonwalescencji w pakiecie do całych ms.

Testy: 40/40 multiplayer, build poprawny; 75/76 offline (w kopii kodu
nie ma grafiki public/assets/combat/lesna-polana.png).
Rzeczywiste mapy i grafiki nie były dostępne do testu wizualnego.

Nadal nie implementujemy handlu, wyrzucania, sklepu, nauki umiejętności
i zadań online, PvP ani grup. Jest to lokalne środowisko testowe, jeszcze
nie serwer publiczny.
