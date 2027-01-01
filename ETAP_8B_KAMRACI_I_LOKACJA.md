# Ardea – poprawki etapu 8 (protokół 11)
Paczka nakładana na aktualny projekt z etapu 8. Zatrzymaj Vite i serwer multiplayer, rozpakuj w głównym folderze gry, podmień wskazane pliki. Nie usuwaj istniejących danych, bazy SQLite ani public.
 
## Zmiany
- Stałe okno kontaktów, około 6–7 wierszy w normalnej rozdzielczości. Lista przewijana, nagłówek i pole nicku pozostają na miejscu.
- Kamraci: wpisanie nicku (bez rozróżniania wielkości liter) lub kliknięcie gracza wysyła zaproszenie online na dowolną mapę. Akceptacja TAK dodaje kontakty wzajemnie. NIE lub brak reakcji po 30 sekundach nie tworzy kontaktu. Nie da się wysłać drugiego zaproszenia do tej samej osoby w ciągu 30 s. Nie ma jeszcze zaproszeń do kamratów offline.
- Wrogowie: natychmiastowe, jednostronne oznaczenie dowolnej istniejącej postaci, także offline, po nicku. Przeniesienie kamrata do wrogów/ usunięcie kamrata rozwiązuje wzajemną znajomość. Wrogowie nie są automatycznie blokowani w innych mechanikach.
- Stare jednostronne kontakty zachowane jako „Wymaga zgody”, bez dostępu do kordów, poświaty ani uprawnień wynikających ze znajomości. Można wysłać zaproszenie przyciskiem „Zaproś”.
- Zgoda na dołączenie do grupy pozostaje obowiązkowa; zachowujemy dotychczasowe ograniczenie do wspólnej mapy.
- Większy pasek mapy i współrzędnych: 40 zamiast 30 px, font Georgia + czytelne kordy. Lista drużyny kotwiczy się poniżej paska.
 
## Uruchomienie (PowerShell)
W dwóch odrębnych konsolach: npm.cmd run server:mp oraz npm.cmd run dev. Użyj http://localhost:5173/?multiplayer=1 i Ctrl+F5 w obu oknach.
 
## Test
1. Otwórz kamratów, wpisz nick drugiej zalogowanej postaci (może być na innej mapie). Przed akceptacją nie ma nowej relacji. Odrzuć i sprawdź, że relacja nie powstała. Po upływie 30 s spróbuj ponownie, zaakceptuj.
2. Obie listy powinny pokazywać kontakt i aktualną lokację. Zaproś do grupy, będąc na tej samej mapie – musi być odrębne potwierdzenie.
3. Przejdź do Wrogów i wpisz nick, także postaci offline. Znajomość, jeśli istniała, zostaje rozwiązana; czerwona aura jednostronna.
4. Sprawdź przewijanie, wpisywanie nicku bez poruszania postacią oraz większy pasek mapy.
 
## Weryfikacja
47/47 testów drużyn, kontaktów i łupów oraz 38/38 dostępnych testów logiki multiplayer. 14 testów WebSocket pozostaje do uruchomienia w środowisku użytkownika (w kopii roboczej brak ws). Weryfikacja wizualna wymaga pełnej gry i jej plików public.
