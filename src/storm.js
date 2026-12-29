import * as T from 'three'
import {fx} from './graphics'

// Wrap a world-space rain volume around the moving origin. Each drop
// stretches along its velocity relative to the driver during the exposure.
export function downpour(scene,camera){
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3))
  geo.setIndex([0,1,2,2,1,3])
  const count=19500,seed=new Float32Array(count*4)
  for(let i=0;i<seed.length;i++)seed[i]=Math.random()
  geo.setAttribute('seed',new T.InstancedBufferAttribute(seed,4))
  const uniforms={storm:fx.storm,clock:fx.cloudTime,offset:{value:0},velocity:{value:new T.Vector2()},resolution:{value:new T.Vector2()}}
  const rain=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec4 seed;
      uniform float clock,offset;
      uniform vec2 velocity,resolution;
      uniform vec3 storm;
      varying vec2 strip;
      varying float opacity,shade;
      void main(){
        float t=clock;
        vec3 box=vec3(44.,14.,50.);
        vec3 fall=vec3(1.85+seed.z*1.4,-10.-5.*seed.w,.87);
        vec3 p=seed.xyz*box+fall*t+vec3(0.,0.,offset);
        vec3 corner=vec3(cameraPosition.x-22.,0.,cameraPosition.z-25.);
        p=corner+mod(p-corner,box);
        vec3 delta=(fall-vec3(velocity.x,0.,velocity.y))*(.013+.009*seed.w);
        vec4 a=projectionMatrix*viewMatrix*vec4(p,1.);
        vec4 b=projectionMatrix*viewMatrix*vec4(p-delta,1.);
        vec2 dir=(a.xy/max(.01,a.w)-b.xy/max(.01,b.w))*resolution;
        vec2 normal=vec2(-dir.y,dir.x)/max(.001,length(dir));
        vec4 clip=mix(a,b,position.y);
        clip.xy+=normal*position.x*(.92+.86*seed.w)*clip.w/resolution;
        gl_Position=clip;
        strip=position.xy;
        float dist=length(cameraPosition-p);
        opacity=smoothstep(.9,3.1,dist)*(1.-smoothstep(7.,24.,dist))*(.062+.21*pow(seed.w,3.));
        opacity*=.6+.4*storm.x;
        shade=seed.y;
      }`,
    fragmentShader:`
      uniform vec3 storm;
      varying vec2 strip;
      varying float opacity,shade;
      void main(){
        float shape=(1.-strip.x*strip.x)*sin(3.14159*strip.y);
        vec3 color=mix(vec3(.31,.57,.86),vec3(.82,.58,.8),shade)+storm.y*.48;
        gl_FragColor=vec4(color,opacity*shape);
      }`
  }))
  rain.layers.set(2);camera.layers.enable(2)
  rain.frustumCulled=false;rain.renderOrder=4;scene.add(rain)
  let until=2.5,age=10,delay=0,power=0
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  function step(dt,mode){
    const storm=fx.storm.value
    storm.x=mode===2?1:mode===1?.52:0
    if(mode!==2){age=10;delay=0;until=2.5;storm.y=0;return 0}
    until-=dt;age+=dt
    if(until<=0){
      age=0;until=6+Math.random()*7
      power=.62+Math.random()*.38
      const forward=camera.getWorldDirection(new T.Vector3())
      storm.z=Math.atan2(forward.x,-forward.z)+(Math.random()-.5)*.22
      delay=.45+Math.random()*1.48
    }
    storm.y=reduced?0:power*(1-Math.exp(-age*48))*Math.exp(-age*3.5)
    if(delay>0){
      delay-=dt
      if(delay<=0)return .95+power*.56
    }
    return 0
  }
  function draw(s,quality,w,h){
    const density=fx.storm.value.x
    rain.visible=density>0
    geo.instanceCount=Math.round([14200,10200,7200,count][quality]*density)
    uniforms.offset.value=s.d%50
    uniforms.velocity.value.set(s.forward*Math.sin(s.yaw)+s.sideSpeed*Math.cos(s.yaw),-s.forward*Math.cos(s.yaw)+s.sideSpeed*Math.sin(s.yaw))
    uniforms.resolution.value.set(w,h)
  }
  return {step,draw,rain}
}
