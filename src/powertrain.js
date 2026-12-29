// Shared SVJ limits. The driver chooses the throttle and when to spend nitro.
const gears=[0,15,25,35,44,53,68,80]
export function powertrain(s,dt,gas,steering,shoulder=0){
  const old=s.gear
  if(s.speed>gears[s.gear]&&s.gear<7)s.gear++
  if(s.gear>1&&s.speed<gears[s.gear-1]-3)s.gear--
  const rpm=Math.min(1,.125+.84*s.speed/gears[s.gear])
  s.rpm+=(rpm-s.rpm)*(1-Math.exp(-15*dt))
  s.shift=old!==s.gear ? .107 : Math.max(0,s.shift-dt)
  if(s.boosting)s.boost=Math.max(0,s.boost-dt*.27)
  else if(s.boost<1)s.boost=Math.min(1,s.boost+dt*.067)
  const power=gas*(.46+.54*gas)*(11.65-.085*s.speed)*(s.shift>.042 ? .16 : 1)*(.88+.12*Math.sin(Math.PI*rpm))
  s.drag=.65+.00155*s.speed*s.speed+shoulder*8+steering*steering*1.35
  return power+(s.boosting?11:0)-s.drag
}
