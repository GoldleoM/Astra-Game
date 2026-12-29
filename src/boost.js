import * as T from 'three'
import {radial} from './world'

// Jet radius falls along the exhaust axis. Each cross-section flickers at
// a slightly different phase as hot gas travels away from the tailpipe.
export function afterburner(body){
  const jets=new T.Group()
  body.add(jets)
  const fire=new T.ShaderMaterial({
    uniforms:{clock:{value:0},thrust:{value:0}},depthWrite:false,transparent:true,
    blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock,thrust;
      varying float f,a;
      varying vec3 N,V;
      void main(){
        f=uv.y;
        a=uv.x*6.2831853;
        float flow=f*22.-clock*33.;
        vec3 p=position;
        float stretch=.93+.085*sin(clock*27.)+.05*sin(clock*57.);
        p.xz*=(1.-pow(f,1.3))*(1.+.19*sin(flow+a*4.)+.09*cos(flow*1.3+a*3.));
        p.y*=stretch*thrust;
        p.x+=f*f*(.024*sin(flow)+.021*cos(a*4.+clock*27.));
        p.z-=.06*f*f;
        vec4 v=modelViewMatrix*vec4(p,1.);
        V=-v.xyz;N=normalMatrix*normal;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      uniform float clock,thrust;
      varying float f,a;
      varying vec3 N,V;
      void main(){
        float wave=.58+.23*sin(f*51.-clock*26.)+.19*sin(a*3.-f*23.+clock*44.);
        vec3 c=mix(vec3(.09,.49,2.),vec3(.32,.04,1.),smoothstep(.05,.43,f));
        c=mix(c,vec3(1.5,.32,.025),smoothstep(.32,.73,f));
        c+=vec3(.65,1.2,1.9)*pow(1.-f,9.);
        float core=abs(dot(normalize(N),normalize(V)));
        gl_FragColor=vec4(c*1.8,thrust*wave*(1.-f*f)*(.54+.68*core));
      }`
  })
  const plume=new T.CylinderGeometry(.05,.05,1.08,24,28,true).translate(0,.54,0)
  const halo=new T.SpriteMaterial({map:radial(2.8),color:0x728dff,blending:T.AdditiveBlending,transparent:true,depthWrite:false})
  const pool=new T.MeshBasicMaterial({map:radial(1.4),color:0x5842ff,blending:T.AdditiveBlending,depthWrite:false,transparent:true})
  const spill=new T.Mesh(new T.PlaneGeometry(1.97,2.3),pool)
  jets.add(spill)
  spill.rotation.x=-Math.PI/2
  for(const side of [-1,1]){
    const jet=new T.Mesh(plume,fire)
    jet.position.set(side*.283,.626,2.329)
    jet.rotation.set(Math.PI/2,side*.08,0,'YXZ')
    jets.add(jet)
    const glow=new T.Sprite(halo)
    glow.position.set(side*.283,.625,2.51)
    glow.scale.set(.59,.57,1);jets.add(glow)
  }
  return (s,dt)=>{
    const u=fire.uniforms
    u.clock.value+=dt
    u.thrust.value=T.MathUtils.damp(u.thrust.value,s.boosting?1:0,s.boosting?26:18,dt)
    jets.visible=u.thrust.value>.035
    halo.opacity=u.thrust.value*.88
    pool.opacity=u.thrust.value*.36
    spill.position.set(0,.052+(s.bodyPitch??s.pitch??0)*2.91-(s.heave??0),2.91)
  }
}
