# Ardea – multiplayer, etap 2

Baza: commit e0386fb64d832ec9e81df7d2264521c31ad92871.
To zmiany nakładane na działający projekt, nie pełna kopia gry.
Nie nadpisują map, grafik i zależności.

## Uruchomienie lokalne (Windows PowerShell)

Zatrzymaj poprzedni Vite i serwer WebSocket (Ctrl+C w obu oknach).
Rozpakuj ZIP do folderu projektu z nadpisaniem wskazanych plików.
W pierwszym terminalu:

    cd "$env:USERPROFILE\Desktop\MargonemProjekt"
    npm.cmd run test:multiplayer
    npm.cmd run server:mp

W drugim terminalu:

    cd "$env:USERPROFILE\Desktop\MargonemProjekt"
    npm.cmd run dev

Otwórz dwa okna przeglądarki pod adresem:
http://127.0.0.1:5173/?multiplayer=1

Wersja protokołu 2 wymaga ponownego uruchomienia obu procesów.
Serwer wymaga oryginalnych map w:
- public/maps/mapa1/mapka001-phaser.json
- public/maps/mapa2/mapa2.tmj

## Test ręczny

1. Dwie postacie widzą tego samego wilka. Kliknięcie powoduje podejście
   i testowe pokonanie (bez okna walki, EXP ani łupów).
2. Oba okna pokazują zniknięcie wilka; po 60 s wilk wraca.
3. Jedną postacią wejdź w dolne drzwi mapy 1. Druga zostaje na mapie 1.
   Czat lokalny i lista widocznych graczy są ograniczone do mapy.
4. Wróć przez górne drzwi mapy 2. Stan wilka nie resetuje się.
5. Bez parametru multiplayer=1 gra nadal uruchamia się lokalnie.

Serwer przechowuje potwory, kolizje, czas respawnu oraz pozycje i lokacje
graczy w pamięci RAM. Po restarcie cały stan testowy jest odtwarzany od zera.
Testowy komunikat testMonster nie jest docelową walką. Kontrolowana przez
serwer walka, nagrody, konta i trwały zapis są następnymi etapami.
Nie udostępniać tego serwera publicznie.
