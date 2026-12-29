export function phoneControls(pause){
  const touch=matchMedia('(pointer:coarse)').matches
  const full=document.getElementById('full'),root=document.documentElement
  const standalone=navigator.standalone||matchMedia('(display-mode: standalone)').matches
  full.hidden=!touch||!!standalone
  const tip=()=>{pause();document.getElementById('installTip').hidden=false}
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else if(document.webkitFullscreenElement)document.webkitExitFullscreen()
      else if(document.fullscreenEnabled)await root.requestFullscreen({navigationUI:'hide'})
      else if(document.webkitFullscreenEnabled)root.webkitRequestFullscreen()
      else tip()
    }catch{tip()}
  }
  const vibe=document.getElementById('vibe')
  const supported=touch&&typeof navigator.vibrate==='function'
  document.getElementById('vibeRow').hidden=!supported
  let until=0,gear=1,boost=false,slide=false
  function stop(){
    if(supported&&until)navigator.vibrate(0)
    until=0
  }
  vibe.onchange=stop
  function pulse(pattern,duration,now,force=false){
    if(!supported||!vibe.checked||(!force&&now<until))return
    navigator.vibrate(pattern)
    until=now+duration
  }
  function feedback(s,now){
    if(!supported)return
    if(s.crashPulse&&now>=until-100)pulse([Math.round(38+62*s.crashPulse),52,129],370,now,true)
    else if(s.boosting&&!boost)pulse([22,27,43],140,now)
    else if(s.curbPulse>.4)pulse(21,250,now)
    else if(s.drifting&&!slide)pulse([13,32,13],220,now)
    else if(gear!==s.gear)pulse(13,95,now)
    gear=s.gear;boost=s.boosting;slide=s.drifting
  }
  return {touch,stop,feedback,tap:()=>pulse(9,40,performance.now())}
}
