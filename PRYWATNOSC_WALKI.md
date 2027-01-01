ARDEA – prywatność statystyk walki

Wypakuj do głównego katalogu projektu (obok package.json), zgódź się na podmianę.
Zatrzymaj poprzednie instancje Vite i serwera multiplayer (Ctrl+C), uruchom obie ponownie.
Aby prywatność działała, nowy kod musi działać także na serwerze.

- Wróg: wyłącznie procent HP na pasku i w podglądzie, nazwa, poziom,
  informacja o dostępności celu i status pokonania; bez dokładnego HP, many,
  energii, statystyk bojowych i ekwipunku.
- Sojusznik: bieżące/maksymalne HP, mana, energia, jeśli występują.
- Własna postać: pełny podgląd swoich statystyk.
- Szare sylwetki poległych oraz aury celów zachowane.
- Serwer online wysyła ograniczoną projekcję uczestnika i mapy.
  Publiczny pasek ma rozdzielczość 1% (żywy 1–100%, martwy 0%).
- Log walki pozostaje czytelny i pokazuje przebieg faktycznych ataków.
  Na podstawie przebiegu zawsze można próbować oszacować statystyki.
- Obecny multiplayer obsługuje PvE 1v1; przy przyszłym online PvP/grupach
  należy budować osobne migawki dla odbiorcy. Projekcja aktora jest już
  zależna od relacji z odbiorcą; test 6v6 pozostaje lokalny.
- Brak zmian w bazie, kontach, zasobach graficznych ani zasadach obrażeń.

Test lokalny:
http://localhost:5173/?testLvl=25&testMob=1&testGroup=6&testAllies=6&testMelee=1
Test online:
http://localhost:5173/?multiplayer=1

Weryfikacja: 44/44 testy multiplayer, 95/96 testów walki (brak lokalnego
pliku grafiki lesna-polana.png w kopii testowej; test nie dotyczy tej poprawki).
