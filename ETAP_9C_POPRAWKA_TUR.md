# Ardea – poprawka synchronizacji tur PvP (9C, protokół 15)

Nakładka na już zainstalowany etap 9C (protokół 14). Zachowuje konta, SQLite,
mapy, przedmioty i grafikę. Rozpakuj zawartość ZIP bezpośrednio do katalogu
projektu, zastępując pliki. Przed podmianą zatrzymaj oba procesy.

## Zmiany
- Ruch wysłany w trakcie 350 ms przerwy po poprzedniej akcji nie przepada:
  serwer przyjmuje go na bieżącą turę i wykonuje dokładnie raz po przerwie.
- Potwierdzenie ruchu oraz blokada powtarzanego kliknięcia do nowego stanu.
  Na ekranie pojawia się „Ruch przyjęty…”; przy końcu lokalnego odliczania
  „Oczekiwanie na serwer…”. Klient nie rozstrzyga terminu ruchu w PvP.
- Zegar online korzysta z performance.now(), a nie z zegara animacji Phaser.
- Mniej zbędnych aktualizacji: migawka świata w trakcie PvP nie częściej
  niż co 200 ms, z wyjątkiem zmian stanu walki; prywatny wybór celu
  nie wysyła nowej wersji wszystkim graczom, ekwipunek nie jest
  rysowany ponownie gdy postać się nie zmieniła.
- Bez zmian zasad: 8 s PvE, 10 s PvP, autowalka po 3 pominiętych turach,
  formacje oraz rekonwalescencja.

## Uruchomienie (osobne PowerShelle)
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run server:mp
```
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run dev -- --force
```

Odśwież Ctrl+F5 wszystkie karty. Sprawdź potrójny test 2 na 1:
pierwszy klik zaraz po rozpoczęciu własnej tury, kilka następujących
po sobie ruchów na każdej postaci, jedna świadomie pominięta tura
i dalsza walka po śmierci jednego uczestnika.

Testy: npm.cmd run test:pvp – 32/32, w tym 18 szybkich ruchów w 2v1
oraz 9 ruchów przez trzy rzeczywiste połączenia WebSocket.
Kompilacja Vite OK. W środowisku roboczym test grafiki polany nie może
się wykonać z powodu braku pliku public/assets/combat/lesna-polana.png;
nakładka nie zmienia grafiki. Płynność na docelowym laptopie wymaga
ponownego testu w przeglądarce.
