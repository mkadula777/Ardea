# Ardea – etap 9C: drużynowe PvP i rekonwalescencja

Nakładka do działającego etapu 9B (protokół 13). Protokół 14 wymaga
restartu serwera i klienta. ZIP nie zawiera bazy kont, map, public/ ani
node_modules. Nie usuwaj istniejących plików poza potwierdzeniem nadpisania.

## Drużynowe PvP
- Wspólny silnik GroupFight, 1v1, grupa kontra solo i grupa kontra grupa
  do 6 na 6. Obie strony mają własną perspektywę i swój zegar tur 10 s.
- Inicjacja X lub opcja Atakuj w menu postaci. Przeciwnik musi być blisko
  (76 px) i bez ściany. Na mapie zielonej atak zawsze zabroniony; na żółtej
  potrzebna zgoda atakującego i atakowanego, nie zgoda każdego członka;
  na czerwonej zgoda zbędna.
- Automatycznie dołączają żywi, niezajęci, obecni na tej samej mapie
  członkowie obu drużyn w promieniu 30 kafelków od miejsca ataku, tak jak
  roboczy dystans w grupowym PvE. Skład zostaje zamrożony. Bez późniejszego
  dołączania i bez atakowania własnej drużyny.
- Zasoby, wybór celów, warunki umiejętności i kolejka sprawdzane przez serwer.
  Sojusznicy widzą swoje zasoby, przeciwnicy tylko procent HP. Każdy klient
  widzi siebie po lewej jako player niezależnie od strony/pozycji w drużynie.
- Brak szybkiej walki PvP i automatu dowódcy. Indywidualne auto po 3 kolejnych
  timeoutach; żadnego hurtowego zakończenia. PvE 8 s, jego szybka walka
  i grupowe auto pozostają bez zmian.
- Brak nagród PvP na tym etapie; punkty chwały z zabezpieczeniem przed
  farmieniem to kolejny etap. Aktywna kolejka walki nie przetrwa pełnego
  restartu serwera, relog przy działającym procesie jej nie kasuje.

## Śmierć i rekonwalescencja online
- Natychmiast po utracie całego HP postać jest przenoszona na bezpieczną
  mapę 001 (obecny jedyny stały bezpieczny punkt). Dotyczy PvP, PvE solo
  i grupowego PvE, również gdy reszta drużyny nadal walczy.
- Pierwsze 30 s: nieprzytomność. W świecie postać leży (obrócony obecny
  sprite jako tymczasowy wygląd, bez jeszcze dedykowanej grafiki),
  jej nick pokazuje Nieprzytomny. Brak ruchu i normalnych operacji EQ.
  Z małego wyjątku korzysta kolejka łupów: wolno zwolnić miejsce na łup.
- Po 30 s pełne HP/mana/energia, można chodzić po osadzie, korzystać z
  czatu, EQ i rozwijać postać. Licznik przy dolnej krawędzi okna gry
  pokazuje pozostały zakaz wyjścia.
- Przez resztę rekonwalescencji zablokowane są przejścia do innych map
  i rozpoczynanie walk (również PvE). Pełny czas liczony od śmierci.
  PvP pozostaje 3/5/7/10 min w zależności od poziomu; dotychczasowe
  PvE 1/2/3 min bez zmian. Nie dodano jeszcze handlu/aukcji, ale stan
  po przebudzeniu pozwala na przyszłe operacje w bezpiecznym mieście.
- Poległa jednostka w drużynowej bitwie pozostaje poległą kopią na arenie,
  mimo że właściwy gracz wrócił do świata. Uczestnik PvP może zamknąć okno
  po własnej śmierci, a reszta walczy dalej. Jeżeli nie kliknie Z, okno
  zamknie się przy przebudzeniu. Poległy uczestnik PvE może chodzić przed
  końcem bitwy, zachowuje prawo do dotychczasowej nagrody i głosowania.
  Okno łupów może wrócić po rozstrzygnięciu.
- Oba zegary zapisane w SQLite. Relog lub restart nie zeruje odliczania.
- Nowe kolory lokacji i kółeczka: żywszy zielony #47df62 i czerwony #ef4a49.
  Zmieniono online; demonstracyjna lokalna walka offline zachowuje stary
  system odpoczynku do czasu jej osobnego ujednolicenia.

## Instalacja
Zatrzymaj oba PowerShelle przez Ctrl+C. Wypakuj archiwum do głównego
katalogu projektu, potwierdź nadpisanie. Następnie:

PowerShell 1:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run test:pvp
npm.cmd run server:mp
```

PowerShell 2:
```powershell
cd "$env:USERPROFILE\Desktop\MargonemProjekt"
npm.cmd run dev -- --force
```

Otwórz http://localhost:5173/?multiplayer=1 i Ctrl+F5 we wszystkich oknach.

## Testy manualne
1. Obejrzyj kolor kółeczka i nazwy: zielona 001, czerwona 002 w nocy.
2. Na dwóch kontach, bez drużyny: pojedynek jak w 9B. Po śmiertelnym ciosie
   przegrany znika z mapy 002 natychmiast, nie dopiero po Z.
3. Na przegranym naciśnij Z. Widzisz postać nieprzytomną na zielonej mapie
   i licznik 30 s. Nie da się chodzić. Po 30 s odzyskujesz HP i ruch,
   ale nie możesz wyjść z mapy, aż zniknie licznik. Po pełnych 3 min na
   niskim poziomie przejście powinno być ponownie dostępne.
4. Jeżeli masz 3 konta (3 różne konta, nie ta sama postać): zrób grupę
   2 graczy, trzeci solo. Na mapie 002 zaatakuj przeciwnika obok grupy.
   Wszyscy trzej powinni zobaczyć wspólną walkę. Przy czwartym koncie
   zrób 2v2. Przesuń jednego członka bardzo daleko, spróbuj podejść po
   starcie walki – nie może już dołączyć.
5. Na żółtej mapie zgoda tylko na kontach inicjujących (obaj pozostali
   bez zgody) – wszystkie pobliskie osoby w obu grupach powinny wesprzeć
   swoich członków. Aby sprawdzić żółtą wieczorem, można zatrzymać serwer:
```powershell
$env:ARDEA_TEST_ZONE_TIME="2027-01-01T12:00:00+01:00"
npm.cmd run server:mp
```
   Po sprawdzeniu zatrzymaj serwer, usuń zmienną testową i uruchom normalnie.
```powershell
Remove-Item Env:ARDEA_TEST_ZONE_TIME -ErrorAction SilentlyContinue
npm.cmd run server:mp
```
6. Sprawdź PvE solo oraz grupowe z wilkiem: 8 s na turę, auto, EXP i łup;
   w przypadku śmierci nowa rekonwalescencja.

## Weryfikacja
28/28 testów PvP, 230/231 pełnego zestawu. W tym prawdziwy WebSocket czterech
klientów (2v2, prywatne migawki, polegnięcie w środku bitwy), 6v6 na serwerze,
zapis nieprzytomności i rekonwalescencji po restarcie i dotychczasowe PvE,
grupy i łupy. Jedyny niezaliczony test dotyczy braku lokalnej grafiki
public/assets/combat/lesna-polana.png w roboczej kopii. Vite build działa.
Wygląd leżącego sprite'a i HUD-u należy sprawdzić w pełnej grze.
