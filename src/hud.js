import {features,switches,enabled} from './graphics'
import {PI,sin,cos,point,heading,clamp} from './world'
import {fork,phase} from './streets'
import {route} from './world'
import {clock} from './timeTrial'

export const $=id=>document.getElementById(id)
const map=$('map').getContext('2d'),dial=$('dial').getContext('2d')
function minimap(s,field){
  const g=map
  g.clearRect(0,0,370,370);g.save();g.translate(185,185)
  g.beginPath();g.arc(0,0,181,0,2*PI);g.fillStyle='#0c1b2ca6';g.fill()
  g.strokeStyle='#ffffffaa';g.lineWidth=3;g.stroke();g.clip()
  g.strokeStyle='#ffffff20';g.lineWidth=1
  for(let i=-4;i<=4;i++){
    g.beginPath();g.moveTo(i*50,-185);g.lineTo(i*50,185);g.moveTo(-185,i*50);g.lineTo(185,i*50);g.stroke()
  }
  const a=heading(s.d),origin=point(s.d,s.x)
  const loc=(d,x=0)=>{
    const v=point(d,x).sub(origin)
    return [(v.x*cos(a)+v.z*sin(a))*1.55,(v.z*cos(a)-v.x*sin(a))*1.55+51]
  }
  const road=(from,width,color,side=1)=>{
    g.beginPath()
    for(let i=from;i<=190;i+=3)g.lineTo(...loc(s.d+i,route===3?side*fork(s.d+i):0))
    g.strokeStyle=color;g.lineWidth=width;g.stroke()
  }
  const sides=route===3?[-1,1]:[0]
  for(const side of sides)road(-100,route===3?38:23,'#0d1724',side)
  for(const side of sides)road(-100,route===3?34:16,'#b4becb',side)
  for(const side of sides)road(0,route===3?31:15,'#fff',side)
  if(route===3){
    g.beginPath()
    for(let j=-100;j<=190;j+=2){
      const t=phase(s.d+j),p=loc(s.d+j)
      if(t>=31&&t<101)g.lineTo(...p);else g.moveTo(...p)
    }
    g.lineWidth=7;g.strokeStyle='#fff';g.stroke()
  }
  for(const o of field||[]){
    if(o.finished)continue
    const [x,y]=loc(o.d,o.cpu?o.x-point(o.d).x:o.x)
    g.beginPath();g.arc(x,y,12,0,2*PI);g.fillStyle=o.color;g.fill()
    g.strokeStyle='#083047';g.lineWidth=4;g.stroke()
  }
  const rival=s.sprint?.rival
  if(rival){
    const [x,y]=loc(rival.d,rival.x-point(rival.d).x)
    g.save();g.translate(x,y);g.rotate(PI*.25)
    g.fillStyle='#ffbf18';g.fillRect(-10,-10,20,20)
    g.strokeStyle='#302005';g.lineWidth=3;g.strokeRect(-10,-10,20,20)
    g.restore()
  }
  for(const c of s.chase?.units||[]){
    const pos=loc(c.d,c.x-point(c.d).x)
    g.beginPath();g.arc(...pos,10,0,PI*2)
    g.fillStyle='#1375ff';g.fill();g.lineWidth=3;g.strokeStyle='#fff';g.stroke()
    g.beginPath();g.arc(...pos,10,-PI/2,PI/2);g.fillStyle='#ff233c';g.fill()
  }
  g.save();g.translate(0,51);g.rotate(s.yaw-a)
  g.beginPath();g.moveTo(0,-31);g.lineTo(21,21);g.lineTo(0,12);g.lineTo(-21,21);g.closePath()
  g.lineWidth=5;g.strokeStyle='white';g.shadowColor='#041022';g.shadowBlur=7
  g.stroke();g.fillStyle='#ff621d';g.fill();g.restore()
  g.rotate(-a);g.beginPath();g.arc(0,-149,22,0,2*PI);g.fillStyle='#1b2635';g.fill()
  g.fillStyle='white';g.font='bold 25px Arial';g.textAlign='center';g.fillText('N',0,-140)
  g.restore()
}
function tach(s){
  const g=dial
  g.clearRect(0,0,520,520);g.save();g.translate(260,260)
  const base=PI*.79,span=PI*1.42
  const bg=g.createRadialGradient(0,0,42,0,0,251)
  bg.addColorStop(0,'#0c19245c');bg.addColorStop(.7,'#10192478');bg.addColorStop(1,'#10192400')
  g.fillStyle=bg;g.fillRect(-260,-260,520,520)
  for(let i=0;i<=64;i++){
    const a=base+span*i/64
    g.strokeStyle=i>=54?'#ff6021':i%8?'#ffffffbb':'white'
    g.lineWidth=i%8?2.5:5
    g.beginPath();g.moveTo(217*cos(a),217*sin(a))
    const r=i%8?206:193
    g.lineTo(r*cos(a),r*sin(a));g.stroke()
  }
  for(const [end,width,color] of [[1,10,'#ffffff58'],[s.rpm,11,'#ff681c']]){
    g.beginPath();g.arc(0,0,232,base,base+span*end)
    g.lineWidth=width;g.strokeStyle=color;g.stroke()
  }
  g.restore()
}
function raceTiming(s,race){
    const {time,field,length:lengthM}=race
    const count=time< -3?'READY':time<0?String(Math.ceil(-time)):time<.8?'GO!':''
    if($('countdown').textContent!==count){
      $('countdown').textContent=count
      $('countdown').toggleAttribute('data-go',time>=0)
      $('raceHUD').classList.toggle('onGrid',time<0)
    }
    $('raceTime').textContent=clock(Math.max(0,time))
    $('raceLeft').textContent=Math.max(0,Math.ceil(lengthM-s.d))+' M LEFT'
    const countCars=field.length+1
    $('raceGap').textContent=race.duel?.remote?.left?'RIVAL LEFT':time<=0?countCars+' DRIVERS':'P'+race.place+' / '+countCars
    $('raceBar').firstElementChild.style.transform='scaleX('+clamp(s.d/lengthM,0,1)+')'
    const markers=$('raceBar').children
    for(let i=1;i<markers.length;i++)markers[i].hidden=i>field.length
    for(const o of field){
      const marker=markers[o.slot+1]
      marker.classList.toggle('best',!!o.isBest)
      marker.style.background=o.color
      marker.style.left=clamp(o.d/lengthM,0,1)*100+'%'
    }
}
export function hud(s,trial){
  minimap(s,trial?.field);tach(s)
  if(trial?.active)raceTiming(s,trial)
  $('speed').textContent=String(Math.round(s.speed*3.6)).padStart(3,'0')
  $('gear').textContent=s.reverse?'R':s.gear
  $('distance').textContent=(s.d/1000).toFixed(2)+' KM'
  const reserve=Math.max(0,s.boost-1)
  $('tank').firstElementChild.style.width=Math.min(1,s.boost)*100+'%'
  $('tank').style.setProperty('--reserve',reserve*100+'%')
  $('speedo').classList.toggle('charged',reserve>0)
  $('speedo').lastElementChild.textContent=reserve>0?'BOOST '+Math.ceil(s.boost*100)+'%':'BOOST'
  $('hints').style.opacity=s.d>16?0:1
  const t=phase(s.d)
  const label=route===3&&t>13&&t<91?'↖  QUAY　 /　 ARCADE  ↗<small>MEDIAN CROSSING</small>':''
  const drift=s.drifting?'DRIFT<small>'+s.driftMetres.toFixed(1)+' M</small>':s.driftTime&&s.driftTotal>4?'DRIFT  '+s.driftTotal.toFixed(1)+' M':''
  const police=s.chase
  let alert=''
  if(police?.active){
    const seconds=remaining=>(Math.ceil(remaining*10)/10).toFixed(1)
    const goal=police.pinned>0?'BUST IN '+seconds(police.bustSeconds-police.pinned)+' S · GET 10 M CLEAR':
      police.escape?'ESCAPING · '+seconds(police.escapeSeconds-police.escape)+' S':
      Math.max(0,Math.floor(police.gap))+' / '+police.escapeGap+' M · HOLD '+police.escapeSeconds+' S'
    alert='PURSUIT<small>'+goal+'</small>'
  }else if(police?.notice)alert=police.result||'COLLISION '+police.hits+' / '+police.required+'<small>POLICE ALERT</small>'
  $('event').classList.toggle('pursuit',!!police?.active)
  const race=s.sprint
  let sprint=''
  if(race?.rival){
    const gap=race.rival.d-s.d
    if(race.phase==='race'){
      const left=Math.max(0,Math.ceil(race.end-s.d))
      sprint=(gap>0?'2ND':'1ST')+' / 2<small>'+left+' M LEFT · '+Math.round(Math.abs(gap))+' M '+(gap>0?'BEHIND':'AHEAD')+'</small>'
    }else{
      const hint=race.phase==='invite'?'GOLD CAR APPROACHING':gap>=39?'CATCH THE GOLD CAR':
        'KEEP UP TO RACE · '+(2-race.follow).toFixed(1)+' S'
      sprint='HARBOR SPRINT<small>'+hint+'</small>'
    }
  }else if(race?.result)sprint=race.result+'<small>HARBOR SPRINT</small>'
  $('event').classList.toggle('sprint',!!sprint&&!police?.active)
  const message=(police?.active?alert:sprint||alert)||drift||label||(s.pace&&!s.boosting?'<small>'+s.pace+' KM/H LIMIT</small>':'')
  if($('event').innerHTML!==message)$('event').innerHTML=message
}
export function effects(options){
  const labels=[...features,...Object.keys(options)]
  labels.forEach((name,i)=>{
    if(!name)return
    const label=document.createElement('label'),input=document.createElement('input')
    if(name==='Prism city (T)')input.dataset.prism=''
    input.type='checkbox';input.checked=i<features.length?enabled(i):options[name][0]
    input.onchange=()=>{if(i<features.length)switches[i].value=+input.checked;else options[name][1](input.checked)}
    label.append(name,input);$('toggles').append(label)
  })
  for(const [action,key] of Object.entries({'Accelerate / brake':'W / S','Steer':'A / D','Handbrake':'Space','Boost':'Shift','Camera':'C','Sound':'M','Performance':'F3','Hide HUD':'H','Look back':'B / RB','Driving pace':'Q / D-pad ↓','Free look':'Drag / RS','Zoom':'Scroll','Recenter':'V','Prism city':'T','Graphics':'G','Frame gen':'J'})){
    const row=document.createElement('div')
    row.innerHTML=action+'<kbd>'+key+'</kbd>';$('bindings').append(row)
  }
}
