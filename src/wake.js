import * as T from 'three'
import {curb,spine} from './streets'

// Keep drops in street coordinates as the render origin moves with the car.
export function tireWake(scene){
  const count=3300,drops=[],points=new Float32Array(count*3),state=new Float32Array(count*3)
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
        gl_PointSize=clamp(drop.x*resolution/max(1.,-p.z),1.,90.);
        params=drop;
      }`,
    fragmentShader:`
      varying vec3 params;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float falloff=pow(max(0.,1.-r*r),2.);
        vec3 rain=mix(vec3(.23,.46,.86),vec3(.86,.20,.42),params.z);
        if(params.x>.05)rain=mix(rain,vec3(.55,.64,.8),.53);
        gl_FragColor=vec4(rain,falloff*params.y);
      }`
  })
  const mist=new T.Points(geometry,material);mist.frustumCulled=false;mist.layers.set(2);scene.add(mist)
  for(let i=0;i<count;i++)drops.push({life:0})
  let index=0,last=0,carry=0
  return (s,root,dt,wet,res,fleet,quality)=>{
    mist.visible=wet>0
    if(!mist.visible){
      if(index)for(const p of drops)p.life=0
      index=carry=0
      return
    }
    material.uniforms.resolution.value=res
    const rate=wet*(quality===2?.42:1)
    const slip=Math.min(1,Math.abs(s.slip)*4+(s.drifting?.25:0))
    const speed=Math.min(1,s.speed*.032)
    if(Math.abs(last-s.d)>12||!s.d)for(const p of drops)p.life=0
    last=s.d
    carry+=dt*speed*(1150+1600*slip)*rate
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
      p.strength=(fine?1.25:.31)*(.47+slip)*speed
      p.tint=.5+.32*side
      p.mist=!fine
    }
    // Spawn two plumes behind the actual rear axle, including oncoming
    // traffic. Fine ballistic drops fall faster than the entrained mist.
    for(const c of fleet){
      const distance=Math.hypot(c.d-s.d,c.x-root.position.x)
      if(distance>62||c.speed<4)continue
      const intensity=Math.min(1,(c.speed-4)/26)
      c.spray=(c.spray||0)+dt*rate*intensity*(1-distance/65)*550
      const x=c.dir*Math.sin(c.angle+c.rotation),z=c.dir*Math.cos(c.angle+c.rotation)
      while(c.spray>=1){
        c.spray--
        const side=Math.random()<.5?-1:1,cloud=Math.random()<.46
        const p=drops[index++%count],back=1.55+Math.random()*.63
        p.x=c.x-x*back+z*side*.83
        p.d=c.d-z*back-x*side*.83
        p.y=.09+Math.random()*.065
        const speed=c.speed*(.22+.32*Math.random())
        p.vx=x*speed+z*side*(.6+Math.random()*2.2)+c.vx*.35
        p.vz=z*speed-x*side*(.6+Math.random()*2.2)
        p.up=(1.1+Math.random()*2.3)*intensity
        p.mist=cloud
        p.life=.28+Math.random()*.51
        p.size=cloud?.16+.22*Math.random():.012+.024*Math.random()
        p.strength=intensity*(cloud?.24:.95)
        p.tint=c.dir===1?.8:.16
      }
    }
    let visible=0
    for(let i=0;i<count;i++){
      const p=drops[i]
      if(p.life<=0)continue
      p.life-=dt;p.x+=p.vx*dt;p.d+=p.vz*dt;p.y+=p.up*dt
      p.up-=dt*(p.mist?4.7:9.81)
      if(p.mist){p.size+=dt*1.03;p.strength*=1-Math.min(1,dt*2.6)}
      if(p.y<.19&&p.y<curb(p.d,p.x-spine(p.d))){p.life=0;continue}
      const j=visible++*3
      points[j]=p.x;points[j+1]=p.y;points[j+2]=s.d-p.d
      state[j]=p.size;state[j+1]=Math.max(0,p.life)*p.strength;state[j+2]=p.tint
    }
    geometry.setDrawRange(0,visible)
    for(const buffer of [position,data]){
      buffer.clearUpdateRanges()
      if(visible){buffer.addUpdateRange(0,visible*3);buffer.needsUpdate=true}
    }
  }
}
