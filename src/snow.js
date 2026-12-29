import * as T from 'three'
import {center,heading,point,grade,height,cos,sin,land,clamp} from './world'
import {sunDir,enabled} from './graphics'

export function snowfall(scene){
  const field=4100, spray=690, count=field+spray
  const data=new Float32Array(count*3),props=new Float32Array(count*3)
  const geom=new T.BufferGeometry()
  const position=new T.BufferAttribute(data,3),params=new T.BufferAttribute(props,3)
  geom.setAttribute('position',position);geom.setAttribute('params',params)
  const maxTrees=384
  const blockers=new T.DataTexture(new Float32Array(maxTrees*8),2,maxTrees,T.RGBAFormat,T.FloatType)
  const uniforms={sun:{value:sunDir},blockers:{value:blockers},treeCount:{value:0},
    travel:{value:0},car:{value:new T.Vector3()},dir:{value:new T.Vector2()},screenH:{value:800},trace:{value:true}}
  const vtx=`
    attribute vec3 params;
    varying float opacity;
    varying vec3 tint;
    uniform vec3 sun,car;
    uniform vec2 dir;
    uniform sampler2D blockers;
    uniform int treeCount;
    uniform float travel,screenH;
    uniform bool trace;
    // Each flake casts a shadow ray against the vehicle volume and tapered
    // collision proxies for the different whorls of each nearby spruce.
    float sunlight(vec3 p){
      vec3 o=p-car;
      vec3 lo=(vec3(-1.,0.,-2.1)-o)/sun,hi=(vec3(1.,1.34,2.1)-o)/sun;
      vec3 a=min(lo,hi),b=max(lo,hi);
      if(max(max(a.x,a.y),max(a.z,0.))<min(min(b.x,b.y),b.z))return 0.;
      for(int i=0;i<treeCount;i++){
        vec4 base=texelFetch(blockers,ivec2(0,i),0);
        base.z+=travel;
        vec3 rel=p-base.xyz;
        if(rel.z< -6.||rel.z>83.||rel.y>base.w)continue;
        vec4 tree=texelFetch(blockers,ivec2(1,i),0);
        float t=-dot(rel.xz,sun.xz)/dot(sun.xz,sun.xz);
        if(t<=0.)continue;
        vec3 q=rel+sun*t;
        float v=q.y/base.w;
        float radius=tree.z*(1.-v)*(.35+.19*fract(v*15.+tree.x));
        if(v>0.&&v<1.&&length(q.xz)<max(.074,radius))return 0.;
      }
      return 1.;
    }
    void main(){
      vec3 p=position;
      opacity=params.y;
      if(opacity<.001){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      float lit=trace?sunlight(p):.7;
      #ifdef SHADOW
        float h=p.y-params.z;
        p-=sun*(h/sun.y);
        opacity*=.54*lit*(1.-smoothstep(.1,1.9,h));
        tint=vec3(.045,.085,.16);
      #else
        vec2 offset=p.xz-car.xz;
        float reach=dot(dir,offset);
        float side=abs(dot(vec2(-dir.y,dir.x),offset));
        float glow=(1.-smoothstep(.1,1.,abs(side-.74)/max(.1,reach*.19)))*smoothstep(1.,3.,reach)*(1.-smoothstep(7.,19.,reach))*(1.-smoothstep(.8,2.5,abs(p.y-car.y)));
        tint=mix(vec3(.38,.5,.73),vec3(1.6,1.35,1.11),lit)+glow*vec3(1.3,1.55,2.);
      #endif
      vec4 v=modelViewMatrix*vec4(p,1.);
      opacity*=smoothstep(.4,2.,-v.z)*(1.-smoothstep(32.,57.,-v.z));
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(params.x*screenH/max(.01,-v.z),.78,14.);
    }`
  for(const shadow of [true,false]){
    const mat=new T.ShaderMaterial({
      vertexShader:vtx,uniforms,defines:shadow?{SHADOW:1}:{},
      fragmentShader:`varying float opacity; varying vec3 tint;
      void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(tint,opacity*(1.-smoothstep(.12,1.,r)));}`,
      transparent:true,depthWrite:false
    })
    const pts=new T.Points(geom,mat);pts.frustumCulled=false;pts.renderOrder=shadow?2:3
    pts.layers.set(2)
    scene.add(pts)
  }
  const random=Math.random
  const flakes=Array.from({length:field},()=>[random()*48-24,random()*15,random()*70-12,.27+random()*.41,.004+.013*random()])
  const dust=Array.from({length:spray},()=>({life:0}))
  let idx=0,time=0,origin=0
  return {uniforms,
    setTrees(list,d){
      const x=center(d)
      origin=d
      let i=0
      for(const t of list){
        const z=t[2]+d
        if(z>20||z< -135||t[0]>x+26||t[0]<x-49)continue
        blockers.image.data.set(t.slice(0,8),i*8)
        blockers.image.data[i*8+2]=z
        if(++i===maxTrees)break
      }
      blockers.needsUpdate=true;uniforms.treeCount.value=i
    },
    update(s,car,dt,screenHeight){
      time+=dt
      uniforms.travel.value=s.d-origin
      uniforms.screenH.value=screenHeight
      uniforms.car.value.copy(car.position)
      uniforms.dir.value.set(sin(s.yaw),-cos(s.yaw))
      const d=s.d
      for(let i=0;i<field;i++){
        const [x,y,z,fall,size]=flakes[i]
        const j=3*i,dist=((z-d+12)%70+70)%70-12
        const a=d+dist,b=x+.27*sin(time*1.14+i)+.13*cos(.9*time+i)
        const floor=height(a)+land(a,b)
        data[j]=center(a)+b
        data[j+1]=((y-time*fall)%15+15)%15+height(a)-.4
        data[j+2]=-dist
        props[j]=size
        props[j+1]=data[j+1]<floor||!s.snow?0:fall*.94
        props[j+2]=floor+.045
      }
      const rate=(s.speed*.44+Math.abs(s.lateral)*2+(s.grip<.9?24:0)+s.impact*120)*dt*18
      if(s.alt<.08&&enabled(8)&&s.speed>1)for(let j=0;j<rate;j++){
        const p=dust[idx++%spray],side=idx%2?1:-1
        p.x=car.position.x+side*.91*cos(s.yaw)-sin(s.yaw)*1.49
        p.z=car.position.z+side*.91*sin(s.yaw)+cos(s.yaw)*1.49
        p.y=car.position.y+.105
        p.vx=side*(.4+random()*3)+s.lateral*.54
        p.vy=random()*(2.4+Math.abs(s.lateral)*.19+s.impact*3.3)
        p.vz=random()*4-s.speed*.55
        p.life=.38+random()*.39
        p.size=.005+random()**3*.061
      }
      for(let i=0;i<spray;i++){
        const p=dust[i],j=(field+i)*3
        p.life-=dt
        if(p.life<=0){props[j+1]=0;continue}
        p.x+=dt*p.vx;p.z+=(s.speed+p.vz)*dt;p.vy-=dt*8.7;p.y+=p.vy*dt
        const ground=height(d-p.z)
        data[j]=p.x;data[j+1]=p.y;data[j+2]=p.z
        props[j]=p.size
        props[j+1]=p.y<ground?0:p.life*(p.size>.026?.49:1.05)
        props[j+2]=ground+.035
      }
      position.needsUpdate=params.needsUpdate=true
    }
  }
}
