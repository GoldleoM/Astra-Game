import * as T from 'three'
import {center,clamp} from './world'
import {fork,tangent,road,medianOpen} from './streets'

const shots=['front','avenue','profile','traffic','rear','skyline','detail','crane']
const delay=8000, duration=6800
const {sin,cos,tan,atan,PI}=Math

export function idleCamera(camera,player,cars,post){
  const eye=new T.Vector3(),aim=new T.Vector3()
  const body=document.body
  const pointers=new Set()
  const controls=matchMedia('(prefers-reduced-motion: reduce)')
  let enabled=!controls.matches, lastInput=performance.now(),started=0,shot=-1
  let subject=null,flank=1
  function wake(){
    lastInput=performance.now()
    if(shot<0)return
    shot=-1;subject=null
    body.classList.remove('cinema')
    post.reset()
  }
  for(const event of ['keydown','keyup','wheel','pointermove','blur','focus','visibilitychange']){
    addEventListener(event,wake,{capture:true,passive:true})
  }
  addEventListener('pointerdown',e=>{pointers.add(e.pointerId);wake()},true)
  for(const event of ['pointerup','pointercancel']){
    addEventListener(event,e=>{pointers.delete(e.pointerId);wake()},true)
  }
  addEventListener('blur',()=>pointers.clear())

  // Track a car heading into the visible stretch of road. Leave enough
  // distance before the traffic simulation recycles it behind the driver.
  function pick(s){
    return cars.fleet.filter(c=>!c.contact&&c.speed>9&&c.speed<30&&
      Math.abs(c.d-s.d)<95&&Math.abs(c.d+c.dir*c.speed*duration*.001-s.d)<125)
      .sort((a,b)=>Math.abs(a.d-s.d)+(a.model===1?45:0)-Math.abs(b.d-s.d)-(b.model===1?45:0))[0]
  }
  function step(s,now,busy){
    if(!enabled||busy||pointers.size||document.hidden||s.chase?.active||s.sprint?.rival||s.speed>.055||s.hit||s.air){
      wake();return
    }
    if(shot<0){
      if(now-lastInput<delay)return
      started=now
      body.classList.add('cinema')
    }
    const index=Math.floor((now-started)/duration)
    if(index===shot)return
    shot=index
    const offset=s.x-Math.sign(s.x)*fork(s.d)
    flank=Math.abs(offset)>2?-Math.sign(offset):index%shots.length===4?-1:1
    subject=shots[index%shots.length]==='traffic'?pick(s):null
    post.reset()
  }
  function place(s,now){
    if(shot<0)return
    player.visible=true
    const u=clamp((now-started)/duration-shot,0,1)
    const t=u*.54+.46*(.5-.5*cos(PI*u))
    const type=shots[shot%shots.length]
    const aspect=camera.aspect
    // Preserve the full image width. A taller crop leaves room for the
    // subject on portrait screens, without stretching the projection.
    const frame=aspect<1?Math.min(1.1,aspect*1.4):Math.max(2.39,aspect*1.17)
    body.style.setProperty('--matte',((1-aspect/frame)*50).toFixed(3)+'%')
    let fov=50
    const local=(v,x,y,z)=>v.set(player.position.x+x*cos(s.yaw)-z*sin(s.yaw),
      player.position.y+y,x*sin(s.yaw)+z*cos(s.yaw))
    const street=(v,d,side,x,y)=>v.set(center(d)+side*fork(d)+x,y,s.d-d)
    const orbit=(angle,radius,height,targetY,focus=0)=>{
      local(eye,flank*sin(angle)*radius,height,cos(angle)*radius)
      local(aim,0,targetY,focus)
      // Keep the camera on the street side of the shops and median.
      for(let i=1;i<=10;i++){
        const f=i/10,d=s.d-eye.z*f
        const lateral=Math.abs(player.position.x+(eye.x-player.position.x)*f-center(d))
        if(lateral>fork(d)+road+3.2||(!medianOpen(d)&&lateral<fork(d)-road)){
          const rise=eye.y
          eye.lerp(player.position,1-(i-1)/10)
          eye.y=Math.max(rise,player.position.y+3.9)
          break
        }
      }
    }
    if(type==='front'){
      orbit(2.75-.66*t,7.6-.88*t,.53+.58*t,.75,-.35)
      fov=48+4*t
    }else if(type==='profile'){
      orbit(1.28+.61*t,8.9-.5*t,1.38-.73*t,.75)
      fov=45
    }else if(type==='rear'){
      orbit(.92-.57*t,7.15+.58*t,.58+.49*t,.74,.45)
      fov=47
    }else if(type==='detail'){
      orbit(.37+.48*t,4.75+.5*t,1.21-.59*t,.76,1.76)
      fov=44
    }else if(type==='traffic'&&subject&&cars.fleet.includes(subject)){
      const c=subject,side=-c.dir
      const offset=c.x-center(c.d)-side*fork(c.d)
      const d=c.d+c.dir*(9.6-1.5*t)
      street(eye,d,side,clamp(offset+(offset>0?-1:1)*(3+1.4*t),-9,9),2.95-.84*t)
      aim.set(c.x,.88,s.d-c.d)
      fov=41
    }else if(type==='skyline'){
      const d=s.d+10*t
      street(eye,d,-1,2-5*t,6+9*t)
      const a=tangent(d,-1)-.46+.8*t
      aim.set(eye.x+48*sin(a),eye.y+12+4*t,eye.z-48*cos(a))
      fov=76
    }else if(type==='crane'){
      const d=s.d-14+11*t
      street(eye,d,-1,-6+12*t,25+10*t)
      if(s.x<0)aim.copy(player.position)
      else street(aim,s.d,-1,0,0)
      aim.z-=2*t
      fov=62
    }else{
      const d=s.d-14+17*t
      street(eye,d,-1,-3.8+5*t,5.8+4.5*t)
      street(aim,d+36,-1,0,2.1+3*t)
      fov=68
    }
    camera.position.copy(eye)
    camera.lookAt(aim)
    camera.fov=2*atan(tan(fov*PI/360)*Math.max(1,frame/2.39)/aspect)*180/PI
    camera.updateProjectionMatrix()
  }
  return {step,place,wake,get active(){return shot>=0},get shot(){return shots[shot%shots.length]},
    get enabled(){return enabled},set enabled(value){enabled=value;wake()}}
}
