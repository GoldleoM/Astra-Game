import * as T from 'three'
import {neonColor} from './underlights'
import {clamp} from './world'

const $=id=>document.getElementById(id)
const lacquer=[
  ['Ignition','#fa4905'],['Rosso','#db081c'],['Solar','#ffb80b'],['Lime','#72ee22'],
  ['Lagoon','#00b7b5'],['Cobalt','#155bfa'],['Ultraviolet','#7633fa'],['Fuchsia','#ff2578'],
  ['Pearl','#e9eced'],['Titanium','#657084'],['Obsidian','#171820']
]
const neon=[
  ['Spectrum','spectrum'],['Ice','#42faff'],['Electric','#241aff'],['Amethyst','#931dff'],
  ['Candy','#ff0dc9'],['Scarlet','#ff0725'],['Ember','#ff6000'],['Gold','#ffdf00'],
  ['Acid','#41ff16'],['White','#ffffff'],['Off','#000000']
]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
export function showroom(player,camera){
  let saved={}
  try{saved=JSON.parse(localStorage.getItem('astra.garage'))||{}}catch{}
  const save=()=>{try{localStorage.setItem('astra.garage',JSON.stringify(saved))}catch{}}
  for(const id of ['raceLength','difficulty']){
    const select=$(id)
    if([...select.options].some(o=>o.value===saved[id]))select.value=saved[id]
    select.addEventListener('change',()=>{saved[id]=select.value;save()})
  }
  function palette(id,choices){
    const box=$(id+'Palette'),name=$(id+'Name')
    const custom=document.createElement('input')
    custom.type='color';custom.setAttribute('aria-label',id==='paint'?'Custom paint':'Custom neon')
    function apply(value){
      const option=choices.find(c=>c[1]===value)
      name.textContent=option?.[0]||value.toUpperCase()
      for(const b of box.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.color===value))
      custom.classList.toggle('selected',!option)
      if(value!=='spectrum')custom.value=value
      if(id==='paint')player.orange.color.set(value)
      else if(value==='spectrum')neonColor.value.setRGB(-1,-1,-1)
      else neonColor.value.set(value)
      saved[id]=value
    }
    for(const [label,color] of choices){
      const b=document.createElement('button')
      b.title=label;b.setAttribute('aria-label',label);b.dataset.color=color
      b.style.background=color==='spectrum'?'linear-gradient(125deg,#00edff,#6025ff,#fc26dc)':color
      if(label==='Off')b.textContent='∕'
      b.onclick=()=>{apply(color);save()}
      box.append(b)
    }
    custom.oninput=()=>{apply(custom.value);save()}
    box.append(custom)
    const value=saved[id]
    apply(/^#[a-f0-9]{6}$/i.test(value)||choices.some(c=>c[1]===value)?value:choices[0][1])
  }
  palette('paint',lacquer);palette('glow',neon)
  const root=$('showroom'),canvas=$('game')
  let angle=2.17,held=false,lastX=0,delay=0
  const customize=active=>{
    $('homeActions').hidden=active;$('garage').hidden=!active
    root.classList.toggle('customizing',active)
    if(active)angle=.87
    else angle=2.17
  }
  $('customize').onclick=()=>customize(true)
  $('applyPaint').onclick=()=>customize(false)
  canvas.addEventListener('pointerdown',e=>{
    if(root.hidden)return
    lastX=e.clientX;held=true
  })
  canvas.addEventListener('pointermove',e=>{
    if(held){angle-=(e.clientX-lastX)*.009;lastX=e.clientX;delay=3}
  })
  canvas.addEventListener('lostpointercapture',()=>held=false)
  const aim=new T.Vector3()
  return {
    get active(){return !root.hidden},
    get editing(){return !$('garage').hidden},
    open(){root.hidden=false;customize(false)},
    close(){root.hidden=true;held=false},
    place(s,dt){
      const aspect=camera.aspect,portrait=aspect<1
      delay-=dt
      if(!held&&delay<=0&&!reduced.matches)angle+=dt*.085
      const a=angle-s.yaw
      const span=portrait?6.55:Math.max(8.7,aspect*5.35)
      const distance=7.1
      camera.position.set(player.root.position.x+Math.sin(a)*distance,
        1.34+.28*Math.cos(angle*2),Math.cos(a)*distance)
      aim.copy(player.root.position);aim.y=.64
      camera.lookAt(aim)
      camera.fov=2*Math.atan(span/(2*distance*aspect))*180/Math.PI
      camera.updateProjectionMatrix()
      // Off-axis framing keeps all the bodywork in view beside the menu.
      camera.projectionMatrix.elements[8]=portrait?0:-.315
      camera.projectionMatrix.elements[9]=portrait?-.33:0
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    }
  }
}

// Reveal all five starting slots before settling into the selected driving view.
export function gridShot(camera,player,s,t){
  if(reduced.matches)return
  const mix=1-T.MathUtils.smoothstep(t,-2.75,-.2)
  if(!mix)return
  player.root.visible=true
  const distance=12*Math.max(1,1.44/camera.aspect)
  const eye=new T.Vector3(player.root.position.x-Math.sin(s.yaw)*distance,5.1,Math.cos(s.yaw)*distance)
  const target=new T.Vector3(player.root.position.x,.94,0)
  const rotation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye,target,camera.up))
  camera.position.lerp(eye,mix)
  camera.quaternion.slerp(rotation,mix)
  camera.fov=T.MathUtils.lerp(camera.fov,54,mix)
  camera.updateProjectionMatrix()
}

// After crossing, track the winning moment separately from the timed run.
export function finishShot(camera,player,s,t,side){
  const u=clamp(t/2.55,0,1),ease=u*u*(3-2*u)
  const a=side*(.32+2.05*ease)-s.yaw
  const distance=6.5+1.35*Math.sin(Math.PI*u)+Math.max(0,1.3-camera.aspect)*4.8
  player.root.visible=true
  camera.position.set(player.root.position.x+Math.sin(a)*distance,1.18+1.13*(1-u),Math.cos(a)*distance)
  camera.lookAt(player.root.position.x,.74,0)
  camera.fov=46-7*ease
  camera.updateProjectionMatrix()
}
