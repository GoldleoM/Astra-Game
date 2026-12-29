// Distances are measured down the boulevard. These same curves drive the
// road markings, city blocks, collision surfaces, light arches and minimap.
export const block=540
export const road=11.45
export const medianOpen=d=>phase(d)>=30&&phase(d)<102
export const phase=d=>d-Math.floor(d/block)*block
const ease=x=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,x)))
export const fork=d=>{
  const t=phase(d)
  return 12.45+(18+3*Math.sin(d*.024))*ease((t-76)/133)*ease((440-t)/133)
}
export const spine=d=>9*Math.sin(d*.014-.94)+4*Math.sin(d*.028+1.83)+
  13*Math.sin(.019*d-1.35)+4.6*Math.cos(.037*d+.67)+6*Math.sin(.009*d)
export const tangent=(d,side=0)=>Math.atan((spine(d+.25)-spine(d-.25)+side*(fork(d+.25)-fork(d-.25)))*2)
export const curb=(d,x)=>{
  const offset=Math.abs(x)-fork(d)
  const u=Math.max(offset-road,medianOpen(d)?-1:-offset-road)
  return .18*ease((u+.24)/.68)
}
export const fallen=new Map()
export function nearestPole(d){
  return Math.round((d-3)/24)*24+3
}
