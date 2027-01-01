// Oryginalne, proste rysunki liniowe w kolorze starego złota.
export const PROFESSION_ICONS=Object.freeze({
  wojownik:'axe',paladyn:'shield',lucznik:'bow',mag:'orb',skrytobojca:'daggers'
});
// Rysowanie w logicznych 40x40, płótno 80x80 dla ostrej krawędzi przy zoomie.
export function hudIcon(name){
  const canvas=document.createElement('canvas');canvas.width=80;canvas.height=80;
  canvas.style.cssText='width:38px;height:38px;display:block;pointer-events:none;';
  const c=canvas.getContext?.('2d');if(!c)return canvas;
  c.scale(2,2);c.strokeStyle='#e2c99a';c.fillStyle='#b9a17c';c.lineWidth=1.8;c.lineJoin='round';c.lineCap='round';
  const line=(...p)=>{c.beginPath();c.moveTo(...p[0]);for(const pt of p.slice(1))c.lineTo(...pt);c.stroke();};
  const shape=(...p)=>{c.beginPath();c.moveTo(...p[0]);for(const pt of p.slice(1))c.lineTo(...pt);c.closePath();c.fill();c.stroke();};
  const circ=(x,y,r,fill=false)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(fill)c.fill();c.stroke();};
  const person=(x,y,scale=1)=>{c.save();c.translate(x,y);c.scale(scale,scale);circ(0,-7,4,true);
    c.beginPath();c.moveTo(-8,9);c.quadraticCurveTo(-8,-2,0,-2);c.quadraticCurveTo(8,-2,8,9);c.closePath();c.fill();c.stroke();c.restore();};
  // Silhouettes, distinct even on a 20px profession badge.
  const transform=(x,y,k,angle,fn)=>{c.save();c.translate(x,y);c.rotate(angle);c.scale(k,k);fn();c.restore();};
  const sword=()=>{
    shape([0,-16],[-3.4,-9],[-3.4,6],[3.4,6],[3.4,-9]);
    line([-7,6],[7,6]);line([0,8],[0,13]);circ(0,15,1.8,true);
    c.save();c.strokeStyle='#514134';line([0,-10],[0,3]);c.restore();
  };
  const bow=()=>{
    c.beginPath();c.moveTo(-5,-15);c.quadraticCurveTo(10,-10,10,0);c.quadraticCurveTo(10,10,-5,15);
    c.lineWidth=2.5;c.stroke();c.lineWidth=1.5;line([-5,-15],[-5,15]);
    line([-9,0],[12,0]);line([8,-3],[12,0],[8,3]);c.lineWidth=1.8;
  };
  const wand=()=>{
    c.lineWidth=3.1;line([0,15],[0,-7]);c.lineWidth=1.8;
    // Gwiazdka na końcu różdżki, nie podłużna fiolka.
    shape([0,-17],[2,-11],[8,-10],[3,-7],[4,-1],[0,-5],[-5,0],[-3,-7],[-8,-10],[-2,-11]);
  };
  const dagger=()=>{
    shape([0,-14],[-4,-4],[-3,5],[3,5],[4,-4]);line([-6,5],[6,5]);
    line([0,7],[0,13]);circ(0,14,1.6,true);
  };
  switch(name){
    case 'party':person(10,19,.78);person(30,19,.78);person(20,25,1.05);break;
    case 'friends':person(20,23,1.5);break;
    case 'clan':shape([8,7],[20,4],[32,7],[31,22],[27,29],[20,35],[13,29],[9,22]);c.strokeStyle='#514134';line([20,7],[20,31]);line([12,17],[28,17]);break;
    case 'world':shape([4,8],[14,5],[26,10],[36,6],[36,31],[26,35],[14,30],[4,34]);c.strokeStyle='#514134';line([14,5],[14,30]);line([26,10],[26,35]);line([8,22],[18,16],[22,23],[31,16]);break;
    case 'mini':circ(20,20,15);circ(20,20,11);shape([20,7],[24,22],[20,19],[15,26]);line([20,4],[20,7]);line([20,33],[20,36]);line([4,20],[7,20]);line([33,20],[36,20]);break;
    case 'skills':
      transform(8,20,.96,0,sword);
      transform(20,20,.78,0,bow);
      transform(33,20,.82,0,wand);
      break;
    case 'axe':
      c.lineWidth=3;line([10,35],[27,8]);c.lineWidth=1.8;
      shape([19,6],[28,4],[34,7],[35,15],[28,23],[20,19],[24,12]);line([28,5],[35,8]);break;
    case 'shield':
      shape([7,7],[20,4],[33,7],[31,23],[26,30],[20,36],[14,30],[9,23]);
      c.strokeStyle='#514134';line([20,8],[20,31]);line([11,13],[29,13]);circ(20,19,3,true);break;
    case 'bow':transform(20,20,1,-.38,bow);break;
    case 'daggers':transform(20,20,1,.62,dagger);transform(20,20,1,-.62,dagger);break;
    case 'orb':
      circ(20,16,12,true);c.strokeStyle='#514134';c.beginPath();c.arc(17,12,6,Math.PI,Math.PI*1.72);c.stroke();
      c.strokeStyle='#e2c99a';line([10,31],[15,26],[25,26],[30,31]);line([10,32],[30,32]);break;
    case 'pin':
      shape([13,5],[27,5],[24,17],[30,25],[10,25],[16,17]);line([20,25],[20,36]);break;
    case 'mail':
      shape([4,9],[36,9],[36,31],[4,31]);c.strokeStyle='#514134';line([5,10],[20,22],[35,10]);break;
    case 'copy':
      c.lineWidth=2.4;c.strokeRect(14,12,19,24);line([9,29],[6,29],[6,4],[25,4],[25,8]);break;
    case 'quests':shape([10,7],[30,7],[29,30],[12,33],[8,29]);circ(10,7,3);circ(29,30,3);c.strokeStyle='#514134';line([14,13],[25,13]);line([14,19],[25,19]);line([14,25],[23,25]);break;
    case 'settings':{
      const pts=[];for(let i=0;i<32;i++){const a=i*Math.PI/16,r=i%4<2?16:12.5;pts.push([20+Math.cos(a)*r,20+Math.sin(a)*r]);}
      shape(...pts);c.fillStyle='#42372a';circ(20,20,6,true);break;
    }
  }
  return canvas;
}
