# Ardea – etap 7: interfejs, zaproszenia, szybka walka

Nakładka na przetestowany multiplayer etapu 6. Zawiera również poprawkę przycisku AUTO DRUŻYNY. Nie zawiera map, zasobów public ani bazy SQLite. Zachowuje dotychczasowe EXP, drop i czas tur PvE 8 s. Protokół klienta/serwera 9 – zamknij wszystkie wcześniejsze procesy Vite i serwera przed podmianą.

## Testy na Windows (PowerShell w katalogu MargonemProjekt)

```powershell
npm.cmd run test:party
npm.cmd run test:multiplayer
npm.cmd run test:loot
npm.cmd run test:combat
npm.cmd run build
```

Oczekiwane liczby: party 26, multiplayer 51, loot 12, combat 98. Uruchom serwer oraz Vite w osobnych terminalach (npm.cmd run server:mp / npm.cmd run dev). Otwórz dwa okna z ?multiplayer=1 i dwoma osobnymi kontami. Nie wykonuj commita przed przejściem testów i oceną wyglądu.

## Test ręczny
1. Osiem ikon po lewej od mapy: 54x54 px, odstęp 5 px; mapa i minimapa to osobne przyciski. Wypróbuj skalowanie i motywy. Klan jest jeszcze nieaktywny, zadania zachowują dotychczasowy lokalny model.
2. Czat: bez licznika ONLINE i bez starego przycisku drużyny, większa historia, czerwone wylogowanie na dole. Kolory dla wszystkich kanałów; prywatny i klanowy nadal nie mają transportu. Każdy widzi własny nick wyróżniony w swojej historii.
3. Kliknij drugą postać, użyj „Zaproś do grupy” lub podejdź i naciśnij G. Zaproszenie na środku mapy ma jasny nick, zielone/czerwone przyciski i licznik 30 s. Można je odrzucić, a następne od tego samego gracza nie przejdzie przed upływem 30 s. Przetestuj przyjęcie, rozwinięcie i zwinięcie grupy, usunięcie/opuszczenie.
4. Ustawienia: kliknij „Zaproszenia” aby przełączać wszyscy / znajomi / zablokowane. Ustaw „tylko znajomi” na jednym koncie; z drugiego nie powinno nadejść zaproszenie. Dodaj drugie konto do własnych znajomych z menu gracza; następne zaproszenie powinno dotrzeć. Sprawdź zapis po wylogowaniu. Na tym etapie jest to osobista lista kontaktów z dodawaniem/usuwaniem, bez osobnego wzajemnego zaproszenia znajomych. Domyślne ustawienie zaproszeń to od wszystkich.
5. G wysyła zaproszenia na serwerze do uprawnionych osób z tej samej mapy maksymalnie 96 px od gracza (roboczo 3 kafelki). Zaproszenie przez menu gracza jest możliwe do osoby z aktualnej mapy. Przyjmowanie nadal ogranicza maks. 6 osób.
6. Podejdź do wilka (dotychczasowe sprawdzanie odległości do 76 px i przeszkód). Kliknięcie LPM rozpoczyna turową, PPM szybką walkę bez automatycznego podchodzenia z daleka. Zobacz, czy PPM szybko pokazuje wynik, EXP i ewentualny łup.
7. S w walce przełącza własny automat. Poza walką porusza postacią. Z kończy rozliczoną walkę, nie omija łupów. Wpisywanie do czatu nie aktywuje skrótów. X pozostaje zarezerwowany dla PvP, bez akcji.
8. W grupie PPM dowódcy włącza automat wszystkim; PPM zwykłego członka tylko jemu samemu. Przycisk AUTO DRUŻYNY znajduje się pod SZYBKĄ WALKĄ tylko u dowódcy uczestniczącego w pojedynku (dotychczasowa zasada: inicjator może kierować walką, jeśli lider nie uczestniczy). Szybka walka korzysta z istniejącego AI; ograniczenie 128 akcji i 6 ms na krok serwera, dlatego złożone starcie może potrwać dłużej niż pół sekundy.
9. Zwróć uwagę na wygląd ikon – to własne, proste rysunki liniowe, bez zewnętrznych zasobów. Jest to pierwsza wersja graficzna.

## Weryfikacja
W środowisku roboczym dostępne były modelowe testy, SQLite i sprawdzanie składni. Brak zainstalowanych zależności ws/Phaser/Vite oraz ignorowanego w Git zasobu public/assets/combat/lesna-polana.png uniemożliwił pełne testy sieciowe, build i ocenę gry w przeglądarce. Ostatnie testy należy przeprowadzić lokalnie przed backupem.
