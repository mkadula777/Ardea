# Ardea – krótka historia czatu

Nakładka na działający multiplayer – etap 2.
Serwer pamięta ostatnie 10 minut: maksymalnie 200 wiadomości Ogólnych i
200 Lokalnych na każdą mapę. Przy dołączeniu, odświeżeniu i zmianie mapy
klient dostaje historię Ogólną i Lokalną tylko swojej mapy.
Wpisy mają czas wysłania; stare wpisy automatycznie wygasają.
Nie zapisujemy na dysku; restart serwera czyści historię.
Tryb offline pozostaje bez zmian.
Protokół 3 – zatrzymaj i uruchom ponownie oba terminale.

1. Zatrzymaj Vite i serwer (Ctrl+C w obu oknach).
2. Wypakuj pliki ZIP do folderu projektu z nadpisaniem.
3. Terminal 1: npm.cmd run test:multiplayer; następnie npm.cmd run server:mp.
4. Terminal 2: npm.cmd run dev.
5. Otwórz adres Local z Vite, dodając /?multiplayer=1.
6. Napisz na Lokalnym, będąc na mapie 1, gdy drugi gracz jest na mapie 2.
   Drugi gracz powinien otrzymać wiadomość dopiero po wejściu na mapę 1.
   Po powrocie na mapę 2 historia mapy 1 nie może się wyświetlać.
   Po odświeżeniu strony aktualna historia nadal jest dostępna.
