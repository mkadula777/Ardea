# Ardea – etap 8c: styl interfejsu i poprawki

Paczka nakładkowa do etapu 8b (Kamraci i lokacja). Wypakuj jej zawartość do głównego katalogu projektu i potwierdź nadpisanie. Nie usuwa map, public/, bazy SQLite ani kont. Nie zmieniaj ręcznie kodowania plików. Pliki źródłowe są zapisane w UTF-8. Serwer `server/index.js` zawiera również poprawkę zapobiegającą awarii przy powiadomieniach kamratów. Wersja protokołu pozostaje 11.

## Co się zmieniło
- Mapa świata, minimapa, znajomi, klan, umiejętności, drużyna, zadania, ustawienia – w tej kolejności; mapa świata na wysokości lokacji.
- Portrety członków drużyny, tak jak w kamratach. Aktualnie wszystkie postacie używają bazowego arkusza hero; widok przyjmuje dane wyglądu z serwera.
- Większy niebieski/czerwony kontur sylwetki na mapie, bez pulsowania; neutralni bez aury. Aury walki bez zmiany.
- Nazwa profesji wyśrodkowana, bez ikonek.
- Klasyczny motyw w odcieniach starego złota i ciemnego drewna, obłe narożniki, subtelne wewnętrzne ramy i cieniowanie. Inne motywy zachowano, zmieniła się geometria. Poprawione ramki panelu postaci, czatu, torby, okien grupy/kamratów, minimapy, mapy, umiejętności, zadań, ustawień, NPC, walki, łupów i logowania. Nie zmieniono mechaniki.
- Prawidłowe komunikaty z polskimi znakami.

## Uruchomienie
Zatrzymaj poprzedni serwer i Vite przez Ctrl+C w obu PowerShellach. Wypakuj paczkę do C:\Users\User\Desktop\MargonemProjekt.

W pierwszym PowerShellu:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run server:mp
```
W drugim:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run dev -- --force
```
Otwórz http://localhost:5173/?multiplayer=1 i zrób Ctrl+F5 w obu oknach.

## Testy
```powershell
npm.cmd run test:party
npm.cmd run test:multiplayer
npm.cmd run test:loot
npm.cmd run test:combat
```

W środowisku roboczym: 146 z 147 testów party/loot/combat przechodzi; pozostały wymaga lokalnej grafiki public/assets/combat/lesna-polana.png, której w kopii kodu nie ma. Kompilacja Vite przeszła. Testy WebSocket wymagają zainstalowanego ws (w lokalnym projekcie już jest); tutaj nie były uruchomione. Nie sprawdzono renderingu całej gry w przeglądarce – wymagany test na Twoim komputerze.

Sprawdź: zaproszenie po nicku i akceptację, wiadomości zwrotne z polskimi znakami, prywatny czat, odznaczenie/włączanie relacji, aury na mapie, portret w grupie, przesuwanie i przypinanie minimapy/grupy, okno questowe i skalowanie UI, walkę i łup. Domyślny nowy motyw to Klasyczny; w istniejącym profilu pozostaje zapisany motyw. Możesz wybrać Klasyczny w ustawieniach, by obejrzeć nową kolorystykę.
Nie wykonuj commita/push przed zakończeniem testów.
