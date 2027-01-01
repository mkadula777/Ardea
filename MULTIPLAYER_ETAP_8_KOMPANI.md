# Ardea – etap 8: kontakty i ruchome panele
## Instalacja
1. Zatrzymaj Vite i serwer multiplayer (Ctrl+C w obu oknach PowerShell).
2. Rozpakuj paczkę do głównego katalogu projektu (obok package.json), ze zgodą na podmianę plików. Nie usuwaj istniejących plików, public ani bazy SQLite. Paczka zawiera także ostatnie poprawki minimapy, lokacji i profesji z etapu 7.
3. Uruchom testy: npm.cmd run test:party, npm.cmd run test:loot, npm.cmd run test:multiplayer, npm.cmd run test:combat.
4. W osobnych oknach uruchom npm.cmd run server:mp oraz npm.cmd run dev. Odśwież obie przeglądarki Ctrl+F5. Protokół 10 wymaga zgodnych wersji klienta i serwera.
## Test w dwóch lub trzech oknach
- Otwórz minimapę, odepnij pinezką i przesuń za nagłówek. Przypnij ponownie. Sprawdź zmianę wielkości okna i odświeżenie.
- Otwórz drużynę, wykonaj to samo z nagłówkiem. Ustawienia położenia zachowują się w tej przeglądarce.
- Kliknij drugą postać i dodaj ją do kompanów. Jest niebieska aura tylko dla Ciebie. Kliknij kafelek znajomych: sprite, nick, online, mapa i współrzędne.
- Przejdź drugą postacią na inną mapę, sprawdź kordy i spróbuj wiadomości prywatnej z ikonki koperty. Odbiorca może odpowiedzieć, klikając nick w wiadomości. Czat Prywatny jest żółty. Trzeci gracz nie otrzymuje tych wiadomości.
- Wróć na tę samą mapę i użyj ikony drużyny. Obecne zasady zaproszeń pozostają bez zmian, w tym 30 s i prywatność.
- Zmień kompana na wroga w menu postaci. Aura zmienia się na czerwoną tylko w Twoim widoku. Wrogowie nie mają udostępnianej lokacji. Usunięcie oznaczenia przywraca neutralny wygląd.
- Wyloguj drugą postać, sprawdź Offline bez kordów. Wyloguj i zaloguj pierwszą: listy kontaktów pozostają zapisane.
## Obecne granice
- Aktualny sprite wszystkich postaci to hero (brak osobnego systemu outfitów); portret używa jego właściwej klatki.
- Oznaczenia jednostronne, bez automatycznych zmian PvP. Lokacja kompana dostępna online; brak śledzenia offline.
- Prywatne wiadomości dla zalogowanych postaci, historia w RAM maks. 10 min/200 wiadomości na postać, nie ma skrzynki offline.
- Lokalnie 43/43 testy drużyny i łupów, 38/38 testy logiki MP; 14 sieciowych do sprawdzenia na komputerze z ws. Testy walki: 97/98, brak lokalnego pliku graficznego lesna-polana.png w kopii bez public. Nie zmieniano tej grafiki w aktualizacji.
