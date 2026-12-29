import * as T from 'three'
import {curb,spine} from './streets'

// Keep drops in street coordinates as the render origin moves with the car.
export function tireWake(scene){
  const count=1450,drops=[],points=new Float32Array(count*3),state=new Float32Array(count*3)
  const geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(points,3),data=new T.BufferAttribute(state,3)
  geometry.setAttribute('position',position);geometry.setAttribute('drop',data)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{resolution:{value:900}},
    vertexShader:`
      uniform float resolution;
      attribute vec3 drop;
      varying vec3 params;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(drop.x*resolution/max(1.,-p.z),1.,52.);
        params=drop;
      }`,
    fragmentShader:`
      varying vec3 params;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float falloff=pow(max(0.,1.-r*r),2.);
        vec3 rain=mix(vec3(.16,.43,.87),vec3(.86,.15,.37),params.z);
        gl_FragColor=vec4(rain,falloff*params.y);
      }`
  })
  const mist=new T.Points(geometry,material);mist.frustumCulled=false;scene.add(mist)
  for(let i=0;i<count;i++)drops.push({life:0})
  let index=0,last=0,carry=0
  return (s,root,dt,on,res)=>{
    mist.visible=on
    if(!on)return
    material.uniforms.resolution.value=res
    const slip=Math.min(1,Math.abs(s.slip)*4+(s.drifting?.25:0))
    const speed=Math.min(1,s.speed*.032)
    if(Math.abs(last-s.d)>12||!s.d)for(const p of drops)p.life=0
    last=s.d
    carry+=dt*speed*(1150+1600*slip)
    const a=Math.sin(s.yaw),b=Math.cos(s.yaw)
    while(carry>=1){
      carry--
      const p=drops[index++%count],side=index%2?1:-1
      const fine=Math.random()>.17
      p.x=root.position.x+side*.87*b-1.53*a
      p.d=s.d-side*.87*a-1.53*b
      p.y=root.position.y+.05
      p.vx=s.forward*a*.4+side*(1+Math.random()*3)+s.sideSpeed*.67
      p.vz=s.forward*b*.44-1-Math.random()*3
      p.up=Math.random()*(2.2+slip*2.25)*speed
      p.life=.24+Math.random()*.38
      p.size=fine?.006+Math.random()*.019:.08+Math.random()*.19
      p.strength=(fine?.96:.16)*(.39+slip)*speed
      p.tint=.5+.32*side
    }
    for(let i=0;i<count;i++){
      const p=drops[i],j=i*3
      if(p.life<=0){state[j+1]=0;continue}
      p.life-=dt;p.x+=p.vx*dt;p.d+=p.vz*dt;p.y+=p.up*dt;p.up-=dt*9.81
      if(p.y<curb(p.d,p.x-spine(p.d)))p.life=0
      points[j]=p.x;points[j+1]=p.y;points[j+2]=s.d-p.d
      state[j]=p.size;state[j+1]=Math.max(0,p.life)*p.strength;state[j+2]=p.tint
    }
    position.needsUpdate=data.needsUpdate=true
  }
}
