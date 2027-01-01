# Ardea — dopracowanie łupów i zatwierdzenie podziału

Rozpakuj ZIP do głównego folderu projektu (obok package.json), zaakceptuj podmianę plików. Paczka jest aktualizacją poprzedniej wersji okna łupów. Nie zastępuje map, grafik, konfiguracji ani bazy kont.

## Zmiany
- Unikat: dotychczasowe zielone tło i statyczna poświata.
- Epik: delikatna pulsująca fioletowa poświata na zewnątrz.
- Legenda: złoty gradient, podwójna ramka, jasna nazwa przedmiotu, krótki miękki rozbłysk i wyraźniejsza pulsująca poświata. Animacje nie zmieniają rozmiaru okna, tekstu ani jasności całego tła. Ustawienie systemowe ograniczenia animacji działa.
- Władca i Widmo: osobny wybór każdego łupu; klik ponownie cofa decyzję, inny przycisk zmienia ją. Zatwierdzenie blokuje wybór danego gracza. Wszyscy zatwierdzili — losowanie od razu; w pozostałych przypadkach po 20 sekundach od rozpoczęcia. Brak odpowiedzi = CHCĘ. Wszyscy NIE CHCĘ = losuj spośród wszystkich uprawnionych.
- Autozamykanie zwykłych i unikatowych łupów nadal zależy od ustawienia gry.

## Uruchomienie
Zatrzymaj poprzednie instancje Ctrl+C. W pierwszym PowerShellu:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run server:mp
```
W drugim:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run dev
```

## Podgląd deweloperski
- http://localhost:5173/?testLoot=legendary&testLootPreview=1
- http://localhost:5173/?testLoot=epic&testLootPreview=1
- http://localhost:5173/?testLoot=all&testLootPreview=1&testRank=lord&testLootTeam=6

Jeżeli Vite wybierze 5174, użyj tego portu. W trzecim linku pozostali uczestnicy są symulowani i zatwierdzają swoje wybory, więc zatwierdzenie użytkownika kończy losowanie przed terminem. Bez zatwierdzenia podział następuje po 20 sekundach. Głosowanie grupowe jest przygotowane w modelu wspólnym i lokalnym UI, ale nie jest jeszcze połączone z sesjami rzeczywistych drużyn online. Dotychczasowy PvE online solo pozostał bez zmian.

## Testy
npm.cmd run test:loot — 12/12
npm.cmd run test:multiplayer — 49/49
npm.cmd run build — OK (ostrzeżenie rozmiaru bundla jak wcześniej)
npm.cmd run test:combat — 96/97; w kopii roboczej brak pliku public/assets/combat/lesna-polana.png, którego ta poprawka nie modyfikuje.
Efekty graficzne wymagają sprawdzenia w przeglądarce na komputerze z pełnymi assetami.
