import * as T from 'three'
import {center,radial} from './world'
import {fork} from './streets'
import {neonTint} from './underlights'

const $=id=>document.getElementById(id)
const colors=['#fa4905','#05bdf9','#b6e629','#fa2578','#8241ff','#eeeeee']

// One shared set of body panels and wheels, with an independent paint shader per driver.
function displayCar(player){
  const car=new T.Group(),paint=player.orange.clone()
  paint.onBeforeCompile=player.orange.onBeforeCompile
  paint.customProgramCacheKey=player.orange.customProgramCacheKey
  for(const {geometry,mat,finish,hub} of player.replayParts){
    const panel=new T.Mesh(geometry,mat==='CARROSSERIE'?paint:finish)
    if(hub>=0)panel.position.copy(player.wheels[hub].origin)
    car.add(panel)
  }
  const glow=new T.Color()
  const pool=new T.Mesh(new T.PlaneGeometry(4.1,5.6),new T.ShaderMaterial({
    uniforms:{neonColor:{value:glow}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:neonTint+`
      varying vec2 p;
      void main(){gl_FragColor=vec4(neonTint(-p.y*2.8),.85*(1.-smoothstep(.32,1.,length(p))));}`
  }))
  pool.rotation.x=-Math.PI/2;pool.position.y=.006;car.add(pool)
  return {car,paint,glow}
}

export function startingLineup(scene,player,camera,invalidate){
  const stage=new T.Group(),pads=[]
  stage.name='Race lobby';stage.visible=false
  scene.add(stage)
  const disc=new T.CylinderGeometry(2.95,3,.16,128)
  const top=new T.MeshStandardMaterial({color:0x222d43,metalness:.56,roughness:.32})
  const outer=new T.RingGeometry(2.86,2.95,128)
  const inner=new T.RingGeometry(2.64,2.66,128)
  const aura=new T.PlaneGeometry(8.6,8.6),map=radial(.95)
  function makePad(i){
    const root=new T.Group(),rim=new T.MeshBasicMaterial()
    stage.add(root)
    const disk=new T.Mesh(disc,top)
    disk.position.y=.117;root.add(disk)
    const spill=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
    for(const [geometry,material,y] of [[outer,rim,.201],[inner,rim,.202],[aura,spill,.034]]){
      const mesh=new T.Mesh(geometry,material)
      mesh.rotation.x=-Math.PI/2;mesh.position.y=y;root.add(mesh)
    }
    const tag=document.createElement('button'),name=document.createElement('strong'),state=document.createElement('span')
    tag.dataset.pad=String(i)
    tag.className='driverTag';tag.append(name,state)
    const invite=document.createElement('button')
    invite.className='openPad';invite.textContent='+';invite.setAttribute('aria-label','Invite a driver')
    invite.onclick=()=>$('openInvites').click()
    $('pads').append(tag,invite)
    let model
    return {root,tag,invite,set(p,uid){
      tag.hidden=!p;invite.hidden=!!p
      rim.color.set(!p?0x477898:!i?0xff732d:p.ready?0x21ffbc:0x54bfff).multiplyScalar(p?2.4:1)
      spill.color.copy(rim.color).multiplyScalar(.31)
      if(!p){if(model)model.car.visible=false;return}
      if(!model){
        model=displayCar(player)
        model.car.position.y=.204
        model.car.rotation.y=Math.PI+(i%2?.79:-.79)
        root.add(model.car)
      }
      model.car.visible=true
      model.paint.color.set(p.paint||colors[i])
      model.paint.emissive.copy(model.paint.color).multiplyScalar(.085)
      if(p.glow&&p.glow!=='spectrum')model.glow.set(p.glow)
      else model.glow.setRGB(-1,-1,-1)
      name.textContent=p.name
      state.textContent=(p.uid===uid?'YOU  /  ':'')+(!i?'HOST':p.ready?'READY':'WAITING')
      tag.dataset.state=!i?'host':p.ready?'ready':'waiting'
    }}
  }
  return {
    get active(){return stage.visible},
    clear(){
      if(!stage.visible)return
      stage.visible=false;invalidate()
    },
    update(players,uid){
      if(!pads.length)for(let i=0;i<6;i++)pads.push(makePad(i))
      for(const [i,pad] of pads.entries())pad.set(players.find(p=>p.pad===i),uid)
      stage.visible=true;invalidate()
    },
    place(s){
      player.root.visible=false
      stage.position.x=center(s.d)-fork(s.d)
      const aspect=camera.aspect,portrait=aspect<1.03
      const distance=portrait?35:27
      const tilt=portrait?.66:Math.max(.33,Math.min(.58,.8/aspect))
      const span=portrait?Math.max(16.3,aspect*24):Math.max(22.8,aspect*11.2)
      camera.position.set(stage.position.x,distance*Math.sin(tilt),distance*Math.cos(tilt))
      camera.lookAt(stage.position)
      camera.fov=2*Math.atan(span/(2*distance*aspect))*180/Math.PI
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      for(const [i,{root,tag,invite}] of pads.entries()){
        const x=portrait?i%2-.5:[0,-1,1,0,-1,1][i]
        const z=portrait?1-Math.floor(i/2):i<3?.5:-.5
        root.position.set(x*6.35,0,z*(portrait?Math.min(9.5,5.8/aspect):8.25))
        const label=tag.hidden?invite:tag
        const pos=root.position.clone().add(stage.position)
        pos.y=tag.hidden?.34:portrait?3.63:2.68
        pos.project(camera)
        label.style.left=(1+pos.x)*50+'%'
        label.style.top=(1-pos.y)*50+'%'
      }
    }
  }
}
