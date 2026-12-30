import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {fork,spine,tangent,road} from './streets'
import * as catalog from '../assets/studio/index.js'

// Fixed world positions in the open sections of the western waterfront.
// Reuse one copy per site. Move to the next occurrence beyond the fog.
const sites={
  hoist:[150,12,1.65],blosm:[225,118,140],infinigen:[308,210,225],
  trellis:[265,17,10],triposg:[174,16,8],partcrafter:[292,16,10]
}
function pier(group,crane){
  const beams=[],lights=[]
  function beam(x,y,z,w,h,d,color,angle=0,batch=beams){
    const g=new T.BoxGeometry(w,h,d).rotateZ(angle).translate(x,y,z)
    const colors=new Float32Array(g.attributes.position.count*3)
    const rgb=new T.Color(color)
    for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    batch.push(g)
  }
  const span=crane?12:6
  beam(0,.21,1,2*span,.68,11,0x535970)
  beam(0,.28,6.54,2*span,.19,.12,0xe19b41)
  for(let i=-span+1;i<span;i+=2){
    beam(i,.03,6.62,.72,1.32,.28,0x161924)
    beam(i,.52,6.61,.7,.05,.12,0xffad54,0,lights)
  }
  if(crane)for(const sign of [-1,1]){
    const end=sign*9.94
    for(const z of [-1.39,4.68]){
      beam(end,4.8,z,.48,8.72,.44,0x394867)
      beam(end,.79,z,1.1,.51,1.04,0x707484)
      beam(end-sign*1.26,7.91,z,.26,3.61,.28,0x536686,sign*.79)
      beam(end,5,z+.23,.54,.12,.04,0xffbb7e,0,lights)
    }
    beam(end,9.28,1.64,.68,.43,7.65,0x3b445b)
    beam(end,9.08,1.64,.72,.06,5.94,0x97eeff,0,lights)
    for(let i=0;i<24;i++)beam(end+.44,.89+i*.35,4.68,.54,.044,.067,0xc58037)
    for(const j of [-1,1])beam(end+.44+j*.25,5,4.68,.058,8.6,.06,0xf6a242)
  }
  const steel=new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.4})
  const strip=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3.8,3.8,3.8)})
  group.add(new T.Mesh(mergeGeometries(beams),steel),new T.Mesh(mergeGeometries(lights),strip))
}

export async function docks(city){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const modules=[]
  let time=0
  for(const [name,bytes] of Object.entries(catalog)){
    if(name==='marquee')continue
    const [station,setback,size]=sites[name]
    const {scene:model}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
    const group=new T.Group()
    group.name='Dock '+name
    if(name==='hoist'){
      model.traverse(node=>{
        if(!node.isMesh)return
        const mat=node.material
        mat.emissiveMap=mat.map
        mat.emissive.setRGB(.31,.24,.17)
        mat.envMapIntensity=1.45
        for(const tex of [mat.map,mat.normalMap,mat.roughnessMap])if(tex)tex.anisotropy=8
      })
      model.scale.setScalar(size)
      model.position.y=10.8
      pier(group,true)
    }else{
      const bounds=new T.Box3().setFromObject(model)
      const extent=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3())
      const scale=size/Math.max(extent.x,extent.y,extent.z)
      model.scale.setScalar(scale)
      model.position.set(-center.x,-bounds.min.y,-center.z).multiplyScalar(scale)
      if(setback<30){
        pier(group,false)
        model.position.y+=.55
      }
    }
    group.add(model)
    city.add(group)
    modules.push({group,station,setback,winch:model.getObjectByName('overhead_crane_winch')})
  }
  return (d,dt,quality)=>{
    time+=dt
    for(const {group,station,setback,winch} of modules){
      const s=station+540*Math.round((d-station)/540)
      group.visible=Math.abs(s-d)<(quality===2?115:255)
      if(!group.visible)continue
      group.position.set(spine(s)-fork(s)-road-setback,0,d-s)
      group.rotation.y=Math.PI*.5-tangent(s,-1)
      if(winch)winch.position.x=-.066+2.15*Math.sin(time*.29)
    }
  }
}
export async function marquee(){
  const art=Object.entries(catalog).find(([key])=>key==='marquee')
  if(!art)return null
  const map=await new T.TextureLoader().loadAsync(art[1])
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return new T.MeshBasicMaterial({map,color:new T.Color(1.65,1.65,1.65)})
}
