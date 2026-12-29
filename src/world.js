import {spine,tangent} from './streets.js'
import * as T from 'three'
export const {sin,cos,atan,abs,max,min,PI}=Math
export const clamp=T.MathUtils.clamp
export const route=3
export const center=spine
export const heading=s=>tangent(s)
export const curve=s=>(heading(s+1)-heading(s-1))*.5
export const height=()=>0,grade=()=>0
export const point=(s,x=0,y=0)=>new T.Vector3(center(s)+x,y,-s)
export function radial(strength=1){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const g=c.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64)
  for(let i=0;i<=10;i++)grad.addColorStop(i/10,'rgba(255,255,255,'+Math.pow(1-i/10,strength)+')')
  g.fillStyle=grad;g.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}

