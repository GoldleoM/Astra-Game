import * as T from 'three'
import {center,clamp,radial} from './world'
import {fork,tangent} from './streets'

function course(scene){
  const marker=new T.Group(),finish=new T.Group()
  const gold=new T.MeshBasicMaterial({color:new T.Color(3.9,1.84,.072)})
  const dark=new T.MeshBasicMaterial({color:0x101225})
  const white=new T.MeshBasicMaterial({color:new T.Color(1.35,1.35,1.35)})
  const box=new T.BoxGeometry()
  function block(parent,material,x,y,z,w,h,d){
    const m=new T.Mesh(box,material)
    m.scale.set(w,h,d);m.position.set(x,y,z)
    parent.add(m);return m
  }
  const halo=new T.Mesh(new T.PlaneGeometry(4.9,7.8).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:radial(1.85),transparent:true,depthWrite:false,
      color:0xff9a12,blending:T.AdditiveBlending}))
  halo.position.y=.06;marker.add(halo)
  const arrow=new T.Group()
  for(const side of [-1,1])block(arrow,gold,side*.23,0,0,.61,.11,.11).rotation.z=side*.63
  marker.add(arrow)
  const banner=document.createElement('canvas')
  banner.width=1024;banner.height=128
  const g=banner.getContext('2d')
  g.fillStyle='#0b1121';g.fillRect(0,0,1024,128)
  g.fillStyle='#ffcc35';g.font='italic 900 83px Arial';g.textAlign='center'
  g.fillText('F I N I S H',512,94)
  for(const x of [0,800])for(let j=0;j<28;j++){
    g.fillStyle=(j+Math.floor(j/7))%2?'#ffffff':'#161928'
    g.fillRect(x+j%7*32,Math.floor(j/7)*32,32,32)
  }
  const tex=new T.CanvasTexture(banner);tex.colorSpace=T.SRGBColorSpace
  const bannerMat=new T.MeshBasicMaterial({map:tex})
  for(const side of [-1,1]){
    const arch=new T.Group()
    for(const x of [-11,11])block(arch,gold,x,3.88,0,.22,7.76,.22)
    block(arch,gold,0,7.75,0,22,.14,.24)
    block(arch,dark,0,7.12,0,22,1.12,.15)
    block(arch,white,0,.038,0,22,.012,.42)
    const sign=new T.Mesh(new T.PlaneGeometry(9.1,1.14),bannerMat)
    sign.position.set(0,7.12,.09);arch.add(sign)
    finish.add(arch)
  }
  marker.visible=finish.visible=false
  scene.add(marker,finish)
  return (s,state)=>{
    const c=state.rival
    marker.visible=!!c&&Math.abs(c.d-s.d)<220
    finish.visible=state.phase==='race'&&state.end-s.d<285
    if(marker.visible){
      marker.position.set(c.x,0,s.d-c.d)
      arrow.position.y=2.48+.12*Math.sin(state.time*4)
      arrow.scale.setScalar(1+Math.abs(c.d-s.d)*.022)
      arrow.rotation.y=-s.yaw
    }
    if(finish.visible){
      const d=state.end
      finish.children.forEach((arch,i)=>{
        const side=i?1:-1
        arch.position.set(center(d)+side*fork(d),0,s.d-d)
        arch.rotation.y=-tangent(d,side)
      })
    }
  }
}

// An invitation is a moving vehicle in the normal simulation. It keeps
// its velocity, contacts and lane position through every phase of the run.
export function harborSprint(scene){
  const showCourse=course(scene)
  const state={}
  function reset(){
    Object.assign(state,{phase:'free',wait:11+Math.random()*15,time:0,rival:null,result:'',end:0,follow:0})
  }
  reset()
  function finish(result){
    const c=state.rival
    c.racer=false;c.target=33;c.timer=2
    state.phase='free';state.result=result;state.rival=null
    state.time=0;state.wait=40+Math.random()*52
  }
  function step(s,dt,fleet,spawn){
    s.sprint=state
    state.time+=dt
    if(state.phase==='free'){
      if(state.time>4)state.result=''
      if(!dt||s.chase?.active||s.forward<13||s.pace||s.reverse||s.x>=0||s.hit)return
      state.wait-=dt
      if(state.wait>0)return
      const lane=(s.x+fork(s.d)+9)/3.6
      const candidates=[0,1,2,3,4,5].filter(n=>Math.abs(lane-n)>.87&&Math.abs(lane-n)<2.6&&
        !fleet.some(o=>o.dir===1&&Math.abs(o.d-s.d+10)<16&&Math.min(Math.abs(o.lane-n),Math.abs(o.goal-n))<.9))
      if(!candidates.length){state.wait=1;return}
      const c=spawn(candidates[Math.floor(Math.random()*candidates.length)])
      c.racer=true;c.color=new T.Color(0xffb609)
      state.rival=c;state.phase='invite';state.time=state.follow=0;state.result=''
      return
    }
    const c=state.rival
    if(s.chase?.active||!fleet.includes(c))return finish('')
    const gap=c.d-s.d
    if(state.phase==='invite'){
      c.target=clamp(s.forward+7-gap*.23,24,72)
      if(gap>2){state.phase='follow';state.time=0}
      else if(state.time>7||gap< -40)return finish('')
    }else if(state.phase==='follow'){
      c.target=clamp(s.forward+(18-gap)*.52,28,61)
      const close=gap<39&&gap> -25&&s.forward>17&&s.throttle
      state.follow=close?state.follow+dt:Math.max(0,state.follow-2*dt)
      if(state.follow>=2){
        state.phase='race';state.time=0
        state.end=Math.max(c.d,s.d)+[900,1100,1300][Math.floor(Math.random()*3)]
        c.target=43+Math.random()*6
      }else if(state.time>9||Math.abs(gap)>85)return finish('')
    }else{
      if(s.d>=state.end||c.d>=state.end){
        const won=s.d>=state.end&&(c.d<state.end||
          (s.d-state.end)/Math.max(.01,s.forward*Math.cos(s.yaw))>=(c.d-state.end)/Math.max(.01,c.speed*Math.cos(c.angle)))
        return finish(won?'SPRINT WON':'RIVAL WON')
      }
      if(state.time>80)return finish('TIME UP')
    }
  }
  return {step,reset,state,show:s=>showCourse(s,state)}
}
