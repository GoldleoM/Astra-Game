import * as T from 'three'
import {center,clamp,radial} from './world'
import {fork,road} from './streets'
import {lengthM} from './timeTrial'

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
  const d=(finish?lengthM:0)+2.45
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
  return {group,place(distance){
    group.position.z=distance-d
    group.visible=group.position.z>-350&&group.position.z<40
  }}
}

// Share only immutable geometry with the SVJ. The replay never enters physics,
// traffic contacts, shadow maps or the player's reflection capture.
function replayCar(player){
  const root=new T.Group(),body=new T.Group()
  root.name='Best ghost'
  root.add(body)
  const hubs=player.wheels.map(({origin})=>{
    const hub=new T.Group(),spin=new T.Group()
    hub.position.copy(origin);hub.add(spin);root.add(hub)
    return {hub,spin,origin}
  })
  const opacity={value:1}
  function hologram(tone){
    return new T.ShaderMaterial({
      transparent:true,depthWrite:true,uniforms:{tone:{value:tone},opacity},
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
        uniform float tone,opacity;
        void main(){
          float band=.88+.12*cos(level*165.);
          vec3 ice=vec3(.018,.63,1.)*tone*shade+vec3(.11,1.2,1.5)*rim;
          gl_FragColor=vec4(ice*band,opacity*(.47+.37*rim));
        }`
    })
  }
  const paint=hologram(1.55),dark=hologram(.29),lamp=hologram(4)
  for(const {geometry,mat,hub,caliper} of player.replayParts){
    const material=mat==='CARROSSERIE'?paint:mat==='GlassRedLights'?lamp:dark
    const part=new T.Mesh(geometry,material)
    const parent=hub<0?body:caliper?hubs[hub].hub:hubs[hub].spin
    parent.add(part)
  }
  const pool=new T.Mesh(new T.PlaneGeometry(4,6),new T.MeshBasicMaterial({
    map:radial(1.6),color:0x16e7ff,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  pool.rotation.x=-Math.PI/2;pool.position.y=.06;root.add(pool)
  const tag=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,map:texture(384,96,g=>{
    g.fillStyle='#031528';g.fillRect(0,0,384,78)
    g.fillStyle='#64faff';g.fillRect(0,74,384,4)
    g.beginPath();g.moveTo(174,78);g.lineTo(210,78);g.lineTo(192,96);g.fill()
    g.textAlign='center';g.font='italic 900 43px Arial';g.fillText('BEST GHOST',192,55)
  })}))
  tag.position.y=1.85;root.add(tag)
  return {root,place(g,s,camera){
    const z=s.d-g.d
    root.position.set(center(g.d)+g.x,g.y+.023,z)
    root.rotation.y=-g.yaw
    const range=root.position.distanceTo(camera.position)
    const gap=Math.hypot(z,root.position.x-center(s.d)-s.x)
    opacity.value=clamp((range-2.4)/2.4,0,1)*clamp((gap-.15)/1.7,.17,1)
    root.visible=range<290&&opacity.value>.01
    body.rotation.set(g.pitch,0,g.roll)
    for(const {hub,spin,origin} of hubs){
      hub.rotation.y=origin.z<0?-g.steer:0
      spin.rotation.x=-g.d/(origin.z<0?.323:.357)
    }
    pool.material.opacity=.52*opacity.value
    const size=clamp(range*.115,1.37,8)
    tag.scale.set(size,size*.25,1)
    tag.position.y=1.55+size*.18
    tag.visible=gap>1.25&&range>4
  }}
}

export function ghostScene(scene,player){
  let start,finish,replay
  return (race,s,camera)=>{
    if(!race.active&&!start)return
    if(!start){
      start=gate(false);finish=gate(true)
      scene.add(start.group,finish.group)
    }
    if(race.active){
      start.place(s.d);finish.place(s.d)
    }else start.group.visible=finish.group.visible=false
    if(race.ghost){
      if(!replay){replay=replayCar(player);scene.add(replay.root)}
      replay.place(race.ghost,s,camera)
    }else if(replay)replay.root.visible=false
  }
}
