import * as T from 'three'
import {enabled,fx} from './graphics'

// Coordinates match the car mesh, with the nose pointing towards -Z.
export const neonColor={value:new T.Color(-1,-1,-1)}
export const neonTint=`
  uniform vec3 neonColor;
  vec3 neonTint(float z){
    if(neonColor.x>=0.)return neonColor;
    vec3 violet=vec3(.30,.011,1.);
    vec3 front=mix(vec3(.005,.62,1.),violet,smoothstep(-1.65,.43,z));
    return mix(front,vec3(.88,.005,.73),smoothstep(.85,2.81,z));
  }
`
export function underlights(root,body,tex){
  const strips=new T.Group()
  body.add(strips)
  const tube=new T.BoxGeometry(1,1,1)
  const emitter=new T.ShaderMaterial({
    uniforms:{neonColor},
    vertexShader:`varying float z;
      void main(){
        z=position.z*1.84+.12;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:neonTint+`varying float z;
      void main(){gl_FragColor=vec4(neonTint(z)*3.2,1.);}`
  })
  for(const side of [-1,1]){
    const rail=new T.Mesh(tube,emitter)
    rail.position.set(side*.89,.113,.12)
    rail.scale.set(.028,.012,1.84)
    strips.add(rail)
  }
  const ends=[]
  for(const end of [-1,1]){
    const lens=new T.MeshBasicMaterial()
    if(end<0)lens.color.setRGB(.01,1.24,2.8)
    else lens.color.setRGB(2.3,.02,1.4)
    ends.push([lens,lens.color.clone()])
    const bar=new T.Mesh(tube,lens)
    bar.position.set(0,.174,end<0?-1.98:1.84)
    bar.scale.set(1.36,.013,.023)
    strips.add(bar)
  }
  // Project the four strips onto a small patch above the contact shadow.
  // The light follows the wheels. Pavement grain stays fixed in world space.
  const uniforms={aggregate:{value:tex.aggregate},wet:{value:tex.rough},distanceRun:{value:0},intensity:{value:1},reflections:fx.f6}
  const spill=new T.Mesh(new T.PlaneGeometry(6.8,10.2).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{...uniforms,neonColor},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 local,street;
      uniform float distanceRun;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        local=position.xz;
        street=vec2(world.x,distanceRun-world.z);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:neonTint+`
      varying vec2 local,street;
      uniform sampler2D aggregate,wet;
      uniform float intensity,reflections;
      void main(){
        vec2 p=abs(local);
        float grain=texture2D(aggregate,street*.37).r;
        float water=texture2D(wet,street*vec2(.16,.074)).r;
        vec2 side=vec2(p.x-.89,max(0.,abs(local.y-.12)-.92));
        vec2 end=vec2(max(0.,p.x-.63),p.y-(local.y<0.?1.98:1.84));
        float r2=min(dot(side,side),dot(end,end));
        float light=.93*exp(-r2*10.)+.32*exp(-r2*1.68);
        float tires=length(vec2((p.x-.83)*1.77,min(abs(local.y+1.22),abs(local.y-1.45))));
        light*=smoothstep(.19,.48,tires);
        float glint=exp(-end.x*end.x*9.-abs(end.y)*1.75);
        float bounce=glint*reflections*(.08+.48*smoothstep(.31,.83,water));
        vec3 rgb=neonTint(local.y)*(light+bounce)*(.49+.87*grain)*intensity;
        gl_FragColor=vec4(rgb,1.);
      }`
  }))
  spill.position.y=.044
  spill.renderOrder=1
  root.add(spill)
  return (s,dt)=>{
    strips.visible=spill.visible=enabled(0)&&(neonColor.value.r<0||neonColor.value.getHex()!==0)
    for(const [lens,base] of ends){
      if(neonColor.value.r<0)lens.color.copy(base)
      else lens.color.copy(neonColor.value).multiplyScalar(2.5)
    }
    uniforms.distanceRun.value=s.d
    uniforms.intensity.value=T.MathUtils.damp(uniforms.intensity.value,s.boosting?1.5:1,11,dt)
  }
}
