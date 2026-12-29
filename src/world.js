import {spine,tangent} from './streets'
import * as T from 'three'
import {grove} from './forest'
import {groundMaterial,enabled} from './graphics'
export const {sin,cos,atan,abs,max,min,PI}=Math
export const clamp=T.MathUtils.clamp
export let route=3
export function setRoute(i){route=i}
export const center=s=>route===3?spine(s):route===1?18*sin(s*.011-.82)+8*sin(s*.006)+4*cos(s*.019):route===2?12*sin(s*.023-1.19)+5*sin(s*.036-2.2)+9*cos(s*.012):14*sin(s*.012-1.48)+5.3*sin(s*.026-1.17)+6.1*sin(s*.017-2.35)+12*sin(s*.0061+.37)
export const heading=s=>route===3?tangent(s):atan(route===1?.198*cos(s*.011-.82)+.048*cos(s*.006)-.076*sin(s*.019):route===2?.276*cos(s*.023-1.19)+.18*cos(s*.036-2.2)-.108*sin(s*.012):.168*cos(s*.012-1.48)+.1378*cos(s*.026-1.17)+.1037*cos(s*.017-2.35)+.0732*cos(s*.0061+.37))
export const curve=s=>(heading(s+1)-heading(s-1))*.5
export const height=s=>route===3?0:.69*sin(s*.031)+.21*sin(s*.058)+4.1*(1-cos(.0098*s))+1.3*(1-cos(.022*s))-.24
export const grade=s=>(height(s+1)-height(s-1))*.5
export const point=(s,x=0,y=0)=>route===3?new T.Vector3(center(s)+x,y,-s):new T.Vector3(center(s)+cos(heading(s))*x,height(s)+y,-s+sin(heading(s))*x)
function random(seed){
  let n=seed|0
  return ()=>{n=(Math.imul(n,1664525)+1013904223)|0;return (n>>>0)/4294967296}
}
export function radial(strength=1){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const g=c.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64)
  for(let i=0;i<=10;i++)grad.addColorStop(i/10,'rgba(255,255,255,'+Math.pow(1-i/10,strength)+')')
  g.fillStyle=grad;g.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}

const shore=s=>8.15+2.15*sin(s*.074)+1.08*sin(s*.04)+36*clamp(((route===1?-.84:route===2?.89:.21)-cos(s*.013)) *1.6,0,1)
export function land(s,x){
  let u=abs(x), a=max(u-4.12-.11*sin(s*.95)-.045*sin(s*2.8),0)
  const n=sin(s*.55+x*2)*.09+.047*sin(s*1.4+x*5)+.13*sin(.23*s-x)+.19*sin(.14*s+x*.52)
  const pile=clamp(a*1.29,0,1)
  let bank=pile*pile*(3-2*pile)*(.34+.57*n+.055*sin(x*2.5+s*.96))
  const r=u-4.85-.15*sin(s*1.64)
  bank+=Math.exp(-r*r*3.7)*(.194+.067*sin(s*3.1)+.048*sin(s*.45)+.018*cos(s*8+x*10)+.014*sin(s*13-x*11))
  if (x<0) bank+=.06*a-1.28*max(0,u-shore(s))
  else bank+=a*(.29+.17*sin(s*.028)+.094*sin(s*.048+x*.111))+.09*a*sin(x*.225)
  return bank
}
function signTexture(){
  const c=document.createElement('canvas');c.width=c.height=256
  const g=c.getContext('2d')
  g.fillStyle='#f8fbff';g.fillRect(0,0,256,256);g.fillStyle='#de3017'
  g.beginPath()
  for(const [x,y] of [[45,0],[141,0],[233,128],[141,256],[45,256],[139,128]])g.lineTo(x,y)
  g.fill()
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
  return tex
}

