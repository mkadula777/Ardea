# Ardea – kosmetyka nieprzytomności
Nakładka na etap 9C z poprawką tur (protokół 15, bez zmiany protokołu).

- Trzy małe złote gwiazdki poruszają się nad głową leżącej postaci na mapie.
- Jedynie własny obszar gry (mapa albo arena) przyciemnia się podczas
  nieprzytomności, z subtelnym płynnym przejściem. Lewy panel, czat i HUD
  pozostają czytelne. Licznik jest widoczny także na podsumowaniu walki.
- Po zakończeniu 30 s przygaszenie ustępuje, gwiazdki znikają.
- Nie zmieniono żadnej reguły serwera, kont, map, ekwipunku ani czasu leczenia.

Rozpakuj do katalogu projektu. Wymaga poprzedniej nakładki poprawki tur.
Odśwież strony Ctrl+F5. Uruchomienie, jeśli oba procesy zostały zatrzymane:
PowerShell 1: npm.cmd run server:mp
PowerShell 2: npm.cmd run dev -- --force
Adres http://localhost:5173/?multiplayer=1

Testy PvP: 34/34. Wygląd na docelowym laptopie do sprawdzenia w grze.
