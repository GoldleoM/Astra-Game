import * as T from 'three'

// Dimensions in metres, in the same coordinate frame as the converted SVJ.
export function hardware(body,wheels){
  const steel=new T.MeshStandardMaterial({color:0xb6bfca,metalness:.81,roughness:.24})
  const enamel=new T.MeshStandardMaterial({color:0x101319,metalness:.45,roughness:.36})
  const warm=new T.MeshStandardMaterial({color:0xc69349,metalness:.81,roughness:.28})
  const soot=new T.MeshBasicMaterial({color:0x030306})
  function fit(parent,geometry,material,x,y,z){
    const mesh=new T.Mesh(geometry,material)
    parent.add(mesh);mesh.position.set(x,y,z)
    return mesh
  }
  const disc=new T.CircleGeometry(.049,48)
  const lip=new T.TorusGeometry(.059,.0028,10,64)
  const weld=new T.TorusGeometry(.052,.002,8,64)
  for(const sign of [-1,1]){
    const mount=new T.Group()
    mount.position.set(sign*.283,.626,2.309)
    mount.rotation.set(-.16,sign*.24,0)
    body.add(mount)
    fit(mount,disc,soot,0,0,.002)
    fit(mount,lip,steel,0,0,.019)
    fit(mount,weld,warm,0,0,.012)
  }
  const plate=document.createElement('canvas');plate.width=1024;plate.height=314
  const g=plate.getContext('2d')
  g.fillStyle='#10161e';g.fillRect(0,0,1024,314)
  g.strokeStyle='#b9babc';g.lineWidth=6;g.strokeRect(12,12,1000,290)
  g.textAlign='center';g.fillStyle='#dbbc80';g.font='bold 41px Arial';g.fillText('N E O N    H A R B O R',512,61)
  g.font='bold 215px Arial';g.fillStyle='#e9eff1';g.fillText('ASTRA  7',512,259,872)
  const tex=new T.CanvasTexture(plate);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=16
  const plateMat=new T.MeshStandardMaterial({map:tex,emissiveMap:tex,emissive:0x919caf,roughness:.37})
  fit(body,new T.BoxGeometry(.319,.107,.038),enamel,0,.612,2.319)
  fit(body,new T.PlaneGeometry(.308,.094),plateMat,0,.612,2.339)
  const screw=new T.SphereGeometry(.0046,8,6)
  for(const x of [-.131,.131])for(const y of [.578,.646])fit(body,screw,steel,x,y,2.34)
  const emblem=document.createElement('canvas');emblem.width=512;emblem.height=96
  const ctx=emblem.getContext('2d')
  ctx.fillStyle='#eee';ctx.textAlign='center';ctx.font='italic bold 74px Georgia'
  ctx.fillText('A s t r a',256,74)
  const script=new T.CanvasTexture(emblem)
  script.anisotropy=8
  const badgeFinish=new T.MeshStandardMaterial({map:script,alphaTest:.45,roughness:.24,metalness:.72,emissive:0x666970})
  fit(body,new T.PlaneGeometry(.326,.061),badgeFinish,0,.773,2.316)
  const lug=new T.CylinderGeometry(.011,.011,.014,6).rotateZ(Math.PI/2)
  const rim=new T.TorusGeometry(1,.008,8,96).rotateY(Math.PI/2)
  const cap=new T.CircleGeometry(.026,24).rotateY(Math.PI/2)
  for(const {origin,spin} of wheels){
    const side=Math.sign(origin.x),front=origin.z<0
    const face=side*(front?.115:.13)
    const ring=fit(spin,rim,steel,face,0,0)
    ring.scale.setScalar(front?.261:.293)
    const badge=fit(spin,cap,warm,face,0,0)
    if(side<0)badge.rotation.y=Math.PI
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5
      fit(spin,lug,steel,face,.052*Math.cos(a),.052*Math.sin(a))
    }
  }
}
