import {clamp,abs,max,min,sin} from './world'
const unit=x=>clamp(x,0,1)
const axis=(v=0,dead=.12)=>Math.sign(v)*unit((abs(v)-dead)/(1-dead))
const $=id=>document.getElementById(id)

export function controls(canvas,actions){
  const view={yaw:0,pitch:0,zoom:0,rear:false}
  let drag=null,hold=0,last=0,pad=null,previous=[],actuator=null,trigger=false,failed=false
  let next=0,running=false,level=1,shift=0,gear=1,rough=0
  let crashAt=-1000,force=0,side=0
  const center=()=>{view.yaw=view.pitch=view.zoom=hold=0;drag=null}
  function look(dx,dy){
    view.yaw=Math.atan2(sin(view.yaw+dx),Math.cos(view.yaw+dx))
    view.pitch=clamp(view.pitch+dy,-.24,1.02)
    hold=1.05
  }
  canvas.onpointerdown=e=>{
    if(drag!==null)return
    canvas.setPointerCapture(e.pointerId);drag=e.pointerId
    canvas.style.cursor='grabbing'
  }
  canvas.onpointermove=e=>{
    if(drag===e.pointerId)look(-e.movementX*.005,e.movementY*.0045)
  }
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
    if(drag===e.pointerId){drag=null;canvas.style.cursor='grab';hold=1.05}
  }
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.ondblclick=center
  canvas.onwheel=e=>{view.zoom=clamp(view.zoom+e.deltaY*.003,-1.6,4)}
  const hint=$('hints').innerHTML
  const report=()=>{
    $('padInfo').textContent=pad?'Controller connected  /  '+(!actuator||failed?'Rumble unavailable':trigger?'Grip + trigger rumble':'Dual rumble'):'Press a button on your controller to connect'
    $('hints').innerHTML=pad?'<span><kbd>RT</kbd> Gas</span><span><kbd>LT</kbd> Brake</span><span><kbd>A</kbd> Drift</span><span><kbd>B</kbd> Boost</span>':hint
  }
  function stop(){
    if(running)actuator?.reset?.()?.catch?.(()=>{})
    running=false;next=shift=rough=force=0;crashAt=-1000
  }
  $('rumble').onchange=()=>{level=+$('rumble').value;stop()}
  addEventListener('blur',()=>{stop();drag=null})
  let lastPanel=null,heldDirection=0,repeatAt=0,blockA=false,blockB=false
  function navigate(p,buttons,tap){
    const finish=$('overlay').hidden&&$('showroom').hidden
    if(finish){
      if(tap(0)||tap(1)||tap(9))actions.pause()
      lastPanel=null
      return
    }
    const panel=!$('inviteDrawer').hidden&&!$('sharePanel').hidden&&!$('online').hidden?$('sharePanel'):
      !$('online').hidden?$('online'):$('overlay').hidden?($('garage').hidden?$('homeActions'):$('garage')):
      $('racePanel').hidden?$('mainPanel'):$('racePanel')
    const results=panel===$('racePanel')&&!$('resultHome').hidden
    const x=p.axes[0],y=p.axes[1]
    const dir=buttons[12]?12:buttons[13]?13:buttons[14]?14:buttons[15]?15:
      max(abs(x),abs(y))<.53?0:abs(y)>=abs(x)?(y<0?12:13):(x<0?14:15)
    const now=performance.now(),changed=panel!==lastPanel
    const move=dir&&(dir!==heldDirection||now>=repeatAt)
    if(move)repeatAt=now+(dir===heldDirection?155:380)
    heldDirection=dir;lastPanel=panel
    if(tap(1)||tap(9)){
      if(results&&tap(1))$('resultHome').click()
      else actions.pause()
      return
    }
    if(!changed&&!move&&!tap(0)&&panel.contains(document.activeElement))return
    // Browser color pickers require pointer activation. Navigate the preset
    // swatches instead, using their visual rows.
    const nodes=Array.from(panel.querySelectorAll('input:not([type=color]),select,button,summary'))
      .filter(el=>el.offsetWidth&&!el.disabled)
    if(!nodes.length)return
    let el=nodes.includes(document.activeElement)?document.activeElement:null
    if(!el){
      if(panel===$('racePanel'))el=$('raceStart')
      else if(panel===$('garage'))el=panel.querySelector('#paintPalette [aria-pressed=true]')
      el=el||nodes[0]
      el.focus()
    }
    const step=dir===12||dir===14?-1:1
    const horizontal=dir===14||dir===15
    if(el.tagName==='SELECT'&&(move&&horizontal||tap(0))){
      el.selectedIndex=(el.selectedIndex+(move?step:1)+el.options.length)%el.options.length
      el.dispatchEvent(new Event('change'))
    }else if(move){
      let next=nodes[(nodes.indexOf(el)+step+nodes.length)%nodes.length]
      if(panel===$('garage')&&!horizontal){
        const rows=[...new Set(nodes.map(n=>n.offsetTop))]
        const row=rows[(rows.indexOf(el.offsetTop)+step+rows.length)%rows.length]
        const distance=n=>abs(n.offsetLeft+n.offsetWidth/2-el.offsetLeft-el.offsetWidth/2)
        next=nodes.filter(n=>n.offsetTop===row).sort((a,b)=>distance(a)-distance(b))[0]
      }
      next.focus()
      next.scrollIntoView({block:'nearest',inline:'nearest'})
    }else if(tap(0))el.click()
  }
  function poll(dt,paused){
    let p
    try{
      const pads=Array.from(navigator.getGamepads?.()||[]).filter(g=>g?.connected&&g.axes.length>=2&&g.buttons.length>=10)
      p=pads.find(g=>g.buttons.some(b=>b.pressed))||pads.find(g=>g.index===pad?.index)||pads[0]
    }catch{}
    if(p?.index!==pad?.index||p?.id!==pad?.id){
      stop();pad=p
      actuator=p?.vibrationActuator?.playEffect?p.vibrationActuator:null
      trigger=!!actuator?.effects?.includes('trigger-rumble')
      previous=[];failed=false;lastPanel=null;heldDirection=0;report()
      document.body.classList.toggle('gamepad',!!p)
    }
    const active=p&&document.hasFocus()
    const buttons=active?p.buttons.map(b=>b.pressed):[]
    const tap=i=>buttons[i]&&!previous[i]
    if(active&&buttons.some((b,i)=>b&&!previous[i]))actions.start()
    blockA=buttons[0]&&(paused||blockA)
    blockB=buttons[1]&&(paused||blockB)
    if(paused&&active)navigate(p,buttons,tap)
    else if(active){
      lastPanel=null;heldDirection=0
      if(tap(9))actions.pause()
      if(tap(3))actions.camera()
      if(tap(2))actions.reset()
      if(tap(11))center()
      if(tap(4))actions.prism()
      if(tap(13))actions.pace()
      const x=axis(p.axes[2],.15),y=axis(p.axes[3],.15)
      if(x||y)look(x*3.45*dt,y*1.86*dt)
    }
    previous=buttons
    if(!paused&&drag===null){
      hold-=dt
      if(hold<0){
        view.yaw*=Math.exp(-5.8*dt)
        view.pitch*=Math.exp(-5.8*dt)
      }
    }
    view.rear=!!buttons[5]
    if(!active||paused)return {}
    const x=axis(p.axes[0])
    const gas=axis(p.buttons[7].value,.035),brake=axis(p.buttons[6].value,.035)
    const busy=buttons.some(Boolean)||gas||brake||x||axis(p.axes[1])||axis(p.axes[2],.15)||axis(p.axes[3],.15)
    return {steer:x*(.45+.55*abs(x)),gas,brake,skid:buttons[0]&&!blockA,boost:buttons[1]&&!blockB,busy}
  }
  function feedback(s,now){
    if(s.crashPulse>0){
      // Repeated contacts during a scrape should not restart the first hit.
      if(now-crashAt>360||s.crashPulse>force+.15){
        crashAt=now;force=unit(.43+.85*s.crashPulse);side=s.crashSide;next=0
      }
      s.crashPulse=0
    }
    if(!level||!actuator||failed||!document.hasFocus())return stop()
    if(s.gear!==gear){shift=now+92;gear=s.gear}
    const moving=unit(s.speed/6),ground=s.air?0:moving
    const stroke=max(...s.wheels.map(w=>abs(w.rate)))
    rough=max(rough,unit((stroke-.26)*.75)*ground)
    if(now<next)return
    const rpm=s.rpm,spin=unit(max(...s.wheels.map(w=>w.slip))-.1)*ground
    const slide=unit(abs(s.slip)*4.2)*ground
    const age=now-crashAt
    const shiftKick=unit((shift-now)/92)*moving
    const engine=(.018+.033*rpm+.031*s.pedal)*(.79+.21*sin(now*(.021+.015*rpm)))*moving
    const brakes=unit(s.braking*1.25-.23)*ground*(sin(now*.076)>0?1:.24)
    const curb=(s.curbPulse||0)*ground
    const pull=unit(s.ax/10)*moving
    const bedStrong=unit(.013*moving+.09*engine+curb*.88+rough*.39+shiftKick*1.2+.12*pull+.47*slide+(s.boosting?.46:0))
    const bedWeak=unit(engine+rough*.57+slide*.54+spin*.49+brakes*.62+curb*.55)
    // Short hard strike, a gap for the motors to spin down, then a
    // bass-heavy second hit. Ease road vibration back in during the decay.
    const strike=age<108
    const tail=unit((age-342)/290)
    const hit=strike?force:age<175?0:force*(1-tail)**2
    const bed=force>0?tail:1
    const strong=unit(bed*bedStrong+hit)
    const weak=unit(bed*bedWeak+hit*(strike?1:.27))
    const snap=hit*(strike?1:.49)
    const left=unit(bed*(brakes*1.25+curb*.64+slide*.32)+snap*(.63-.37*side))
    const right=unit(bed*(spin*1.19+pull*.12+shiftKick*.85+(s.boosting?.63:0))+snap*(.63+.37*side))
    if(max(strong,weak)<.015)return stop()
    const rebound=age>=175&&age<342
    next=strike?crashAt+175:rebound?crashAt+342:now+32;last=now
    // Some Xbox drivers expose trigger rumble but ignore the grip channels
    // on that path. Send both heavy pulses directly to the grip motors.
    const type=trigger&&!(age<342&&actuator.effects?.includes('dual-rumble'))?'trigger-rumble':'dual-rumble'
    const fallback=()=>{
      if(last!==now)return
      if(trigger)trigger=false
      else failed=true
      report()
    }
    try{
      running=true
      actuator.playEffect(type,{duration:strike?108:rebound?170:82,startDelay:0,strongMagnitude:strong*level,weakMagnitude:weak*level,leftTrigger:left*level,rightTrigger:right*level})?.catch(fallback)
    }catch{fallback()}
    rough=0
  }
  return {view,poll,feedback,stop,center}
}
