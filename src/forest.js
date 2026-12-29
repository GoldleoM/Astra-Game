import * as T from 'three'

// Branch positions and orientation are identical at every distance. Only the
// tessellation along the curved, hanging bough changes. No camera-facing trees.
function spruce(segments,variant){
  let seed=781+variant*167
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const {cos,sin,PI}=Math
  const vertices=[],rgb=[],indices=[],uv=[]
  const start=[.105,.184,.05][variant]
  const rings=[23,22,27][variant]
  for(let i=0;i<rings;i++){
    const t=i/rings,y=start+(1-start)*t
    const spread=[.154,.162,.18][variant]*(1-t)**.72*(.77+random()*.41)
    const offset=random()*PI
    const count=7+Math.floor(random()*4)
    for(let j=0;j<count;j++){
      const angle=offset+(j+random()*.58)*2*PI/count
      const ct=cos(angle),st=sin(angle)
      const length=spread*(.72+random()*.52)
      const base=y+random()*.041
      const bend=length*(random()-.5)*.39
      const shade=(.52+y*.55)*(.72+random()*.4)
      const width=length*(.24+random()*.13)+.01
      const sag=.14+random()*.31
      const droop=length*(.13+random()*.53)
      const roll=(random()-.5)*1.68
      const curl=random()*.3
      for(let k=0;k<=segments;k++){
        const f=k/segments
        const cx=length*f,cy=base+f*(.012-droop)-length*.17*sin(PI*f)+length*curl*f*f
        const id=vertices.length/3
        for(let m=-1;m<=1;m++){
          const dx=width*m,dy=width*(m===0?.21:-.69)
          const lateral=dx*cos(roll)-dy*sin(roll)+bend*f*f
          const vertical=dy*cos(roll)+dx*sin(roll)
          vertices.push(cx*ct-lateral*st,cy+vertical*(sag+.8),cx*st+lateral*ct)
          const b=shade*(.59+f*.63)*(m===0?1.25:.76)
          rgb.push(b*.95,b,1.015*b)
          uv.push(f,(m+1)*.5)
        }
        if(k>0)for(let a=0;a<2;a++){
          const q=id+a
          indices.push(q-3,q-2,q+1,q-3,q+1,q)
        }
      }
    }
  }
  const geo=new T.BufferGeometry()
  for(const [key,array,size] of [['position',vertices,3],['color',rgb,3],['uv',uv,2]])geo.setAttribute(key,new T.Float32BufferAttribute(array,size))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}
export function grove(tex){
  const meshes=[4,2,1].map(n=>[0,1,2].map(v=>spruce(n,v)))
  const bough=new T.MeshLambertMaterial({map:tex.needles,alphaTest:.37,vertexColors:true,side:T.DoubleSide})
  bough.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance+=diffuseColor.rgb*.21;
    `)
  }
  const trunk=new T.CylinderGeometry(.001,.012,1.09,7,1).translate(0,.444,0)
  const wood=new T.MeshLambertMaterial({map:tex.bark,color:0xc2bdb4})
  return (group,records,start)=>{
    const list=[[],[],[]]
    const obj=new T.Object3D()
    const trunks=new T.InstancedMesh(trunk,wood,records.length)
    records.forEach(([x,y,z,h,ct,st,w,type],i)=>{
      obj.position.set(x,y,z+start)
      obj.scale.set(w/.48,h,w/.48)
      obj.rotation.set(.025*st,Math.atan2(st,ct)*8,.023*ct)
      obj.updateMatrix()
      list[type].push(obj.matrix.clone())
      trunks.setMatrixAt(i,obj.matrix)
    })
    trunks.layers.enable(1);group.add(trunks)
    const batches=[]
    list.forEach((matrices,v)=>{
      if(!matrices.length)return
      const m=new T.InstancedMesh(meshes[0][v],bough,matrices.length)
      matrices.forEach((mat,i)=>m.setMatrixAt(i,mat))
      m.layers.enable(1);m.userData.variant=v
      group.add(m);batches.push(m)
    })
    return z=>{
      const tier=z>-74?0:z>-190?1:2
      trunks.castShadow=z>-96
      for(const b of batches){
        b.geometry=meshes[tier][b.userData.variant]
        b.castShadow=z>-96
        b.receiveShadow=z>-145
      }
    }
  }
}
