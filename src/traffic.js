import * as T from 'three'
import binary from '../assets/fleet.bin'
import {fx} from './graphics'
import {route,center,clamp,radial} from './world'
import {fork,tangent} from './streets'

// Each model has a near mesh and a second mesh for distance. A single
// material ID per vertex keeps the entire fleet to six geometry batches.
function models(){
  const data=new DataView(binary.buffer,binary.byteOffset,binary.byteLength)
  let p=0
  return Array.from({length:6},()=>{
    const n=data.getUint32(p,true),m=data.getUint32(p+4,true)
    p+=8
    const geo=new T.BufferGeometry()
    const xyz=new Float32Array(n*3),norm=new Int8Array(n*3),kind=new Uint8Array(n)
    for(let j=0;j<n;j++,p+=12){
      for(let k=0;k<3;k++){
        xyz[j*3+k]=data.getInt16(p+k*2,true)*.0001
        norm[j*3+k]=data.getInt8(p+6+k)
      }
      kind[j]=data.getUint8(p+9)
    }
    geo.setAttribute('position',new T.BufferAttribute(xyz,3))
    geo.setAttribute('normal',new T.BufferAttribute(norm,3,true))
    geo.setAttribute('kind',new T.BufferAttribute(kind,1))
    geo.setAttribute('braking',new T.InstancedBufferAttribute(new Float32Array(72),1))
    geo.setIndex(new T.BufferAttribute(new Uint32Array(binary.buffer,binary.byteOffset+p,m),1))
    p+=m*4
    return geo
  })
}
const palette=[0xe2ecfb,0x8e98ab,0x141925,0x283348,0xa41226,0xdde2e6,0x2c65b6,0x985332,0x0c615c,0x625993,0xe6ac37].map(c=>new T.Color(c))
function paint(){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{sky:fx.citySky},vertexShader:`
    attribute float kind,braking;
    varying vec3 N,E;
    varying float y;
    flat varying vec3 tint;
    flat varying float part,brake;
    void main(){
      mat4 M=modelMatrix*instanceMatrix;
      vec4 pos=M*vec4(position,1.);
      E=cameraPosition-pos.xyz;
      N=mat3(M)*normal;
      tint=instanceColor;
      y=position.y;part=kind;brake=braking;
      gl_Position=projectionMatrix*viewMatrix*pos;
    }`,fragmentShader:`
    uniform sampler2D sky;
    varying vec3 N,E;
    varying float y;
    flat varying vec3 tint;
    flat varying float part,brake;
    void main(){
      vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.),v=normalize(E),r=reflect(-v,n);
      vec2 uv=vec2(.5+atan(r.x,-r.z)*.37,.16+.39*r.y);
      uv.x=1.-abs(mod(uv.x,2.)-1.);
      vec3 env=texture2D(sky,clamp(uv,.002,.998),2.).rgb;
      float fres=pow(1.-abs(dot(v,n)),3.);
      vec3 base=part<.5?tint:part==3.?vec3(.33,.39,.47):vec3(.015,.021,.032);
      float light=.28+.44*max(0.,n.y)+.26*max(0.,n.z);
      vec3 c=base*light*vec3(.94,.99,1.23);
      float gloss=part==2.?.38:part==3.?.48:part<.5?.20:.04;
      c+=(gloss+.38*fres)*env;
      c+=gloss*(.25+fres)*smoothstep(.60,.97,r.y)*vec3(.8,.86,.99);
      c*=smoothstep(.0,.42,y)*.75+.25;
      if(part==5.)c=vec3(1.4+brake*3.,.013,.009);
      if(part==6.)c=vec3(2.2,2.6,3.);
      if(part==7.)c=vec3(.51,.58,.66);
      gl_FragColor=vec4(mix(c,vec3(.041,.066,.13),.48*smoothstep(80.,315.,length(E))),1.);
    }`})
}
const laneX=(d,dir,lane)=>-dir*(fork(d)+9-3.6*lane)
export function traffic(scene){
  const fleet=[],mat=paint(),obj=new T.Object3D()
  function batch(geo,material,count){
    const b=new T.InstancedMesh(geo,material,count)
    b.frustumCulled=false;b.count=0
    b.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(b);return b
  }
  const batches=models().map(g=>batch(g,mat,72))
  const shadow=batch(new T.PlaneGeometry(3.28,6.57).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:radial(.37),transparent:true,color:0x01020a,opacity:.91,depthWrite:false}),72)
  const halo=batch(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:radial(2.4),transparent:true,blending:T.AdditiveBlending,depthWrite:false}),144)
  const red=new T.Color(0xff1006),white=new T.Color(0xe0efff)
  let density=38,id=0,seed=13,anchor=0
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function reset(n=density){density=n;fleet.length=id=0;seed=13}
  function spawn(s,initial){
    for(let j=0;j<36;j++){
      const dir=random()<.5?1:-1
      const lane=Math.floor(6*random())
      const fast=id%31===13
      const target=fast?41+random()*9:15.5+lane*1.84+random()*4
      const delta=initial?random()*420-124:dir>0&&s.forward<target?-120-random()*12:288+random()*15
      const d=s.d+delta
      if(Math.abs(delta)<13||fleet.some(o=>o.dir===dir&&Math.abs(o.d-d)<13&&Math.abs(o.lane-lane)<1))continue
      const model=fast?1:Math.floor(random()*3)
      fleet.push({id:id++,model,dir,d,lane,goal:lane,fast,target,speed:target,color:palette[Math.floor(random()*palette.length)],timer:1+random()*4,contact:0,brake:0})
      return
    }
  }
  function step(s,dt){
    if(route!==3||!density)return
    const init=!fleet.length||Math.abs(s.d-anchor)>160
    if(init)fleet.length=0
    anchor=s.d
    for(let i=fleet.length-1;i>=0;i--){
      const z=fleet[i].d-s.d
      if(z>310||z< -141)fleet.splice(i,1)
    }
    for(let j=fleet.length;j<density;j++)spawn(s,init)
    const playerX=center(s.d)+s.x
    for(const c of fleet){
      const {dir,d}=c
      c.timer-=dt;c.contact=Math.max(0,c.contact-dt)
      let gap=1e3,lead=c.target
      const playerLane=(fork(s.d)+9+dir*s.x)/3.6
      const ahead=dir*(s.d-d)
      if(ahead>0&&dir===1&&Math.abs(playerLane-c.lane)<.57){gap=ahead;lead=s.forward}
      for(const o of fleet){
        if(o===c||o.dir!==dir||Math.abs(c.lane-o.lane)>.69)continue
        const diff=dir*(o.d-d)
        if(diff>0&&diff<gap){gap=diff;lead=o.speed}
      }
      const follow=6+c.speed*(c.fast?.55:1.15)
      if(c.timer<=0&&c.goal===c.lane&&(gap<follow+10||c.fast)){
        const first=random()<.5?1:-1
        for(const side of [first,-first]){
          const lane=c.lane+side
          if(lane<0||lane>5||Math.abs(ahead)<18&&Math.abs(playerLane-lane)<.75)continue
          if(fleet.some(o=>o!==c&&o.dir===dir&&Math.abs(o.d-d)<(c.fast?17:30)&&(Math.abs(o.goal-lane)<.8||Math.abs(o.lane-lane)<.8)))continue
          c.goal=lane;break
        }
        c.timer=c.fast?1.7+random()*3:4+random()*7
      }
      const turn=clamp((c.goal-c.lane)*4,c.fast?-1.24:-.55,c.fast?1.24:.55)
      c.lane=Math.abs(c.goal-c.lane)<.006?c.goal:c.lane+turn*dt
      const desired=Math.min(c.target,Math.max(0,lead+(gap-follow)*.68))
      const delta=clamp((desired-c.speed)*1.9,-10,c.fast?6:2.4)
      c.speed=Math.max(0,c.speed+dt*delta)
      c.brake=delta< -1.3?1:Math.max(0,c.brake-3*dt)
      c.angle=tangent(d,-dir)+Math.atan(3.6*turn/Math.max(c.speed,14))
      c.d+=dir*dt*c.speed*Math.cos(c.angle)
      c.x=center(c.d)+laneX(c.d,dir,c.lane)
      const dx=playerX-c.x,dz=s.d-c.d
      if(Math.abs(dz)>5||Math.abs(dx)>6||c.contact)continue
      const co=Math.cos(c.angle),sn=Math.sin(c.angle)
      const lateral=dx*co-dz*sn,long=dx*sn+dz*co
      if(Math.abs(lateral)>1.91||Math.abs(long)>4.61)continue
      // Exchange normal speed and preserve the tangential component.
      const side=Math.sign(lateral)||1
      const rel=s.yaw-c.angle
      const speed=s.forward*Math.cos(rel)-s.sideSpeed*Math.sin(rel)
      if(1.91-Math.abs(lateral)<4.61-Math.abs(long)){
        s.sideSpeed+=side*1.8
        s.x+=side*.045
        c.goal=clamp(Math.round(c.lane)-dir*side,0,5)
        c.contact=.22
      }else if((speed-dir*c.speed)*long<0){
        if(dir>0){
          const impulse=clamp((speed-c.speed)*.54,-5,26)
          s.forward=Math.max(0,s.forward-impulse)
          c.speed+=impulse
          c.contact=.27
        }else{
          s.forward*=.24;c.speed*=.26
          s.sideSpeed+=side*3
          c.contact=1.4
          c.goal=clamp(Math.round(c.lane)+side,0,5)
        }
      }else continue
      s.hit=Math.max(s.hit,.54)
    }
  }
  function show(s){
    for(const b of batches)b.count=0
    shadow.count=halo.count=0
    if(route===3)for(const c of fleet){
      const z=s.d-c.d,dist=Math.hypot(z,c.x-center(s.d)-s.x)
      const b=batches[2*c.model+(dist>26?1:0)]
      obj.position.set(c.x,.015,z)
      obj.rotation.set(0,-c.angle+(c.dir<0?Math.PI:0),0)
      obj.scale.setScalar(1);obj.updateMatrix()
      b.setMatrixAt(b.count,obj.matrix);b.setColorAt(b.count,c.color)
      b.geometry.attributes.braking.setX(b.count++,c.brake)
      obj.position.y=.028;obj.updateMatrix()
      shadow.setMatrixAt(shadow.count++,obj.matrix)
      const back=c.dir*(z-5)<0
      for(const side of [-1,1]){
        const x=side*(c.model===2?.81:.693),end=c.dir*(back?1:-1)*(c.model===2?2.27:2.345)
        obj.position.set(c.x+x*Math.cos(c.angle)-end*Math.sin(c.angle),back?(c.model===2?.51:.83):.72,z+end*Math.cos(c.angle)+x*Math.sin(c.angle))
        const w=back?.89+.56*c.brake:1.46
        obj.scale.set(w,w*.66,1);obj.updateMatrix()
        halo.setMatrixAt(halo.count,obj.matrix);halo.setColorAt(halo.count++,back?red:white)
      }
    }
    for(const b of [...batches,shadow,halo]){
      b.visible=b.count>0
      if(!b.visible)continue
      b.instanceMatrix.needsUpdate=true
      if(b.instanceColor)b.instanceColor.needsUpdate=true
      if(b.material===mat)b.geometry.attributes.braking.needsUpdate=true
    }
  }
  return {step,show,reset,fleet}
}
