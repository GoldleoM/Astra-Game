import * as T from 'three'
import {lighting,loadTextures,lights,film} from './graphics'
import {reflections} from './reflections'
import {route} from './world'
import {metropolis} from './city'
import {traffic} from './traffic'
import {prismArches} from './prism'
import {tireWake} from './wake'
import {skidEffects} from './skid'
import {downpour} from './storm'
import {roadGrit} from './grit'
import {phoneControls} from './mobile'
import {controls} from './controller'
import {idleCamera} from './cinema'
import {fallen} from './streets'
import {initial,advance,slowFactor,cameraRig} from './drive'
import {car} from './svj'
import {engine} from './audio'
import {hud,effects,$} from './hud'
import {timeTrial,clock} from './timeTrial'
import {showroom,finishShot,gridShot,finishCuts,finishSpeed} from './showroom'
import {ghostScene} from './ghost'
import {friends} from './online'
import {startingLineup} from './lineup'
import {fork} from './streets'

async function main(){
  const renderer=new T.WebGLRenderer({canvas:$('game'),powerPreference:'high-performance',antialias:false})
  renderer.info.autoReset=false
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.075,900)
  const textures=await loadTextures()
  const sun=lighting(scene,renderer)
  const [player,city]=await Promise.all([car(scene,textures),metropolis(scene,textures)])
  const post=film(renderer,scene,camera),placeCamera=cameraRig(camera,player.root,lights)
  const s=initial(),keys=new Set(),audio=engine()
  $('volume').onchange=()=>audio.volume=Number($('volume').value)
  const probe=reflections(renderer,scene,player,textures)
  const cars=await traffic(scene,probe.visible)
  const cinema=idleCamera(camera,player.root,cars,post)
  const race=timeTrial(),showGhost=ghostScene(scene,player)
  const lobby=showroom(player,camera)
  race.select(+$('raceLength').value)
  let victory=0,finishSide=1,finishCut=-1
  let nextBeep=3
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  $('traffic').onchange=()=>{
    if(race.active&&+$('traffic').value<18)$('traffic').value='18'
    cars.reset(+$('traffic').value)
  }
  const arches=prismArches(scene)
  const wake=tireWake(scene)
  const tracks=skidEffects(scene)
  const rain=downpour(scene,camera)
  let weather=+$('weather').value
  $('weather').onchange=()=>{weather=+$('weather').value;dirty=true}
  const gravel=roadGrit(scene)
  let prism=!matchMedia('(prefers-reduced-motion: reduce)').matches,time=0,surge=0
  let paused=false,mute=false,mode=0,quality=matchMedia('(pointer:coarse)').matches?2:0,scale=1
  const phone=phoneControls(()=>menu(true))
  const gl=renderer.getContext()
  const adapter=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=adapter?gl.getParameter(adapter.UNMASKED_RENDERER_WEBGL):'WebGL 2'
  if(/RTX 5090/i.test(gpu))quality=3
  let gen=1,baseFrames=0,baseFps=0,generated=0,accumulated=0,rw=0,rh=0
  let boostKick=0,boostWasOn=false
  let start=performance.now(),last=start,frames=0,fps=0,stats=false,dirty=true
  let surface=''
  function size(){
    // WebKit sometimes keeps the previous 100dvh after the browser chrome
    // retracts. Use the same visible height for rendering and hit targets.
    const viewport=window.visualViewport
    if(phone.touch&&viewport&&viewport.height>1&&Math.abs(viewport.scale-1)<.01){
      document.documentElement.style.setProperty('--play-height',viewport.height+'px')
    }
    const {width,height}=$('game').getBoundingClientRect()
    if(width<2||height<2)return
    const key=[width,height,devicePixelRatio,quality,scale,gen].join('/')
    if(surface===key)return
    surface=key
    const ceiling=phone.touch?[3,2.6,2.25,3]:[1.6,1.25,1,2.5]
    const budget=phone.touch?[3500000,2250000,1680000,5000000]:[4150000,2100000,1100000,8294400]
    const pixelRatio=Math.min(devicePixelRatio,ceiling[quality],Math.sqrt(budget[quality]/(width*height)))
    renderer.setDrawingBufferSize(width,height,pixelRatio)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    rw=Math.max(4,Math.round(gl.drawingBufferWidth*scale))
    rh=Math.max(4,Math.round(gl.drawingBufferHeight*scale))
    post.resize(rw,rh,quality===3?4:quality===0?2:0,gen,scale<1)
    frames=baseFrames=0;start=performance.now();accumulated=0
    dirty=true
  }
  function preset(){
    quality=$('quality').selectedIndex
    $('upscale').selectedIndex=quality===3?1:0
    scale=+$('upscale').value
    gen=quality===3?4:1
    $('framegen').value=String(gen)
    size()
  }
  let resizeFrame
  function resize(){
    cancelAnimationFrame(resizeFrame)
    resizeFrame=requestAnimationFrame(size)
  }
  // WebKit can finish laying out the standalone viewport after a rotation
  // event. Observe the actual play surface as well as the browser viewport.
  const observer=new ResizeObserver(resize)
  observer.observe($('game'))
  for(const event of ['resize','orientationchange','pageshow','fullscreenchange','webkitfullscreenchange']){
    addEventListener(event,resize)
  }
  window.visualViewport?.addEventListener('resize',resize)
  for(const event of ['selectstart','contextmenu','gesturestart','gesturechange']){
    document.addEventListener(event,e=>{
      if(!paused&&e.target.closest?.('#hud,#game'))e.preventDefault()
    },{passive:false})
  }
  $('quality').selectedIndex=quality
  $('quality').onchange=preset
  $('upscale').onchange=()=>{scale=+$('upscale').value;size()}
  $('framegen').onchange=()=>{gen=+$('framegen').value;size()}
  preset()
  function telemetry(on){
    stats=on;$('stats').hidden=!on
    $('toggles').lastElementChild.lastElementChild.checked=on
  }
  effects({'Prism city (T)':[prism,x=>{prism=x;dirty=true}],
    'Idle cinema':[cinema.enabled,x=>cinema.enabled=x],'Performance HUD':[false,telemetry]})
  const prismBox=$('toggles').querySelector('[data-prism]')
  function menu(open,tune=false){
    if(race.phase==='finished'&&!open){freeDrive();return}
    $('overlay').classList.remove('revealing')
    cinema.wake()
    document.querySelectorAll('#touch .active').forEach(b=>b.classList.remove('active'))
    post.reset();accumulated=0;frames=baseFrames=0;start=performance.now()
    paused=open;keys.clear();phone.stop()
    $('installTip').hidden=true
    $('overlay').hidden=!open
    $('online').hidden=true
    $('mainPanel').hidden=false;$('racePanel').hidden=true
    $('mainMenu').hidden=lobby.active
    $('reset').hidden=lobby.active||!!race.duel?.live&&!race.duel.host
    $('resume').firstChild.textContent=lobby.active?'Back to menu ':'Resume drive '
    $('raceOption').hidden=race.active||lobby.active;$('raceExit').hidden=!race.active
    $('reset').firstChild.textContent=race.duel?.live?'Restart race in lobby ':race.active?'Restart race ':'Restart drive '
    $('difficulty').disabled=$('pace').disabled=race.active
    $('traffic').disabled=!!race.duel?.live
    $('title').textContent=tune?'Graphics':lobby.active?'Settings':race.duel?.live?'Clock running':'Paused'
    $('options').hidden=!tune;$('controls').hidden=tune
    if(open){audio.update(s,true,1);input.stop();$('mainPanel').scrollTop=0}
    else document.activeElement?.blur()
    last=performance.now()
  }
  function raceMenu(){
    victory=0
    const finished=race.phase==='finished'
    menu(true)
    $('overlay').classList.toggle('revealing',finished)
    $('photoFinish').classList.toggle('leaving',finished)
    $('photoFinish').hidden=!finished
    $('mainPanel').hidden=true;$('racePanel').hidden=false
    $('racePanel').scrollTop=0
    $('racePanel').classList.toggle('results',finished)
    $('leaderboard').hidden=!finished
    if(finished)showStandings()
    $('lengthRow').hidden=finished
    $('resultHome').hidden=!finished
    $('raceKicker').textContent=(race.duel?.live?'LIVE RACE':race.duel?'FRIEND GHOST':'NEON HARBOR')+'   /   '+(finished?race.length/1000+' KM':'5 DRIVERS')
    $('raceTitle').textContent=finished?placeName()+' place':'Street race'
    $('raceScore').hidden=!finished
    $('raceScore').lastElementChild.textContent=clock(Math.max(0,race.time))
    raceDetails()
    if(!race.duel?.live)$('raceStart').firstElementChild.textContent=finished?'Race again':'Start race'
    $('raceBack').textContent=finished?'Free drive':'Back'
    $('raceStart').focus({preventScroll:true})
  }
  const placeName=()=>['','1st','2nd','3rd','4th','5th','6th'][race.place]
  function showStandings(){
    const body=$('leaderboard').tBodies[0]
    body.replaceChildren()
    const leader=race.standings[0].finish
    for(const [i,driver] of race.standings.entries()){
      const row=body.insertRow()
      if(driver.player)row.className='you'
      if(driver.isBest)row.className='pb'
      row.insertCell().textContent=i+1
      row.insertCell().textContent=driver.name
      const car=row.insertCell()
      car.style.setProperty('--paint',driver.color||'#'+player.orange.color.getHexString())
      car.innerHTML='<svg aria-hidden="true" viewBox="0 0 100 30"><path fill="var(--paint)" stroke="#ffffff75" d="M2 21 5 11 18 10 37 4 55 4 77 13 94 17 99 23 95 25H5Z"/><path fill="#0a1724" d="M30 11 39 6H54L69 13Z"/><g fill="#061125" stroke="#8b9eb0" stroke-width="2"><circle cx="21" cy="22" r="7"/><circle cx="78" cy="22" r="7"/></g></svg><span>Aventador </span>SVJ'
      row.insertCell().textContent=driver.finish==null&&race.duel?.live&&!driver.left?'Racing':driver.finish==null?'DNF':clock(driver.finish)
      const gap=Math.round(driver.finish*1000)-Math.round(leader*1000)
      row.insertCell().textContent=!i||driver.finish==null?'—':'+'+(gap/1000).toFixed(3)
    }
  }
  function raceDetails(){
    $('raceBest').textContent=race.best===null?'—':clock(race.best)
    let message
    if(race.phase==='finished'){
      message=race.improved?'New personal best! ':race.rank?'New top-four time. ':'Your top four are unchanged. '
      message+=race.temporary?'Run saved for this session only.':race.count+' / 4 runs saved for this distance.'
    }else{
      const level=$('difficulty').selectedOptions[0].textContent
      message=(race.count?'You + Best Ghost + 3 CPU':'You + 4 CPU')+' ('+level+'). '
      message+=race.count>1?'Only the cyan ghost is non-contact. Other saved runs guide CPU drivers. ':'Your fastest run becomes the cyan Best Ghost. '
      message+='Light traffic or higher. No police.'
    }
    $('raceInfo').textContent=message
    if(race.duel?.live){
      const remaining=race.field.filter(o=>!o.finished)
      const duel=race.duel
      $('raceStart').firstElementChild.textContent=duel.ended?'Race a friend':duel.waiting?'Returning…':'Return to lobby'
      if(duel.ended){$('raceInfo').textContent='The host left. This lobby is closed.';return}
      if(duel.error){$('raceInfo').textContent=duel.error;return}
      if(duel.waiting){
        $('raceInfo').textContent=duel.host?'Returning once the other drivers finish.':'Waiting for the host to return to the lobby.'
        return
      }
      $('raceInfo').textContent=remaining.length?'Waiting for '+remaining.map(o=>o.name).join(', ')+'…':
        race.field.some(o=>o.left)?'Race complete. Disconnected drivers are marked DNF.':'All drivers finished.'
    }
  }
  function refreshLive(){
    if(!race.duel?.live||race.phase!=='finished')return
    const player={name:'YOU',player:true,finish:race.time,gridIndex:race.duel.gridIndex}
    race.standings=[player,...race.field].sort((a,b)=>(a.finish??Infinity)-(b.finish??Infinity)||a.gridIndex-b.gridIndex)
    race.place=race.standings.indexOf(player)+1
    $('raceTitle').textContent=placeName()+' place'
    $('photoFinish').querySelector('strong').textContent=placeName().toUpperCase()+' PLACE'
    if(!$('racePanel').hidden){showStandings();raceDetails()}
  }
  function home(){
    race.leave();lobby.open();restart(false)
    $('hud').hidden=true
    $('photoFinish').hidden=true
  }
  function freeDrive(){
    race.leave()
    reset()
  }
  function reset(){
    if(!race.duel?.live)return restart(race.active,race.duel)
    if(paused&&race.duel.host&&race.phase!=='finished')race.duel.returnToLobby(true)
  }
  function restart(racing,duel=null){
    victory=0;$('photoFinish').hidden=true
    fallen.clear();input.center();input.stop();cars.reset(duel?.live?18:Math.max(racing?18:0,+$('traffic').value))
    document.querySelector('.brand small').textContent=route===3?'NIGHT RUN':'ALPINE RALLY'
    Object.assign(s,initial(),{pace:racing?0:+$('pace').value,snow:s.snow,slow:s.slow,assist:s.assist,sensitivity:s.sensitivity,chase:cars.chase.state,sprint:cars.sprint.state})
    if(racing){
      nextBeep=3
      race.start(s,+$('difficulty').value,duel)
      cars.step(s,0,true)
    }
    $('hud').hidden=lobby.active
    $('raceHUD').hidden=!race.active
    $('hud').classList.toggle('racing',race.active)
    dirty=true
    menu(false)
  }
  $('assist').onchange=()=>s.assist=Number($('assist').value)
  $('pace').onchange=()=>{if(!race.active)s.pace=+$('pace').value}
  function pace(){
    if(race.active)return
    const p=$('pace')
    p.selectedIndex=(p.selectedIndex+1)%p.options.length
    p.onchange()
  }
  $('sensitivity').onchange=()=>s.sensitivity=Number($('sensitivity').value)
  function toggleSound(){
    mute=!mute
    $('waves').setAttribute('d',mute?'M16 9l5 6m0-6-5 6':'M16 8q4 4 0 8M19 5q7 7 0 14')
  }
  const cam=()=>{mode=(mode+1)%3;post.reset()}
  function back(){
    if(!$('online').hidden){$('onlineBack').click();return}
    if(victory){raceMenu();return}
    if(lobby.active&&!paused){
      if(lobby.editing)$('applyPaint').click()
      return
    }
    menu(!paused)
  }
  const input=controls($('game'),{camera:cam,pause:back,reset,start:audio.start,prism:()=>prismBox.click(),pace})
  let pad={}
  $('startRace').onclick=raceMenu
  const lineup=startingLineup(scene,player,camera,()=>{dirty=true})
  const openFriends=friends(race,duel=>{
    race.select(duel.distance);$('raceLength').value=String(duel.distance)
    lobby.close();restart(true,duel)
  },raceMenu,refreshLive,lobby,lineup,showLobby)
  function showLobby(){home();raceMenu();openFriends()}
  $('friendButton').onclick=openFriends
  $('raceLength').onchange=()=>{race.select(+$('raceLength').value);raceDetails()}
  $('endless').onclick=()=>{lobby.close();freeDrive()}
  $('mainMenu').onclick=$('resultHome').onclick=home
  $('homeSettings').onclick=()=>menu(true)
  $('raceOption').onclick=$('ghostButton').onclick=raceMenu
  $('raceStart').onclick=()=>{
    if(race.duel?.live)return race.duel.ended?showLobby():race.duel.returnToLobby()
    lobby.close();restart(true,race.duel)
  }
  $('raceExit').onclick=freeDrive
  $('raceBack').onclick=()=>menu(false)
  $('audio').onclick=toggleSound
  $('camera').onclick=cam
  $('settings').onclick=$('tune').onclick=()=>menu(true,true)
  $('pause').onclick=()=>menu(true)
  $('reset').onclick=reset;$('resume').onclick=()=>menu(false)
  addEventListener('pointerdown',()=>audio.start())
  document.querySelectorAll('[data-key]').forEach(b=>{
    const up=()=>{keys.delete(b.dataset.key);b.classList.remove('active')}
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);phone.tap();keys.add(b.dataset.key);b.classList.add('active')}
    b.oncontextmenu=e=>e.preventDefault()
    b.onlostpointercapture=b.onpointercancel=b.onpointerup=up
  })
  addEventListener('keydown',e=>{
    if(!$('online').hidden){if(e.code==='Escape')back();return}
    if(e.ctrlKey||e.altKey||e.metaKey||e.target.tagName==='SELECT'&&e.code!=='Escape')return
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','F3'].includes(e.code))e.preventDefault()
    if(e.repeat)return
    audio.start()
    if(victory&&!paused){
      if(['Escape','Enter','Space'].includes(e.code)){e.preventDefault();raceMenu()}
      return
    }
    if(lobby.active){
      if(e.code==='Escape')back()
      else if(!paused&&e.code==='KeyF')raceMenu()
      else if(!paused&&e.code==='Enter'&&e.target===document.body)$('startRace').click()
      else if(!paused&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
        const buttons=[...$('showroom').querySelectorAll('button')].filter(b=>b.offsetWidth)
        const index=buttons.indexOf(document.activeElement),step=['ArrowUp','ArrowLeft'].includes(e.code)?-1:1
        buttons[index<0?0:(index+step+buttons.length)%buttons.length].focus()
      }
      return
    }
    switch(e.code){
      case 'KeyF':if(!race.active)raceMenu();break
      case 'KeyP':case 'Escape':back();break
      case 'KeyG':if($('racePanel').hidden)menu(!paused||$('options').hidden,true);break
      case 'KeyC':cam();break
      case 'KeyV':input.center();break
      case 'KeyT':prismBox.click();break
      case 'KeyQ':if(!paused)pace();break
      case 'KeyJ':
        $('framegen').value=String(gen===1?(quality===3?4:2):1)
        $('framegen').onchange();break
      case 'KeyM':toggleSound();break
      case 'KeyR':reset();break
      case 'KeyH':if(!race.active)$('hud').hidden=!$('hud').hidden;break
      case 'F3':telemetry(!stats);break
      default:if(!paused)keys.add(e.code)
    }
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  addEventListener('blur',()=>{keys.clear();if(victory)raceMenu();else if((s.speed>0||race.active)&&!paused)menu(true)})
  const display=$('stats')
  // A bounded sample of actual scene draws, excluding interpolated frames.
  const intervals=new Float32Array(900)
  let samples=0,previousDraw=0
  function frameLow(){
    if(samples<100)return 'Measuring render lows…'
    const sorted=intervals.slice(0,Math.min(samples,intervals.length)).sort()
    const tail=sorted.subarray(-Math.ceil(sorted.length*.01))
    return '1% low  '+Math.round(1000*tail.length/tail.reduce((sum,t)=>sum+t,0))+' render FPS'
  }
  function draw(realDt,replay=false){
    const slow=victory?(reduced.matches?.12:finishSpeed(victory)):slowFactor(s),dt=realDt*slow
    if(victory){
      victory+=realDt
      const offset=s.x-Math.sign(s.x)*fork(s.d),side=Math.sign(s.x)
      s.d+=s.speed*dt*Math.cos(s.yaw)
      s.x=side*fork(s.d)+offset
      for(const wheel of s.wheels)wheel.angle-=s.speed*dt/wheel.radius
      cars.step(s,dt,true,true)
    }
    const n=Math.max(1,Math.ceil(dt*180))
    if(race.duel?.live&&race.phase!=='finished'){
      race.time=Math.max(race.phase==='grid'?-Infinity:race.time,race.duel.elapsed()-dt)
      if(race.phase==='grid'&&race.time>=0)race.phase='running'
    }
    for(let i=0;i<n&&!lobby.active&&!victory;i++){
      const step=race.ready(dt/n)
      if(!step)continue
      advance(s,keys,step,pad)
      cars.step(s,step,race.active,false,race.field)
      if(race.active)race.step(s,step,cars.fleet)
    }
    if(race.duel?.live){
      race.duel.tick(s)
      if(race.phase==='finished'&&!victory&&!paused)refreshLive()
    }
    if(!paused&&race.active&&nextBeep>=0){
      const cue=Math.max(0,Math.ceil(-race.time))
      if(cue<=nextBeep){
        if(!mute&&race.time<.8)audio.countdown(cue)
        nextBeep=cue-1
      }
    }
    if(!victory&&race.phase==='finished'&&!paused){
      finishSide=s.x<Math.sign(s.x)*fork(s.d)?1:-1
      victory=.001;finishCut=-1;keys.clear();input.stop();phone.stop()
      $('photoFinish').classList.remove('leaving')
      $('photoFinish').hidden=false;$('hud').hidden=true
      $('photoFinish').querySelector('strong').textContent=placeName().toUpperCase()+' PLACE'
      $('photoFinish').querySelector('span').textContent=race.length/1000+' KM  /  '+clock(race.time)
    }
    if(victory){
      const cut=reduced.matches?2:victory<finishCuts[1]?0:victory<finishCuts[2]?1:2
      if(cut!==finishCut){
        finishCut=cut
        post.reset()
        $('photoFinish').dataset.cut=String(cut)
        if(!mute)audio.finish(cut,finishSide)
      }
    }
    const clap=rain.step(dt,weather)
    const now=performance.now()
    cinema.step(s,now,lobby.active||race.active||paused||keys.size||pad.busy)
    if(!lobby.active&&!cinema.active)hud(s,race)
    const end=reduced.matches?1.25:finishCuts.at(-1)
    const fade=T.MathUtils.smoothstep(victory,end-.49,end)
    audio.update(s,lobby.active||paused||mute,slow,weather*.5,clap,!!victory,1-fade)
    if(s.boosting&&!boostWasOn)boostKick=1
    boostWasOn=s.boosting
    boostKick=T.MathUtils.damp(boostKick,s.boosting?.37:0,s.boosting?5:9,dt)
    post.boost.value=boostKick*(victory?slow:1)
    accumulated+=dt
    if(replay&&post.pending&&race.phase!=='finished'){if(post.present())generated++;return}
    const visualDt=accumulated
    accumulated=0
    if(dirty)post.reset()
    renderer.info.reset()
    city(s.d,route===3,visualDt,quality,rw)
    const trippy=!lobby.active&&prism&&route===3
    time+=visualDt
    surge=T.MathUtils.damp(surge,s.boosting||s.air?1:s.drifting?.65:0,5,visualDt)
    arches(s.d,trippy,time,surge)
    const tag=race.duel?.live?'LIVE RACE':race.duel?'FRIEND GHOST':race.active?'GHOST RACE':route===3?(trippy?'PRISM RUN':'NIGHT RUN'):'ALPINE RALLY'
    const brand=document.querySelector('.brand small')
    if(brand.textContent!==tag)brand.textContent=tag
    placeCamera(s,mode,visualDt/slow,keys.has('KeyB')?{...input.view,rear:true}:input.view);player.update(s,visualDt)
    if(lobby.active)lobby.place(s,visualDt)
    else if(race.phase==='grid')gridShot(camera,player,s,race.time,race.duel?.live?player.root.position.x-s.x-fork(0):undefined)
    else if(race.phase==='finished'&&!reduced.matches)finishShot(camera,player,s,victory||end,finishSide,victory?finishCut:2)
    else cinema.place(s,now)
    cars.show(s,lineup.active,camera)
    showGhost(race,s,camera,visualDt)
    if(lineup.active)lineup.place(s)
    post.motion(s,victory?realDt:visualDt)
    wake(s,player.root,visualDt,route===3&&!lineup.active&&!lobby.active?weather*.5:0,rh,cars.fleet,quality)
    tracks.update(s,camera,visualDt)
    rain.draw(s,quality,rw,rh)
    gravel(s,player.root,visualDt,quality)
    sun(player.root.position.x,quality,route===3,s.d,time,s.chase)
    probe(s.speed>0||dirty||trippy,quality)
    post.render(victory?s.speed*slow:s.speed,trippy,time,surge,s.d,player.root)
    baseFrames++
    if(post.pending)generated++
    if(victory>end)raceMenu()
  }
  function loop(now){
    const elapsed=Math.min(.09,Math.max(0,(now-last)*.001))
    last=now
    pad=input.poll(elapsed,paused||lobby.active||!!victory)
    if(!paused||dirty){
      const renders=baseFrames
      draw(paused?0:elapsed,gen>1&&post.pending&&!dirty)
      if(!stats||paused||lobby.active||document.hidden){samples=previousDraw=0}
      else if(baseFrames!==renders){
        if(previousDraw)intervals[samples++%intervals.length]=now-previousDraw
        previousDraw=now
      }
      if(!paused&&!lobby.active&&!victory){phone.feedback(s,now);input.feedback(s,now)}
      dirty=false
      frames++
      if(now-start>650){
        baseFps=Math.round(1000*baseFrames/(now-start));baseFrames=0
        fps=Math.round(1000*frames/(now-start));frames=0;start=now
        display.textContent=[gen>1?fps+' display / '+baseFps+' render FPS  ·  '+gen+'×':fps+' FPS   '+(1000/Math.max(fps,1)).toFixed(1)+' ms',(scale<1?rw+'×'+rh+' → ':'')+gl.drawingBufferWidth+'×'+gl.drawingBufferHeight+'   '+$('quality').value,
          frameLow(),
          renderer.info.render.calls+' calls   '+(renderer.info.render.triangles/1000).toFixed()+'k tris',
          renderer.info.memory.textures+' textures   '+renderer.info.memory.geometries+' meshes',
          performance.memory?'JS heap  '+Math.round(performance.memory.usedJSHeapSize/1048576)+' MB':''].join('\n')
      }
    }else{start=now;samples=previousDraw=0}
    requestAnimationFrame(loop)
  }
  home()
  draw(0)
  cinema.wake()
  $('loading').hidden=true
  function followInvite(){
    if(!race.active&&!lineup.active&&/^#join=R-[A-F0-9]{20}$/i.test(location.hash)){raceMenu();openFriends()}
  }
  addEventListener('hashchange',followInvite)
  followInvite()
  if(location.search.includes('test')){
    window.testDrive={camera,player,input,s,keys,draw,renderer,scene,gpu,menu,audio,cars,tracks,rain,cinema,race,get fps(){return fps},get generated(){return generated},get baseFps(){return baseFps}}
  }
  start=last=performance.now()
  requestAnimationFrame(loop)
}
main().catch(e=>{$('loading').textContent='Unable to start • '+e.message;console.error(e)})
