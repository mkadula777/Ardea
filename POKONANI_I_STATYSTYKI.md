# Ardea – pokonani i podgląd statystyk

Nakładka na poprzednią poprawkę aury. Nie zmienia mechaniki ani formacji.
Pokonany pozostaje na swoim miejscu jako przygaszona szara sylwetka,
z zachowaną alfą wszystkich pikseli, bez aury i możliwości atakowania.
Nick, poziom i puste HP zachowują czytelność. Jeśli Canvas nie może
utworzyć klatki szarej, bezpiecznie przygaszamy kolor bez silnego zanikania.

Podgląd po najechaniu działa dla żywych i pokonanych: nick, poziom,
HP, mana/energia (jeśli występuje), zasięg bazowych obrażeń fizycznych
i magicznych, pancerze, SA, unik, blok, szanse krytyków i trucizna.
W walkach grupowych pokazuje też linię formacji, a poległy ma oznaczenie
„Pokonany”. Podpowiedź umieszczana jest w miarę możliwości z boku formacji.

Serwer publikuje wyłącznie statystyki bojowe uczestników bieżącej walki.
Klient nie oblicza ich samodzielnie ani nie zmienia statystyk serwera.
Nie ma zmiany protokołu poleceń, kont, EQ, map i grafik.

Po rozpakowaniu do MargonemProjekt zrestartuj Vite i server:mp.
Test: http://localhost:5173/?testLvl=25&testMob=1&testGroup=6&testAllies=6&testMelee=1
