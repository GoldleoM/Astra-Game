import * as T from 'three'
import {center,clamp,radial} from './world'
import {fork,road} from './streets'
import {lanes} from './racers'
import {afterburner} from './boost'

function texture(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'))
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=8
  return tex
}

function gate(finish){
  const group=new T.Group()
  // Front of the car is at the stripe when its reference point is at d=0.
  const d=2.45
  const accent=finish?0xff681c:0x45faff
  const stripe=texture(128,64,g=>{
    g.fillStyle='#091224';g.fillRect(0,0,128,64)
    g.fillStyle='white'
    for(let i=0;i<4;i++)g.fillRect(i*32,i%2*32,32,32)
  })
  stripe.wrapS=T.RepeatWrapping;stripe.repeat.x=14
  const board=texture(1024,128,g=>{
    g.fillStyle='#041025';g.fillRect(0,0,1024,128)
    g.fillStyle=finish?'#ff732b':'#5bfafa'
    for(const x of [0,800])for(let i=0;i<28;i++){
      if(i%2)g.fillRect(x+i%7*32,Math.floor(i/7)*32,32,32)
    }
    g.fillStyle='#ffffff';g.font='italic 900 83px Arial';g.textAlign='center'
    g.fillText(finish?'F I N I S H':'S T A R T',512,94)
  })
  const line=new T.MeshBasicMaterial({map:stripe})
  const neon=new T.MeshBasicMaterial({color:accent})
  neon.color.multiplyScalar(2.2)
  const sign=new T.MeshBasicMaterial({map:board})
  const box=new T.BoxGeometry()
  for(const side of [-1,1]){
    const x=center(d)+side*fork(d)
    const arch=new T.Group()
    arch.position.x=x
    group.add(arch)
    function part(material,x,y,w,h,z){
      const mesh=new T.Mesh(box,material)
      mesh.position.set(x,y,0);mesh.scale.set(w,h,z);arch.add(mesh);return mesh
    }
    const y=finish?4.68:3.34
    for(const edge of [-1,1]){
      part(neon,edge*road,y/2,.105,y,.14)
      part(neon,0,y+edge*.51,road*2,.073,.2)
    }
    part(new T.MeshBasicMaterial({color:0x041025}),0,y,road*2,1,.14)
    const banner=new T.Mesh(new T.PlaneGeometry(8,1),sign)
    banner.position.set(finish?0:-1.8,y,.08);arch.add(banner)
    const mat=new T.Mesh(new T.PlaneGeometry(road*2+.3,.84),line)
    mat.position.y=.048;mat.rotation.x=-Math.PI/2;arch.add(mat)
    part(neon,0,.05,road*2,.012,.06).position.z=.48
  }
  return {group,place(distance,length=0){
    if(finish){
      const at=length+d
      group.children.forEach((a,i)=>a.position.x=center(at)+(i?1:-1)*fork(at))
    }
    group.position.z=distance-length-d
    group.visible=group.position.z>-350&&group.position.z<40
  }}
}