export function world(scene,tex){
  const ground=groundMaterial(tex),shadowTexture=radial(1.35)
  const plant=grove(tex)
  const ao=new T.MeshBasicMaterial({map:shadowTexture,color:0x142b4a,transparent:true,depthWrite:false,opacity:.79})
  const aoGeo=new T.PlaneGeometry(1,1).rotateX(-PI/2)
  const stone=new T.MeshStandardMaterial({map:tex.rock,normalMap:tex.rockN,color:0xa59b96,roughness:.87})
  const cap=new T.MeshStandardMaterial({map:tex.snowMap,normalMap:tex.snowN,color:0xe3efff,roughness:.84})
  const rockGeo=new T.IcosahedronGeometry(1,3)
  const xyz=rockGeo.attributes.position
  for(let j=0;j<xyz.count;j++){
    const p=new T.Vector3().fromBufferAttribute(xyz,j)
    p.multiplyScalar(1+.135*sin(p.x*9+p.y*6)*cos(p.z*7))
    xyz.setXYZ(j,p.x,p.y,p.z)
  }
  const board=new T.MeshBasicMaterial({map:signTexture(),side:T.DoubleSide})
  const stick=new T.MeshStandardMaterial({color:0x404351})
  const post=new T.MeshStandardMaterial({color:0xff4414,emissive:0x5a1503})
  const stripe=new T.MeshBasicMaterial({color:0xf8faff})
  const box=new T.BoxGeometry(),plane=new T.PlaneGeometry()
  // Ground samples are concentrated around the road shoulders.
  const shoulder=Array.from({length:17},(_,i)=>4+i*.115)
  const rows=[-58,-46,-39,-32,-25,-21,-18,-16,-14,-12,-11,-10,-9,-8,-7,-6.5,-6,...shoulder.map(x=>-x).reverse(),-3,-1,0,1,3,...shoulder,6,6.5,7,8,9,10,11,12,13,14,15,16,18,20,23,26,29,32,35,39,44,51,60,75]
  const length=48,chunks=new Map()
  function chunk(k){
    const rng=random(k*8443+32497+route*148), group=new T.Group(),start=k*length
    group.position.z=-start
    const geo=new T.BufferGeometry(),pos=[],uv=[],ix=[]
    for(let i=0;i<=192;i++){
      const s=start+i*.25
      rows.forEach((x,j)=>{
        const p=point(s,x,land(s,x))
        pos.push(p.x,p.y,p.z+start)
        uv.push(x,s-start+start%24000)
        if(i>0&&j>0){
          const b=pos.length/3-1,a=b-rows.length
          ix.push(a-1,a,b,b,b-1,a-1)
        }
      })
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(ix);geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,ground);mesh.receiveShadow=true
    group.add(mesh)
    const batches=new Map(),obj=new T.Object3D()
    function place(mat,geometry,p,w,h,d,yaw=0,rx=0,rz=0){
      obj.position.copy(p);obj.position.z+=start
      obj.scale.set(w,h,d);obj.rotation.set(rx,yaw,rz,'YXZ');obj.updateMatrix()
      if(!batches.has(mat))batches.set(mat,{geometry,list:[]})
      batches.get(mat).list.push(obj.matrix.clone())
    }
    group.userData.rays=[]
    for(let side of [-1,1]){
      for(let n=0;n<69;n++){
        let s=start+length*rng(),x=side*(7+Math.pow(rng(),1.2)*48)
        if(side<0&&(-x>shore(s)-1||shore(s)<14&&rng()<.95))continue
        if(abs(x)<10&&rng()<.5)continue
        let h=(8+rng()*14)*min(1,abs(x)*.085)
        const w=h*(.38+rng()*.134),v=point(s,x,land(s,x)-.27)
        let type=Math.floor(rng()*3)
        const turn=-heading(s)+rng()*.85-.425
        group.userData.rays.push([v.x,v.y,v.z,h,cos(turn),sin(turn),w,type,abs(x)])
        if(abs(x)<20){
          place(ao,aoGeo,v.clone().add(new T.Vector3(0,.42,0)),w*1.6,1,w*1.65,-heading(s),-grade(s),side*.21)
        }
      }
      for(let j=0;j<22;j++){
        const s=start+rng()*length,x=(5.7+rng()*11)*side
        if(x<-shore(s)-.8)continue
        const size=(.15+rng()**3*1.56)*(abs(x)<8?.44:1)
        const p=point(s,x,land(s,x)-size*.24),yaw=rng()*PI
        place(stone,rockGeo,p,size,size*.77,size*.83,yaw,.09,yaw*.14)
        p.y+=size*.44
        place(cap,rockGeo,p,size*.974,size*.49,size*.8,yaw,.09,yaw*.14)
      }
      for(let i=0;i<4;i++){
        const s=start+12*i+3,x=side*4.85
        const p=point(s,x,.68)
        place(post,box,p,.067,1.46,.067,-heading(s))
        p.y+=.43
        place(stripe,box,p,.071,.19,.071,-heading(s))
        const bend=curve(s+3)
        if(abs(bend)>.00355&&bend*side<0){
          const q=point(s,5.45*side,1.07)
          place(stick,box,q,.084,2.05,.09)
          q.y+=.67;q.z+=.065
          place(board,plane,q,.96,.88,1,-heading(s)+(side<0?.23:PI-.23))
        }
      }
    }
    group.userData.lod=plant(group,group.userData.rays,start)
    for(const [mat,{geometry,list}] of batches){
      const batch=new T.InstancedMesh(geometry,mat,list.length)
      if(mat!==ao)batch.layers.enable(1)
      batch.userData.decor=mat===cap||mat===stone||mat===ao
      list.forEach((m,i)=>batch.setMatrixAt(i,m))
      batch.castShadow=mat!==ao
      batch.receiveShadow=mat!==ao&&mat!==board
      group.add(batch)
    }
    group.userData.dispose=()=>{
      geo.dispose()
      group.children.forEach(m=>{if(m.isInstancedMesh)m.dispose()})
      scene.remove(group)
    }
    scene.add(group)
    return group
  }
  let previous=-1000,oldRoute=route
  return (d,particles)=>{
    if(oldRoute!==route){
      for(const item of chunks.values())item.userData.dispose()
      chunks.clear();oldRoute=route;previous=-1000
    }
    if(route===3)return
    const current=Math.floor(d/length)
    for(const [k,item] of chunks){
      if(k<current-1||k>current+16){item.userData.dispose();chunks.delete(k)}
    }
    ao.visible=enabled(3)
    for(let k=current-1;k<=current+16;k++){
      if(!chunks.has(k))chunks.set(k,chunk(k))
      const group=chunks.get(k)
      group.position.z=d-k*length
      group.userData.lod(group.position.z)
      for(const item of group.children)if(item.userData.decor)item.visible=group.position.z>-130
    }
    if(abs(d-previous)>6){
      previous=d
      particles.setTrees([...chunks.values()].flatMap(c=>c.userData.rays),d)
    }
  }
}
