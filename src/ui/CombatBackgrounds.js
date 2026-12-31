// Własne tła map; własność combatBackground z Tiled może je nadpisać.
export const COMBAT_BACKGROUND_ASSETS=Object.freeze({
  combatForest:'/assets/combat/lesna-polana.png'
});
export const DEFAULT_COMBAT_BACKGROUNDS=Object.freeze({
  mapa001:'combatForest'
});

// Kadrowanie "cover" bez deformacji pikseli przy zmianie proporcji areny.
export function combatBackgroundCrop(sourceW,sourceH,targetW,targetH){
  const scale=Math.max(targetW/sourceW,targetH/sourceH);
  const width=Math.min(sourceW,targetW/scale),height=Math.min(sourceH,targetH/scale);
  return {scale,x:(sourceW-width)/2,y:(sourceH-height)/2,width,height};
}
