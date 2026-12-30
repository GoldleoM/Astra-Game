// Offline channel packing for tiled OpenGL PBR exports. No runtime conversion.
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
const recipes={
  pavement:['concrete_pavement_03',1536],
  aggregate:['asphalt_02',2048],
  panels:['concrete',1536]
}
const [, ,slot,...files]=process.argv
if(slot)assert.ok(Object.hasOwn(recipes,slot)&&files.length===3,'Expected aggregate|pavement|panels baseColor normalGL roughness')
for(const [name,[source,size]] of Object.entries(recipes)){
  if(slot&&name!==slot)continue
  const channels=slot?files:['Diffuse','nor_gl','Rough'].map(k=>'tools/.studio/'+source+'-'+k+'.jpg')
  const raw=[]
  for(const [i,file] of channels.entries()){
    const image=sharp(file),{width,height}=await image.metadata()
    assert.ok(width===height&&width>=2048,'Supply square 2K or larger PBR maps')
    if(i===1)assert.equal((await image.metadata()).channels>=3,true,'Supply an RGB normal map')
    raw.push(await image.resize(size,size).removeAlpha().toColourspace('srgb').raw().toBuffer())
  }
  const [color,normal,roughness]=raw
  const avg=data=>data.reduce((sum,v)=>sum+v,0)/data.length
  const mean=avg(color),rough=avg(roughness)
  assert.ok(mean>4&&mean<251&&avg(normal)>129,'Check exposure and tangent space normals')
  const pixels=Buffer.alloc(color.length)
  const clip=n=>Math.min(255,Math.max(0,Math.round(n)))
  for(let i=0;i<pixels.length;i+=3){
    // Reserve luma for high-frequency grain, rotate slope channels out of
    // the luminance axis. Roughness attenuates the wet specular response.
    const sheen=(rough-roughness[i])*.49
    const luma=(color[i]*.3+color[i+1]*.59+color[i+2]*.11-mean)
    const contrast=name==='pavement'?3.1:1.68
    const grain=clip(124+luma*contrast+sheen)
    const gain=name==='panels'?4.5:1.95
    pixels[i]=clip(128+(normal[i]-127.5)*gain)
    pixels[i+1]=grain
    pixels[i+2]=clip(128+(normal[i+1]-127.5)*gain)
  }
  const encoded=await sharp(pixels,{raw:{width:size,height:size,channels:3}})
    .webp({quality:87,effort:6,smartSubsample:true}).toBuffer()
  await writeFile('assets/'+name+'.webp',encoded)
  console.log(name,size,encoded.length)
}
