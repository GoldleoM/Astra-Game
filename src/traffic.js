import * as T from 'three'
import binary from '../assets/fleet.bin'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {pursuit} from './pursuit'
import {resolveContact,steerAcross,patrolContact} from './contact'
import {harborSprint} from './sprint'
import {fx} from './graphics'
import {route,center,clamp,radial} from './world'
import {fork,tangent} from './streets'

// Front axle, rear axle, tire radius and half-track in vehicle coordinates.
const axles=[[-1.522,1.315,.324,.818],[-1.552,1.39,.354,.879],[-1.58,1.328,.335,.761]]
function models(){
  const header=new DataView(binary.buffer,binary.byteOffset,binary.byteLength)
  let p=0
  return Array.from({length:9},(_,id)=>{
    const n=header.getUint32(p,true),m=header.getUint32(p+4,true)
    const vs=header.getUint32(p+8,true),is=header.getUint32(p+12,true)
    p+=16
    const vertices=new Uint8Array(n*12),indices=new Uint32Array(m)
    MeshoptDecoder.decodeVertexBuffer(vertices,n,12,binary.subarray(p,p+vs))
    p+=vs
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer),m,4,binary.subarray(p,p+is))
    p+=is
    const data=new DataView(vertices.buffer)
    const geo=new T.BufferGeometry()
    const xyz=new Float32Array(n*3),norm=new Int8Array(n*3),kind=new Uint8Array(n)
    const axle=axles[Math.floor(id/3)]
    const pivots=new Float32Array(n*3)
    for(let j=0,p=0;j<n;j++,p+=12){
      for(let k=0;k<3;k++){
        xyz[j*3+k]=data.getInt16(p+k*2,true)*.0001
        norm[j*3+k]=data.getInt8(p+6+k)
      }
      kind[j]=data.getUint8(p+9)
      const x=xyz[j*3],y=xyz[j*3+1],z=xyz[j*3+2]
      const cz=z<0?axle[0]:axle[1]
      if([1,3,4].includes(kind[j])&&Math.abs(x)>.59&&
         (z-cz)**2+(y-axle[2])**2<(axle[2]+.009)**2){
        pivots[j*3]=Math.sign(x)*axle[3]
        pivots[j*3+1]=axle[2];pivots[j*3+2]=cz
      }
    }
    geo.setAttribute('position',new T.BufferAttribute(xyz,3))
    geo.setAttribute('normal',new T.BufferAttribute(norm,3,true))
    geo.setAttribute('kind',new T.BufferAttribute(kind,1))
    geo.setAttribute('braking',new T.InstancedBufferAttribute(new Float32Array(74*2),2))
    geo.setAttribute('pivot',new T.BufferAttribute(pivots,3))
    geo.setAttribute('motion',new T.InstancedBufferAttribute(new Float32Array(74*4),4))
    geo.setIndex(new T.BufferAttribute(indices,1))
    return geo
  })
}
const palette=[0xe2ecfb,0x8e98ab,0x141925,0x283348,0xa41226,0xdde2e6,0x2c65b6,0x985332,0x0c615c,0x625993,0xe6ac37].map(c=>new T.Color(c))
function paint(probe){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{sky:fx.citySky,probe},vertexShader:`
    attribute vec3 pivot;
    attribute vec4 motion;
    mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    attribute float kind;
    attribute vec2 braking;
    varying vec3 N,E,P;
    varying float y;
    flat varying vec3 tint;
    flat varying float part,brake,modelId;
    void main(){
      mat4 M=modelMatrix*instanceMatrix;
      vec3 p=position,n=normal;
      if(pivot.y>0.){
        p-=pivot;
        mat2 wheel=spin(motion.x);
        p.yz=wheel*p.yz;n.yz=wheel*n.yz;
        if(pivot.z<0.){
          mat2 steer=spin(motion.y);
          p.xz=steer*p.xz;n.xz=steer*n.xz;
        }
        p+=pivot;
      }else{
        p.y+=motion.z*p.z+motion.w*p.x;
      }
      vec4 pos=M*vec4(p,1.);
      E=cameraPosition-pos.xyz;P=position;
      N=mat3(M)*n;
      tint=instanceColor;
      y=position.y;part=kind;brake=braking.x;modelId=braking.y;
      gl_Position=projectionMatrix*viewMatrix*pos;
    }`,fragmentShader:`
    uniform sampler2D sky;
    uniform samplerCube probe;
    varying vec3 N,E,P;
    varying float y;
    flat varying vec3 tint;
    flat varying float part,brake,modelId;
    float lineMask(float d,float width){
      float aa=clamp(fwidth(d)*.58,.001,.06);
      return 1.-smoothstep(width-aa,width+aa,abs(d));
    }
    vec3 tailLens(vec3 env,float fres){
      float x=abs(P.x),h=P.y;
      float u=clamp((x-.39)*2.35,0.,1.);
      float side=1.-smoothstep(.72,.91,x);
      // Distinct light guides follow the lens geometry of each car.
      float led;
      if(modelId<.5){
        float upper=lineMask(h-(.902+.017*u),.011);
        float lower=lineMask(h-(.737+.049*u),.009);
        led=max(max(upper,lower),lineMask(x-.774+.28*(h-.84),.013));
      }else if(modelId<1.5){
        float ring=length(vec2((x-.657)/.146,(h-.918)/.068));
        led=lineMask((ring-.916)*.08,.011);
      }else{
        float elbow=.81+.058*smoothstep(.45,.76,x);
        led=max(lineMask(h-elbow,.012),lineMask(h-elbow-.036,.006)*smoothstep(.44,.60,x));
      }
      float segments=.52+.48*smoothstep(-.63,-.1,cos(236.*x));
      float stop=brake*lineMask(h-(modelId==1.?.912:.857),.026)*segments;
      float optics=.50+.25*cos(338.*h)+.25*sin(292.*x);
      float bulb=(.95*led+1.52*stop)*(.62+.38*side);
      vec3 lens=vec3(.056+.039*optics,.001,.003)+env*(.046+.18*fres);
      if(h<.66)return lens*.51;
      return lens+vec3(.12,.001,.002)*side+vec3(1.,.008,.003)*bulb+vec3(.62,.046,.009)*bulb*bulb;
    }
    void main(){
      vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.),v=normalize(E),r=reflect(-v,n);
      vec2 uv=vec2(.5+atan(r.x,-r.z)*.37,.16+.39*r.y);
      uv.x=1.-abs(mod(uv.x,2.)-1.);
      vec3 env=texture2D(sky,clamp(uv,.002,.998),2.).rgb;
      vec3 reflected=textureLod(probe,r,part==2.?2.1:2.7).rgb;
      env=mix(env,reflected/(1.+.44*reflected),1.-smoothstep(14.,60.,length(E)));
      float fres=pow(1.-abs(dot(v,n)),3.);
      vec3 base=part<.5?tint:part==3.?vec3(.33,.39,.47):vec3(.015,.021,.032);
      float light=.23+.46*max(0.,n.y)+.23*max(0.,n.z);
      vec3 c=base*light*vec3(.94,.99,1.23);
      float gloss=part==2.?.34:part==3.?.6:part<.5?.31:.018;
      c+=(gloss+.42*fres)*env;
      float thin=pow(max(0.,r.y),32.);
      c+=gloss*thin*vec3(.89,.93,1.22);
      c+=gloss*(.25+fres)*smoothstep(.60,.97,r.y)*vec3(.8,.86,.99);
      c*=smoothstep(.0,.42,y)*.75+.25;
      // A lacquered lens, fine horizontal louvres and recessed LED strips.
      float band=1.-smoothstep(.012,.036,abs(mod(P.y+.18*abs(P.x),.105)-.0525));
      if(part==5.)c=tailLens(env,fres);
      if(part==6.)c=env*.26+vec3(.73,.84,1.)*(.43+.09*cos(260.*P.y)+2.5*band);
      if(part<.5||part==2.){
        c+=vec3(.58,.75,1.)*.40*pow(max(0.,dot(r,normalize(vec3(-.7,.5,-.37)))),32.);
        c+=vec3(1.,.17,.42)*.34*pow(max(0.,dot(r,normalize(vec3(.74,.33,-.52)))),28.);
      }
      if(modelId==3.&&part<.5){
        float door=step(abs(P.z),1.13)*step(.41,y)*step(y,1.06)*step(.79,abs(P.x));
        c+=door*vec3(.58,.65,.79)*light;
        c+=door*lineMask(y-.54,.048)*vec3(.03,.22,.53);
      }
      if(part==7.)c=vec3(.51,.58,.66);
      gl_FragColor=vec4(mix(c,vec3(.041,.066,.13),.48*smoothstep(80.,315.,length(E))),1.);
    }`})
}
const laneX=(d,dir,lane)=>-dir*(fork(d)+9-3.6*lane)
export async function traffic(scene,probe){
  await MeshoptDecoder.ready
  const chase=pursuit(scene)
  const sprint=harborSprint(scene)
  const fleet=[],mat=paint(probe),obj=new T.Object3D()
  function batch(geo,material,count){
    const b=new T.InstancedMesh(geo,material,count)
    b.frustumCulled=false;b.count=0
    b.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(b);return b
  }
  const batches=models().map(g=>batch(g,mat,74))
  const shadow=batch(new T.PlaneGeometry(3.28,6.57).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:radial(.37),transparent:true,color:0x01020a,opacity:.91,depthWrite:false}),74)
  const halo=batch(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:radial(2.4),transparent:true,blending:T.AdditiveBlending,depthWrite:false}),148)
  const white=new T.Color(0xe0efff)
  let density=38,id=0,seed=13,anchor=0
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function reset(n=density){chase.reset();sprint.reset();density=n;fleet.length=id=0;seed=13}
  function addCar(model,dir,d,lane,fast,target){
    const c={id:id++,model,dir,d,lane,goal:lane,fast,target,speed:target,color:palette[Math.floor(random()*palette.length)],timer:1+random()*4,contact:0,brake:0,
      mass:[1520,2110,1740][model],vx:0,vd:0,offset:0,spin:0,rotation:0,yawRate:0,steer:0,dive:0,roll:0,
      crossSpeed:0,crossAccel:0,reaction:1.62+.45*random()}
    fleet.push(c)
    return c
  }
  function spawn(s,initial,rivals){
    for(let j=0;j<36;j++){
      const dir=random()<.5?1:-1
      const lane=Math.floor(6*random())
      const fast=id%31===13
      const target=fast?41+random()*9:15.5+lane*1.84+random()*4
      const delta=initial?random()*420-124:dir>0&&s.forward<target?-120-random()*12:288+random()*15
      const d=s.d+delta
      // The stream is centered on the player. A faster racer may already
      // be at its leading edge when a replacement car is added.
      if(!initial&&rivals?.some(o=>o.cpu&&o.difficulty>1&&!o.finished&&Math.abs(o.d-d)<62&&
        (o.crossing||o.branch===-dir&&Math.abs(o.lane-lane)<1.1)))continue
      if(Math.abs(delta)<13||fleet.some(o=>o.dir===dir&&Math.abs(o.d-d)<13&&Math.abs(o.lane-lane)<1))continue
      const model=fast?2:Math.floor(random()*3)
      addCar(model,dir,d,lane,fast,target)
      return
    }
  }
  function step(s,dt,racing=false,coasting=false,rivals=null){
    if(route!==3||!density){s.chase=chase.state;s.sprint=sprint.state;return}
    const init=!fleet.length||Math.abs(s.d-anchor)>160
    if(init){fleet.length=0;sprint.reset()}
    anchor=s.d
    for(let i=fleet.length-1;i>=0;i--){
      const z=fleet[i].d-s.d
      if(!fleet[i].racer&&(z>310||z< -141))fleet.splice(i,1)
    }
    for(let j=fleet.length;j<density;j++)spawn(s,init,rivals)
    const rel=s.yaw-tangent(s.d,s.x<0?-1:1)
    const longitudinal=s.forward*Math.cos(rel)-s.sideSpeed*Math.sin(rel)
    const lateral=s.forward*Math.sin(rel)+s.sideSpeed*Math.cos(rel)
    const predicted=clamp(.59*lateral+.7*s.steer*Math.min(1,s.speed/13),-5.6,5.6)/3.6
    const split=fork(s.d)
    for(const c of fleet){
      const {dir,d}=c
      c.timer-=dt;c.contact=Math.max(0,c.contact-dt);c.scrape=Math.max(0,(c.scrape||0)-dt)
      let gap=1e3,lead=c.target
      let playerLane=(split+9+dir*s.x)/3.6
      let ahead=dir*(s.d-d),future=playerLane+dir*predicted
      let relative=c.speed-dir*longitudinal
      // Traffic responds to the most imminent approach in its lane. A
      // projection of a saved run has no physical presence.
      if(rivals?.length){
        let threat=Math.abs(playerLane-c.lane)<1.1?Math.abs(ahead)/Math.max(1,Math.abs(relative)):Infinity
        for(const o of rivals){
          if(!o.cpu||o.finished||o.difficulty<=1||o.branch!==-dir||o.d>d-6||o.d<d-150)continue
          const closing=o.speed-dir*c.speed
          if(closing<6||Math.abs(o.lane-c.lane)>.83||o.goal!==Math.round(o.lane))continue
          const eta=(d-o.d)/closing
          if(eta>=threat||eta>2.15)continue
          threat=eta;playerLane=o.lane;future=o.goal
          relative=-dir*closing;ahead=dir*(o.d-d)
        }
      }
      const inPath=lane=>lane>Math.min(playerLane,future)-.62&&lane<Math.max(playerLane,future)+.62
      const approaching=ahead>0&&ahead<Math.max(32,relative*2.3+10)&&inPath(c.lane)
      const yielding=!c.racer&&ahead< -7&&ahead> -Math.min(75,15-relative*1.65)&&relative< -6&&inPath(c.lane)
      if(ahead>0&&inPath(c.lane)){
        gap=ahead
        lead=Math.max(0,dir*longitudinal-8*s.braking)
      }
      const ttc=(Math.abs(ahead)-4.9)/Math.max(.01,Math.sign(ahead)*relative)
      const crossing=Math.abs(ahead)<9&&Math.abs(predicted)>.43&&Math.abs(future-c.lane)<Math.abs(playerLane-c.lane)
      const danger=inPath(c.lane)&&((ttc>0&&ttc<c.reaction&&Math.abs(relative)>5)||crossing)
      c.panic=Math.max(0,(c.panic||0)-dt)
      const emergency=approaching&&(relative>6||s.braking>.46||Math.abs(predicted)>.38)
      const unsafe=lane=>inPath(lane)&&Math.abs(ahead)<Math.max(18,Math.abs(relative)*1.95+8)
      if(c.goal!==c.lane&&unsafe(c.goal)&&!inPath(Math.round(c.lane))&&!c.contact&&!c.scrape)c.goal=Math.round(c.lane)
      for(const o of fleet){
        if(o===c||o.dir!==dir||Math.abs(c.lane-o.lane)>.69)continue
        const diff=dir*(o.d-d)
        if(diff>0&&diff<gap){gap=diff;lead=o.speed}
      }
      const follow=6+c.speed*(c.racer?.37:c.fast?.55:1.15)
      // A collision course overrides the normal lane-change cooldown. Reserve
      // a lane only if the other vehicles will clear it during the maneuver.
      if(danger&&!c.contact&&!c.panic&&unsafe(c.goal)){
        c.panic=1.42;c.timer=3
        const first=future>=c.lane?-1:1
        for(const side of [first,-first]){
          const lane=Math.round(c.lane)+side
          if(lane<0||lane>5||unsafe(lane))continue
          if(fleet.some(o=>{
            if(o===c||o.dir!==dir||Math.min(Math.abs(o.lane-lane),Math.abs(o.goal-lane))>.83)return false
            const z=dir*(o.d-d),projected=z+(o.speed-c.speed)*.86
            return Math.min(Math.abs(z),Math.abs(projected))<9||z*projected<0
          }))continue
          c.goal=lane;break
        }
      }else if(!c.contact&&!c.panic&&c.goal===c.lane&&((c.racer&&gap<follow+38&&c.timer<2)||(c.timer<=0&&(gap<follow+10||c.fast))||((yielding||emergency)&&c.timer<=5))){
        const first=yielding?-1:emergency?(future>=c.lane?-1:1):random()<.5?1:-1
        for(const side of [first,-first]){
          const lane=c.lane+side
          if(lane<0||lane>5||unsafe(lane))continue
          if(fleet.some(o=>o!==c&&o.dir===dir&&Math.abs(o.d-d)<(c.fast?17:30)&&(Math.abs(o.goal-lane)<.8||Math.abs(o.lane-lane)<.8)))continue
          c.goal=lane;break
        }
        c.timer=c.racer?2.25:(yielding||emergency)?5.45:c.fast?1.7+random()*3:4+random()*7
      }
      const turn=steerAcross(c,3.6*(c.goal-c.lane),c.racer||c.panic||emergency||yielding,dt)
      c.lane=Math.abs(c.goal-c.lane)<.003&&!turn?c.goal:c.lane+turn*dt/3.6
      const room=Math.max(0,gap-5)
      const safe=Math.sqrt(lead*lead+15*room)
      const desired=Math.min(c.target+(yielding?3:0),safe,Math.max(0,lead+(gap-follow)*.68))
      const stop=danger&&ahead>0&&(unsafe(c.goal)||ttc<.74)
      // Let a shunted car roll out of the impact instead of commanding
      // full braking while the driver is trying to steer off its bumper.
      const pushed=(c.contact||c.scrape)&&ahead<0&&dir===1
      const delta=pushed?-.55:clamp(((stop?0:desired)-c.speed)*1.9,stop?-14:-10,(c.racer?9:c.fast?6:2.65)*1620/c.mass)
      c.speed=Math.max(0,c.speed+dt*delta)
      c.brake=delta< -1.3?1:Math.max(0,c.brake-3*dt)
      const heading=tangent(d,-dir),bend=(tangent(d+3,-dir)-tangent(d-3,-dir))/6
      c.angle=heading+Math.atan(turn/Math.max(c.speed,7))
      c.steer+=(clamp(dir*bend*2.84+c.crossAccel*2.84/Math.max(80,c.speed*c.speed),-.34,.34)-c.steer)*dt*7
      c.spin=(c.spin-dt*c.speed/axles[c.model][2])%(2*Math.PI)
      c.dive+=(-delta*.0017-c.dive)*dt*8
      c.roll+=(clamp(c.speed*c.speed*bend*.0016+c.yawRate*.02+c.crossAccel*.004,-.052,.052)-c.roll)*dt*7
      c.yawRate-=dt*(c.rotation*(c.contact?1:14)+c.yawRate*(c.contact?1.8:6))
      c.rotation+=c.yawRate*dt
      // Tire scrub limits sideways recovery. A heavy shunted vehicle
      // carries its impulse instead of snapping back to the lane spline.
      const recovery=c.contact?Math.min(3.3,8.6/Math.max(1,Math.hypot(c.vx,c.vd))):3.8
      const damping=Math.exp(-dt*recovery)
      c.vx*=damping;c.vd*=damping
      c.offset=(c.offset+c.vx*dt)*Math.exp(-dt*(c.scrape?0:c.contact?.15:1.24))
      c.d+=dt*(dir*c.speed*Math.cos(c.angle)+c.vd)
      c.x=center(c.d)+laneX(c.d,dir,c.lane)+c.offset
      const moving=s.speed>1.5
      if(!coasting&&resolveContact(s,c)&&moving&&!racing)chase.hit(s,c)
    }
    if(racing)return
    chase.step(s,dt,fleet)
    const rival=sprint.state.rival
    if(rival)for(const other of fleet)if(other!==rival)patrolContact(rival,other)
    sprint.step(s,dt,fleet,lane=>{
      const c=addCar(2,1,s.d-10,lane,true,Math.min(76,s.forward+9))
      c.angle=tangent(c.d,-1);c.x=center(c.d)+laneX(c.d,1,lane)
      return c
    })
  }
  const view=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),3.4)
  function show(s,clear=false,camera){
    if(camera){
      camera.updateMatrixWorld()
      view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    }
    for(const b of batches)b.count=0
    shadow.count=halo.count=0
    chase.show(s)
    sprint.show(s)
    if(route===3&&!clear)for(const c of (chase.units.length?fleet.concat(chase.units):fleet)){
      const z=s.d-c.d,dist=Math.hypot(z,c.x-center(s.d)-s.x)
      if(dist>318)continue
      // Test both the visible car and its image mirrored through the road.
      // Instancing otherwise submits every behind-camera vehicle twice.
      if(camera){
        bounds.center.set(c.x,.8,z)
        if(!view.intersectsSphere(bounds)){
          bounds.center.y=-.8
          if(!view.intersectsSphere(bounds))continue
        }
      }
      const b=batches[3*c.model+(dist>32?2:dist>11?1:0)]
      obj.position.set(c.x,.015,z)
      obj.rotation.set(0,-c.angle-c.rotation+(c.dir<0?Math.PI:0),0)
      obj.scale.setScalar(1);obj.updateMatrix()
      b.setMatrixAt(b.count,obj.matrix);b.setColorAt(b.count,c.color)
      b.geometry.attributes.motion.setXYZW(b.count,c.spin,c.steer,c.dive,c.roll)
      b.geometry.attributes.braking.setXY(b.count++,c.brake,c.id===undefined?3:c.model)
      obj.position.y=.028;obj.updateMatrix()
      shadow.setMatrixAt(shadow.count++,obj.matrix)
      // Only headlights get a flare. Rear glow comes from the actual lenses.
      if(c.dir*(z-5)<0)continue
      for(const side of [-1,1]){
        const x=side*.693,end=-c.dir*(c.model===2?2.24:2.345)
        obj.position.set(c.x+x*Math.cos(c.angle+c.rotation)-end*Math.sin(c.angle+c.rotation),.72,z+end*Math.cos(c.angle+c.rotation)+x*Math.sin(c.angle+c.rotation))
        const w=1.06
        obj.scale.set(w,w*.66,1);obj.updateMatrix()
        halo.setMatrixAt(halo.count,obj.matrix);halo.setColorAt(halo.count++,white)
      }
    }
    for(const b of [...batches,shadow,halo]){
      b.visible=b.count>0
      if(!b.visible)continue
      b.instanceMatrix.needsUpdate=true
      if(b.instanceColor)b.instanceColor.needsUpdate=true
      if(b.material===mat){
        b.geometry.attributes.braking.needsUpdate=true
        b.geometry.attributes.motion.needsUpdate=true
      }
    }
  }
  return {step,show,reset,fleet,chase,sprint}
}
