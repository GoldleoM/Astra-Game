import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptSimplifier as opt,MeshoptEncoder as enc} from 'meshoptimizer'
import {tmpdir} from 'node:os'
import fs from 'node:fs'
globalThis.self=globalThis
await opt.ready
await enc.ready
const chunks=[]
// Source GLBs are the CC BY 4.0 originals linked in CREDITS.md.
// Naming in the system temp directory follows the IDs in this table.
const config={
  23:[4.89,[0,5,1,2,1,1,1,0,3,1,1,3,3,1,4,1,1,1,1,5,5,1,1,1,6,7]],
  26:[4.97,[1,0,2,4,3,8]],
  30:[4.78,[3,4,0,1,5,1,6,6,2,3,5]]
}
for(const i of [23,26,30]){
 const raw=fs.readFileSync(tmpdir()+'/astra-traffic-'+i+'.glb')
 const loader=new GLTFLoader()
 loader.register(p=>({name:'skipMaps',loadMaterial(n){
   const m=new T.MeshStandardMaterial();m.name=String(n);return Promise.resolve(m)
 }}))
 const {scene,parser}=await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),'')
 scene.updateMatrixWorld(true)
 const groups=parser.json.materials.map(m=>({pos:[],indices:[],norm:[],box:new T.Box3(),name:m.name,rgb:m.pbrMetallicRoughness?.baseColorFactor}))
 scene.traverse(o=>{
   if(!o.isMesh)return
   const geo=o.geometry.clone().applyMatrix4(o.matrixWorld)
   if(!geo.attributes.normal)geo.computeVertexNormals()
   const g=groups[+o.material.name],offset=g.pos.length/3
   geo.computeBoundingBox();g.box.union(geo.boundingBox)
   for(const v of geo.attributes.position.array)g.pos.push(v)
   for(const v of geo.attributes.normal.array)g.norm.push(v)
   for(const v of geo.index.array)g.indices.push(offset+v)
 })
 const box=new T.Box3()
 for(const g of groups)box.union(g.box)
 const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
 const [length,kinds]=config[i],scale=length/size.z
 for(const target of [450000,56000,7200]){
   const ratio=Math.min(1,target/groups.reduce((s,g)=>s+g.indices.length/3,0))
   const v=[],idx=[]
   groups.forEach(({indices,pos,norm},k)=>{
     if(!indices.length)return
     const raw=Uint32Array.from(indices)
     const [tri]=ratio===1?[raw]:opt.simplify(raw,Float32Array.from(pos),3,3*Math.min(indices.length/3,Math.max(12,Math.round(indices.length/3*ratio))),target>10000?.0025:.025,['Permissive','Prune'])
     const lut=new Map()
     for(const j of tri){
       if(!lut.has(j)){
         const p=j*3
         lut.set(j,v.length/7)
         const x=(center.x-pos[p])*scale,y=(pos[p+1]-box.min.y)*scale,z=(center.z-pos[p+2])*scale
         let kind=kinds[k]
         if(kind===8)kind=z>1.65?5:z< -1.64?6:3
         if(i===23&&k===1)kind=5
         v.push(x,y,z,-norm[p],norm[p+1],-norm[p+2],kind)
       }
       idx.push(lut.get(j))
     }
   })
   console.log(i,v.length/7,idx.length/3)
   const packed=Buffer.alloc(v.length/7*12)
   for(let j=0,p=0;j<v.length;j+=7,p+=12){
     for(let k=0;k<3;k++){
       packed.writeInt16LE(Math.round(v[j+k]*10000),p+k*2)
       packed.writeInt8(Math.round(Math.min(1,Math.max(-1,v[j+3+k]))*127),p+6+k)
     }
     packed.writeUInt8(v[j+6],p+9)
   }
   const verts=enc.encodeVertexBuffer(packed,v.length/7,12)
   const elements=enc.encodeIndexBuffer(new Uint8Array(new Uint32Array(idx).buffer),idx.length,4)
   chunks.push(Buffer.from(new Uint32Array([v.length/7,idx.length,verts.length,elements.length]).buffer),verts,elements)
 }
}
fs.writeFileSync('assets/fleet.bin',Buffer.concat(chunks))

