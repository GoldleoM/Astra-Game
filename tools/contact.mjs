import assert from 'node:assert/strict'
import {resolveContact} from '../src/contact.js'
import {center} from '../src/world.js'

function impact(offset,angle,mass=1520,forward=32){
  const s={x:0,d:0,yaw:0,omega:0,forward,sideSpeed:0,rollRate:0,pitchRate:0,hit:0,crashPulse:0}
  const c={d:4.53,x:center(0)+offset,angle,dir:1,speed:20,rotation:0,vx:0,vd:0,offset:0,
    mass,yawRate:0,model:0,lane:2}
  const sin=Math.sin(angle),cos=Math.cos(angle)
  const p0=[mass*c.speed*sin,1620*forward+mass*c.speed*cos]
  const energy=.5*(1620*forward**2+mass*c.speed**2)
  const hit=resolveContact(s,c)
  const vx=c.speed*sin+c.vx,vd=c.speed*cos+c.vd
  assert.ok(Math.abs(1620*s.sideSpeed+mass*vx-p0[0])<1e-6)
  assert.ok(Math.abs(1620*s.forward+mass*vd-p0[1])<1e-6)
  const spin=2480*s.omega**2+mass*(.922**2+2.435**2)*.265*c.yawRate**2
  assert.ok(.5*(1620*(s.sideSpeed**2+s.forward**2)+mass*(vx**2+vd**2)+spin)<=energy+1e-6)
  return {hit,s,c}
}
const light=impact(0,0),heavy=impact(0,0,2110)
assert.ok(light.hit&&heavy.hit&&light.s.forward>heavy.s.forward)
assert.equal(light.s.omega,0)
assert.ok(!impact(0,0,1520,12).hit)
for(let i=1;i<=12;i++){
  const a=impact(i*.09,i*.012),b=impact(-i*.09,-i*.012)
  assert.ok(a.hit&&b.hit)
  assert.ok(Math.abs(a.s.omega+b.s.omega)<1e-8)
  assert.ok(Math.abs(a.s.forward-b.s.forward)<1e-8)
}
console.log('Mass response, momentum, energy, mirrored bumper contacts and separating traffic passed.')
