// Publish only approved, self-contained GLBs to both builds. The generated
// module has static imports so neither build needs a directory server.
import {NodeIO,getBounds} from '@gltf-transform/core'
import {EXTMeshoptCompression,EXTTextureWebP} from '@gltf-transform/extensions'
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer'
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const sources=['hoist','blosm','infinigen','trellis','triposg','partcrafter','marquee']
const [, ,slot,path]=process.argv
assert.ok(sources.includes(slot)&&path,'Supply '+sources.join('|')+' and a reviewed file')
const dir='assets/studio'
await mkdir(dir,{recursive:true})
const bytes=await readFile(path)
let packed
if(slot==='marquee'){
  const image=sharp(bytes)
  const {width,height}=await image.metadata()
  assert.ok(width===height*2&&width>=2048,'Export a 2:1 image at 2048 pixels or higher')
  packed=await image.resize(2048).webp({quality:93,effort:6}).toBuffer()
}else{
  await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready])
  const io=new NodeIO().registerExtensions([EXTMeshoptCompression,EXTTextureWebP])
    .registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})
  assert.equal(bytes.toString('ascii',0,4),'glTF')
  const json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  assert.ok(![...json.buffers,...json.images||[]].some(ref=>ref.uri),'Embed all buffers and maps')
  for(const ext of json.extensionsUsed||[])assert.ok(['EXT_meshopt_compression','EXT_texture_webp'].includes(ext),'Bake '+ext+' in Blender first')
  const doc=await io.readBinary(bytes),root=doc.getRoot()
  const scenes=root.listScenes()
  assert.ok(scenes.length===1&&!root.listSkins().length&&!root.listAnimations().length,'Bake one static scene')
  const {min,max}=getBounds(scenes[0])
  assert.ok(min.every((v,i)=>Number.isFinite(max[i]-v)&&max[i]>v),'Empty or flat model')
  let tris=0,calls=0
  for(const node of root.listNodes())for(const p of node.getMesh()?.listPrimitives()||[]){
    const pos=p.getAttribute('POSITION')
    const indices=p.getIndices()
    assert.ok(p.getMode()===4&&pos&&p.getAttribute('NORMAL'),'Triangulate and supply normals')
    assert.ok(p.getMaterial()&&p.getAttribute('TEXCOORD_0')&&p.getMaterial().getBaseColorTexture(),'Finish UVs and base color before publishing')
    assert.ok(p.listAttributes().every(a=>a.getArray().every(Number.isFinite)))
    if(indices)assert.ok(indices.getArray().every(n=>n<pos.getCount()))
    tris+=(indices||pos).getCount()/3
    calls++
  }
  assert.ok(tris>0&&tris<=180000&&calls<=32,'Optimize to 180k triangles and 32 draws per set')
  const base=new Set(root.listMaterials().map(m=>m.getBaseColorTexture()))
  for(const texture of root.listTextures()){
    const image=sharp(texture.getImage())
    const {width,height}=await image.metadata()
    assert.ok(Math.max(width,height)>=1024,'Use high resolution textures')
    const size=base.has(texture)?2048:1024
    const compressed=await image.resize(size,size,{fit:'inside',withoutEnlargement:true})
      .webp({quality:base.has(texture)?87:82,effort:6,smartSubsample:true}).toBuffer()
    texture.setImage(compressed).setMimeType('image/webp').setURI('')
  }
  doc.createExtension(EXTTextureWebP).setRequired(true)
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
  packed=await io.writeBinary(doc)
  const restored=await io.readBinary(packed)
  assert.equal(restored.getRoot().listNodes().length,root.listNodes().length)
  console.log(slot,{tris,calls,min,max})
}
const file=slot+(slot==='marquee'?'.webp':'.glb')
console.log(file,packed.length)
await writeFile(join(dir,file),packed)
const names=(await readdir(dir)).filter(f=>sources.includes(f.split('.')[0])&&/\.(glb|webp)$/.test(f)).sort()
await writeFile(join(dir,'index.js'),names.map(f=>"export {default as "+f.split('.')[0]+"} from './"+f+"'\n").join(''))