// Share only immutable geometry with the SVJ. The replay never enters physics,
// traffic contacts, shadow maps or the player's reflection capture.
function replayCar(player,driver){
  const root=new T.Group(),body=new T.Group()
  root.name=driver.isBest?'Best ghost':driver.name
  root.add(body)
  const hubs=player.wheels.map(({origin})=>{
    const hub=new T.Group(),spin=new T.Group()
    hub.position.copy(origin);hub.add(spin);root.add(hub)
    return {hub,spin,origin}
  })
  const opacity={value:1}
  function hologram(tone){
    return new T.ShaderMaterial({
      transparent:true,depthWrite:true,uniforms:{tone:{value:tone},opacity,tint:{value:new T.Color(driver.color)}},
      vertexShader:`
        varying float rim,shade;
        varying float level;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          vec3 n=normalize(normalMatrix*normal);
          rim=pow(1.-abs(dot(n,normalize(-p.xyz))),2.);
          shade=.25+.75*max(0.,dot(n,normalize(vec3(-.45,.75,.55))));
          level=(modelMatrix*vec4(position,1.)).y;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying float rim,shade,level;
        uniform float tone,opacity;uniform vec3 tint;
        void main(){
          float band=.88+.12*cos(level*165.);
          vec3 ice=tint*tone*shade+(1.36*tint+.08)*rim;
          gl_FragColor=vec4(ice*band,opacity*(.47+.37*rim));
        }`
    })
  }
  const paint=driver.isBest?hologram(1.55):player.orange.clone()
  if(!driver.isBest){
    paint.color.set(driver.color)
    paint.onBeforeCompile=player.orange.onBeforeCompile
    paint.customProgramCacheKey=player.orange.customProgramCacheKey
  }
  const dark=driver.isBest&&hologram(.29),lamp=driver.isBest&&hologram(4)
  const details=[]
  for(const {geometry,mat,hub,caliper,finish} of player.replayParts){
    const material=mat==='CARROSSERIE'?paint:!driver.isBest?finish:mat==='GlassRedLights'?lamp:dark
    const part=new T.Mesh(geometry,material)
    const parent=hub<0?body:caliper?hubs[hub].hub:hubs[hub].spin
    parent.add(part)
    if(!/CARROSSERIE|GLASS|WheelTire|GlassRedLights|CARBONE/.test(mat))details.push(part)
  }
  const fire=afterburner(body)
  const pool=new T.Mesh(new T.PlaneGeometry(4,6),new T.MeshBasicMaterial({
    map:radial(1.6),color:driver.color,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  pool.rotation.x=-Math.PI/2;pool.position.y=.06;root.add(pool)
  const tag=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,map:texture(384,96,g=>{
    g.fillStyle=driver.isBest?driver.color:'#031528';g.fillRect(0,0,384,78)
    g.fillStyle=driver.color;g.fillRect(0,74,384,4)
    g.beginPath();g.moveTo(174,78);g.lineTo(210,78);g.lineTo(192,96);g.fill()
    if(driver.isBest)g.fillStyle='#031528'
    g.textAlign='center';g.font='italic 900 43px Arial';g.fillText(driver.name,192,55)
  })}))
  tag.position.y=1.85;root.add(tag)
  return {root,place(g,s,camera,race,dt,shown){
    const z=s.d-g.d
    // Stage replays in their own grid slots, then blend onto the recorded line.
    const grid=g.cpu?0:1-T.MathUtils.smoothstep(race.time,0,1.4)
    const x=g.cpu?g.x:center(g.d)+T.MathUtils.lerp(g.x,lanes[g.slot]*3.6-9-fork(g.d),grid)
    root.position.set(x,g.y+.023,z)
    root.rotation.y=-g.yaw
    const range=root.position.distanceTo(camera.position)
    const gap=Math.hypot(z,root.position.x-center(s.d)-s.x)
    opacity.value=clamp((range-2.4)/2.4,0,1)*clamp((gap-.15)/1.7,.17,1)
    root.visible=!g.finished&&range<225&&opacity.value>.01
    // Replays can share a racing line. Keep the player and the faster run
    // visible instead of drawing solid bodywork through another car.
    if(root.visible&&!g.cpu&&!g.isBest){
      const overlaps=p=>Math.abs(z-p.z)<4.4&&Math.abs(x-p.x)<1.95
      if(overlaps({x:center(s.d)+s.x,z:0})||shown.some(overlaps))root.visible=false
    }
    if(!root.visible)return
    if(!g.cpu)shown.push(root.position)
    fire(g,dt)
    for(const part of details)part.visible=range<45
    body.rotation.set(g.pitch,0,g.roll)
    for(const {hub,spin,origin} of hubs){
      hub.rotation.y=origin.z<0?-g.steer:0
      spin.rotation.x=-g.d/(origin.z<0?.323:.357)
    }
    pool.material.opacity=.52*opacity.value
    const size=clamp(range*.115,1.37,8)
    tag.scale.set(size,size*.25,1)
    tag.position.y=1.55+size*.18
    tag.visible=race.phase!=='finished'&&gap>1.25&&range>4&&range<125
  }}
}

export function ghostScene(scene,player){
  let start,finish
  const cache=new Map()
  return (race,s,camera,dt)=>{
    if(!race.active&&!start)return
    if(!start){
      start=gate(false);finish=gate(true)
      scene.add(start.group,finish.group)
    }
    for(const car of cache.values())car.root.visible=false
    if(!race.active){
      start.group.visible=finish.group.visible=false
      return
    }
    start.place(s.d);finish.place(s.d,race.length)
    const shown=[]
    for(const driver of race.field){
      if(!cache.has(driver.name)){
        const car=replayCar(player,driver)
        scene.add(car.root)
        cache.set(driver.name,car)
      }
      cache.get(driver.name).place(driver,s,camera,race,dt,shown)
    }
  }
}
