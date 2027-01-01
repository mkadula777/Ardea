# Ardea – etap 6: drużyny i rozwój postaci online

Paczka aktualizacyjna przygotowana na podstawie commita `58025329cec6fa012973095ee3b217235fe0d4ae`.
Rozpakuj do katalogu projektu (obok package.json), nadpisując wskazane pliki. Zatrzymaj wcześniej Vite i serwer multiplayer (Ctrl+C w obu oknach). Paczka nie zawiera map, zasobów graficznych ani bazy SQLite – zachowaj swoje dotychczasowe pliki.

## Uruchomienie i testowanie
W PowerShell:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run test:party
npm.cmd run test:multiplayer
npm.cmd run test:loot
npm.cmd run test:combat
npm.cmd run build
```
Serwer i klient w dwóch osobnych oknach:
```powershell
npm.cmd run server:mp
```
```powershell
npm.cmd run dev
```
Otwórz adres Vite z dopiskiem `/?multiplayer=1`, np. http://localhost:5173/?multiplayer=1 . Użyj dwóch różnych kont w dwóch oknach.

1. Kliknij „Drużyna” nad czatem. Lider zaprasza drugą postać z tej samej mapy; druga akceptuje zaproszenie.
2. Napisz wiadomość na kanale „Grupa” – osoba spoza grupy nie powinna widzieć tej wiadomości.
3. Podejdźcie do wilka. Atak jednej osoby uruchamia walkę dla obu, a spóźniona postać nie może dołączyć. Skład zostaje ustalony przy rozpoczęciu walki.
4. Walczcie ręcznie (8 sekund na własną turę). Lider może włączyć „AUTO DRUŻYNY”; każdy gracz może osobno wrócić do sterowania ręcznego. Po trzech osobistych pominiętych turach włącza się auto tylko tej postaci.
5. Po walce sprawdźcie EXP, zamknijcie okno walki i przetestujcie ponowny atak. Przy dostępnych punktach sprawdźcie panel umiejętności, zmianę zestawu i rozdanie statystyk; wylogowanie i ponowne logowanie powinno zachować zmiany.
6. Głosowanie o łupy jest testowane przez test:party z kontrolowanymi pulami; obecny wilk nie musi dawać żadnego łupu. Nie dodano nowych bossów ani nie zmieniono tabel dropu.

## Ustalenia i wartości robocze
- Drużyny do 6 graczy, zaproszenia ważne 30 sekund, czat grupowy prywatny.
- Zasięg uczestnictwa: na tej samej mapie maksymalnie 30 kafelków od potwora (wartość robocza, do dostrojenia).
- Jeśli przy potworze nie ma lidera, inicjator może włączyć auto drużyny w tej walce.
- Użyto obecnego silnika formacji i walki, bez zastępowania go nowym.
- EXP grupowy: równy podział, pomniejszony o 9% na każdy poziom rozbieżności drużyny, ponad 10 poziomów rozbieżności – zero EXP. To robocza propozycja balansu, nie ostateczny wzór.
- Łupy grupowe: dotychczasowe losowania, głosowanie, ograniczenie +10 poziomów w stosunku do danego potwora. Bez zmian w tabelach potworów.
- PvE ma 8 s, PvP pozostaje do wdrożenia (10 s w przyszłości).
- Stan postaci, nagrody i rozwój zapisuje serwer; aktywne drużyny i walki są w pamięci serwera, nie przetrwają restartu. Rozłączenie w trakcie działania serwera nie przerywa wspólnej walki.
- To nadal lokalny serwer testowy, nie publiczny serwer produkcyjny. Questy pozostają lokalne.
- Protokół multiplayer ma teraz wersję 8: użyj nowych plików po obu stronach.

## Weryfikacja przygotowawcza
Testy modelu drużyn, łupów, rozwoju, SQLite i klienckiego modelu widoku wykonano w środowisku roboczym. Brak dostępnego pakietu ws i Vite oraz ignorowanych w Git zasobów map/grafik uniemożliwia pełny test WebSocket, build i test wizualny. Test walki wymagający lesna-polana.png potrzebuje oryginalnego zasobu z lokalnego projektu. Po aktualizacji uruchom wszystkie testy na swoim komputerze przed zrobieniem backupu.
