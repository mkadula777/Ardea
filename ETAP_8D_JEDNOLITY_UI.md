# Ardea – etap 8d, uproszczenie interfejsu
Paczka nakładkowa do etapu 8c. Rozpakuj do katalogu projektu i potwierdź nadpisanie. Nie zmieniono serwera, protokołu, bazy postaci, map ani mechaniki.

- Jedna cienka rama gry, jedna linia oddzielająca panel od mapy.
- Jednolite tło lewego panelu bez dodatkowej obwódki; nick, profesja i złoto na tle panelu, bez osobnych ramek.
- Statystyki z cienką linią pod klikalnym nagłówkiem. Rozwinięcie statystyk nadal dostępne.
- Prosta siatka torby, nieco łagodniejsze obrysy pustych slotów EQ; aktywne obrysy rzadkości i kolory przedmiotów zachowane.
- Czat bez osobnej ramy: kanały z kolorami i podkreśleniem aktywnego kanału, wspólne tło rozmowy, pole wpisywania oraz czerwony przycisk wylogowania.
- Zwykłe okna (zadania, ustawienia, NPC, kamraci, drużyna, minimapa, umiejętności, logowanie) z pojedynczą ramą, bez dodatkowych ozdobnych insetów. Specjalne efekty łupów pozostawiono.
- Dotychczasowy układ, skala i motywy bez zmian.

Po wypakowaniu wystarczy Ctrl+F5 w obu oknach. Ewentualnie uruchom ponownie wyłącznie Vite:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run dev -- --force
```
Serwer multiplayer może pozostać uruchomiony (protokół 11).
Testy party/loot/combat: 146 z 147, brakujący test wymaga lokalnej grafiki tła leśnej polany. Wymagana ocena faktycznego wyglądu w przeglądarce użytkownika. Nie wykonuj backupu/commita przed testem.
