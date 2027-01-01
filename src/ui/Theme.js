// Jedna paleta dla całego interfejsu. Kolory terenu i efekty walki nie są zmieniane.
const STORAGE = 'ardea.theme.v1';
export const THEMES = {
  steel:     {name:'Stalowy',     frame:'#424e59',backdrop:'#293139',panel:'#343e47',surface:'#3e4953',inset:'#2c353d',slot:'#303942',button:'#46525d',hover:'#53616d',slotHover:'#46525e',active:'#586b7a',border:'#697781',slotBorder:'#4e5b65',text:'#dedfdf',muted:'#b2bbc0',accent:'#e5e3df'},
  royal:     {name:'Królewski',   frame:'#554447',backdrop:'#352d30',panel:'#45383a',surface:'#504244',inset:'#382e30',slot:'#3d3235',button:'#56474a',hover:'#665558',slotHover:'#55464a',active:'#705b60',border:'#826e65',slotBorder:'#63504e',text:'#e2d7cd',muted:'#c0b0a7',accent:'#e8d8c6'},
  forest:    {name:'Leśny',       frame:'#495144',backdrop:'#2c332b',panel:'#3b4338',surface:'#454d40',inset:'#30392f',slot:'#353e34',button:'#4a5545',hover:'#59654f',slotHover:'#4c5848',active:'#606e52',border:'#74816b',slotBorder:'#54624f',text:'#dde0d2',muted:'#b5bca9',accent:'#e3dfc5'},
  graphite:  {name:'Grafitowy',   frame:'#4b4c50',backdrop:'#2c2d30',panel:'#38393c',surface:'#414246',inset:'#2c2d30',slot:'#323336',button:'#48494d',hover:'#55565c',slotHover:'#46474c',active:'#5c6066',border:'#6e7076',slotBorder:'#515258',text:'#dedee0',muted:'#b6b7ba',accent:'#e2e1de'},
  parchment: {name:'Pergaminowy', frame:'#847761',backdrop:'#5f5547',panel:'#c0b198',surface:'#c9bba2',inset:'#d1c5ae',slot:'#b0a28b',button:'#b4a58c',hover:'#a89980',slotHover:'#c0b29b',active:'#a5977d',border:'#8e806a',slotBorder:'#998b75',text:'#3d3830',muted:'#585044',accent:'#3d3830'},
  classic:   {name:'Klasyczny',   frame:'#544333',backdrop:'#30271f',panel:'#493b2e',surface:'#5a4938',inset:'#352b22',slot:'#44362a',button:'#5d4935',hover:'#70583e',slotHover:'#64513c',active:'#846744',border:'#a1875d',slotBorder:'#756047',text:'#f0e2cd',muted:'#c5b194',accent:'#f0d7ae'}
};
for(const [id,p] of Object.entries(THEMES)){
  const light=id==='parchment';
  Object.assign(p,{
    // EXPerience and health are universal, not theme-dependent.
    exp:'#e2bd4f',hp:'#a74743',gold:light?'#70501a':'#d9b866',
    damage:light?'#882f2e':'#e4abab',blue:light?'#254d78':'#a2c6e2',
    positive:light?'#285b26':'#b8d5a5',
    chatSurface:light?'#453a2e':p.inset,chatActive:light?'#6a5741':p.active
  });
}
const roleByColor = {};
const groups = {
  slot:['383c3e'], slotBorder:['667074'], slotHover:['51575a'],
  panel:['765638','79583c','251d16'], surface:['62462e','4c3928','30271e','382a20','2d2925','38332b','382c20'],
  inset:['39291e','211a12','191714','211c17','222222','4b261f'],
  button:['493628','49301f','664a2f','8c6948','806044','896745','403227'],
  hover:['665038','9b7752','b18a5d','444444','665033'],
  active:['987044','a07a53'], border:['b9956c','c5a477','e6c58e','b9966d','a38560','967858','9b805b','b69b77','7d6953','80613a','64513c','c6a45c','443b32','3e3327'],
  accent:['ffdf94','ffdc83','ffedbd','f2d5a1','f4d8a1','ffe4ae'],
  text:['fff0bd','f4dfae','fff5d6','fff5df','fff0d0','f1eadb','e8d8b8','f2e3bf','fff0d4','fff4df','e7d2ac','ded5ac'],
  gold:['d9b45d','ffdc68'], damage:['e7a1a1','ff4141'], blue:['79d5ff','91c9ef','a9d6ff'], positive:['9bea91','b9edaa'],
  muted:['ad9479','d8bd94','b8a78e','e5cda9'], exp:['c5a052'], hp:['a63832']
};
for(const [role,values] of Object.entries(groups))for(const value of values)roleByColor[value]=role;
const hex = n => typeof n === 'number' ? n.toString(16).padStart(6,'0') : String(n).replace(/^#/,'').toLowerCase();
let active='classic';
try { const saved=localStorage.getItem(STORAGE); if(Object.hasOwn(THEMES,saved)) active=saved; } catch {}
const tracked=new Set(), bound=new WeakSet();
const map = (value) => {
  const role=roleByColor[hex(value)];
  if(!role)return value;
  const result=THEMES[active][role];
  return typeof value==='number'?parseInt(result.slice(1),16):result;
};
function track(o) {
  if(!o || bound.has(o))return o;
  bound.add(o);
  const entries=[];
  const install=(method,args)=> {
    if(typeof o[method]!=='function'||args[0]==null)return;
    const original=o[method].bind(o);
    let source=args;
    const index=method==='setStrokeStyle'?1:0;
    const refresh=()=>{
      const next=[...source];next[index]=map(next[index]);
      return original(...next);
    };
    o[method]=(...next)=>{source=next; return refresh();};
    entries.push(refresh);refresh();
  };
  if(o.type==='Rectangle'||o.type==='Ellipse'||o.type==='Arc'||o.ardeaRadius!=null){
    if(o.isFilled)install('setFillStyle',[o.fillColor,o.fillAlpha]);
    if(o.isStroked)install('setStrokeStyle',[o.lineWidth,o.strokeColor,o.strokeAlpha]);
  }
  if(o.type==='Text'){
    // Small serif letters become jagged when canvas is scaled; keep the fantasy
    // headings, but give small labels a simple, readable face.
    if(parseFloat(o.style.fontSize)<=17 && /Georgia/i.test(o.style.fontFamily||'')){
      o.setFontFamily?.('Arial, sans-serif');
    }
    o.setResolution?.(2);
    install('setColor',[o.style.color]);
    if(o.style.backgroundColor)install('setBackgroundColor',[o.style.backgroundColor]);
  }
  if(entries.length){
    const item={o,entries};tracked.add(item);
    o.once?.('destroy',()=>tracked.delete(item));
  }
  return o;
}
function applyDOM(){
  if(typeof document==='undefined')return;
  for(const [role,value] of Object.entries(THEMES[active])) {
    if(role!=='name')document.documentElement.style.setProperty('--ardea-'+role,value);
  }
}
export const Theme = {
  get id(){return active;},
  get palette(){return THEMES[active];},
  track,
  color:map,
  applyDOM,
  set(id){
    if(!Object.hasOwn(THEMES,id))return false;
    active=id;
    try{localStorage.setItem(STORAGE,id);}catch{}
    for(const entry of tracked) {
      if(!entry.o.scene){tracked.delete(entry);continue;}
      entry.entries.forEach(refresh=>refresh());
    }
    applyDOM();
    return true;
  }
};
export const LAYOUT = Object.freeze({width:1280,height:600,panel:360,mapNameRow:16,chatTop:356,chatBottom:594,statsX:10,statsW:126,statsEnd:350,extraRow:19,extraCount:12});

// Preserve tile aspect ratio. Only fullscreen can add logical rows.
export function fullscreenHeight(width,height,fullscreen){
  return fullscreen && Number.isFinite(width) && width>0 && Number.isFinite(height) && height>0
    ? Math.max(LAYOUT.height,Math.min(900,Math.round(LAYOUT.width*height/width)))
    : LAYOUT.height;
}
