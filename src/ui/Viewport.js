import { LAYOUT } from './Theme.js';

// Wysokość jest podstawą skali UI, nie szerokość okna. Węższe okno
// odsłania mniej mapy, zamiast pomniejszać postać, torbę i czat.
export function responsiveSize(width,height,fullscreen=false){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<80||height<80)return null;
  const h=fullscreen?700:LAYOUT.height;
  // Przy ekstremalnie wąskim oknie potrzebujemy nadal miejsca na panel
  // i kilka kafelków mapy. Poniżej tej granicy FIT skaluje całość.
  const w=Math.min(2400,Math.max(580,Math.round(width*h/height)));
  return {width:w,height:h};
}

// 75% wysokości obszaru gry przy zmaksymalizowanej przeglądarce.
// Pasek tytułowy, zakładki i pasek zadań nie są przestrzenią gry.
export function minimumWindowHeight({available,outer,inner}){
  const innerHeight=Number.isFinite(inner)?Math.max(0,inner):0;
  const screenHeight=Number.isFinite(available)&&available>0?available:Math.max(innerHeight,600);
  const chrome=Number.isFinite(outer)&&Number.isFinite(inner)
    ? Math.max(0,Math.min(240,outer-inner))
    : 120;
  const reference=Math.max(innerHeight,screenHeight-chrome);
  return Math.max(240,Math.round(reference*0.75));
}

let lastMinHeight=null;
function updateHeightFloor(fullscreen){
  // F11 i natywny fullscreen używają całego ekranu; nie zapisujemy
  // rozmiaru z ukrytym paskiem przeglądarki jako normalnego okna.
  if(fullscreen)return;
  const min=minimumWindowHeight({
    available:window.screen?.availHeight||window.screen?.height,
    outer:window.outerHeight,
    inner:window.innerHeight
  });
  if(min!==lastMinHeight){
    document.documentElement?.style.setProperty('--ardea-min-window-height',min+'px');
    lastMinHeight=min;
  }
}

export function measureViewport(scale){
  const surface=document.getElementById('game-surface');
  if(!surface)return null;
  const native=Boolean(document.fullscreenElement||document.webkitFullscreenElement
    ||document.msFullscreenElement||scale?.isFullscreen);
  const f11=Boolean(window.screen && Math.abs(window.innerWidth-window.screen.width)<=12
    && Math.abs(window.innerHeight-window.screen.height)<=12);
  const fullscreen=native||f11;
  updateHeightFloor(fullscreen);
  // CSS utrzymuje realny rozmiar rodzica, nawet gdy zewnętrzne okno
  // jest mniejsze. FIT nie otrzymuje wtedy coraz niższej wysokości.
  return responsiveSize(surface.clientWidth,surface.clientHeight,fullscreen);
}
