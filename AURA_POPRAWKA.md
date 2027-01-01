# Poprawka widoczności aury celów

Nakładka na Ardea_formacja_i_aura_celow.zip.
Nie używa Phaser PreFX/PostFX, które na niektórych komputerach mogły
powodować znikanie podświetlonych sprite'ów. Zamiast tego generuje osobną,
kontrastową teksturę z maski alfa klatki postaci: jasny dwupikselowy kontur,
ciemny brzeg i lekkie halo. Kolor niebieski dla dostępnego, złoty dla wybranego.
Jeżeli maski nie da się utworzyć, wyświetla mocniejszą aurę eliptyczną wokół
całego ciała. Oryginalny sprite nie jest modyfikowany.

Nie zmienia mechaniki, prowokacji, formacji, danych serwera ani map.
Nie potrzeba restartować serwera multiplayer. Po rozpakowaniu odśwież
przeglądarkę Ctrl+F5; jeżeli Vite nie działa, uruchom npm.cmd run dev.

Test grupowy: http://localhost:5173/?testLvl=25&testMob=1&testGroup=6&testAllies=6&testMelee=1
