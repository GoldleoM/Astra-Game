// Offline. Rebuild for a linear equirectangular MoonRay EXR or a Radiance HDRI.
import {readFile,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {EXRLoader} from 'three/addons/loaders/EXRLoader.js'
import {Vector3,FloatType} from 'three'
import {Geodetic,Ellipsoid} from '@takram/three-geospatial'
import * as astro from 'astronomy-engine'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const source=process.argv[2]||'tools/.studio/shanghai_bund.hdr'
const input=await readFile(source)
const loader=/\.exr$/i.test(source)?new EXRLoader():new HDRLoader()
const {width,height,data}=loader.setDataType(FloatType).parse(input.buffer.slice(input.byteOffset,input.byteOffset+input.byteLength))
assert.ok(width===height*2&&width>=4096&&data.length===width*height*4,'Supply a 4K+ lat-long HDR panorama')
const shPath='tools/.studio/sh.txt'
execFileSync(process.env.CMGEN||'tools/.studio/bin/cmgen.exe',['--sh=3','--sh-output='+shPath,source])
const sh=[...(await readFile(shPath,'utf8')).matchAll(/\(([^)]+)\)/g)].flatMap(m=>m[1].split(',').map(Number))
assert.ok(sh.length===27&&sh.every(Number.isFinite))
const rad=Math.PI/180
// Freeze the time for deterministic racing and replay reflections. Convert
// the apparent Moon from equatorial of date to Earth-fixed, then local ENU.
const site=new Geodetic(121.49*rad,31.24*rad,4).toECEF()
const time=new Date('2026-12-24T10:30:00Z')
const q=astro.RotateVector(astro.Rotation_EQJ_EQD(time),astro.GeoMoon(time))
const direction=new Vector3(q.x,q.y,q.z).multiplyScalar(astro.KM_PER_AU*1000)
  .applyAxisAngle(new Vector3(0,0,1),-astro.SiderealTime(time)*15*rad).sub(site)
const frame=Ellipsoid.WGS84.getEastNorthUpFrame(site).invert()
const enu=direction.transformDirection(frame)
// The opening straight heads east.
const moon=[-enu.y,enu.z,-enu.x]
assert.ok(moon.every(Number.isFinite)&&moon[1]>0)
const pixels=Buffer.alloc(width*height*3)
for(let i=0;i<data.length;i+=4){
  // EXRLoader inverts scanlines. HDRLoader keeps Radiance's top row first.
  const x=(i/4)%width,row=Math.floor(i/4/width)
  const y=loader instanceof EXRLoader?height-1-row:row
  for(let k=0;k<3;k++){
    const v=Math.max(0,data[i+k])*[.64,.91,1.42][k]
    pixels[(y*width+x)*3+k]=Math.round(255*(v/(1+v))**(1/2.2))
  }
}
const sky=await sharp(pixels,{raw:{width,height,channels:3}}).resize(4096,2048).webp({quality:91,effort:6}).toBuffer()
await writeFile('assets/bund.webp',sky)
await writeFile('assets/lighting.json',JSON.stringify({sh,moon},(_,v)=>typeof v==='number'?+v.toFixed(7):v)+'\n')
console.log('Moon direction',moon,'Panorama bytes',sky.length)
