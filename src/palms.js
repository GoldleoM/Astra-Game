import * as T from 'three'
import {fx} from './graphics'

// A ringed trunk and a spiral of arching fronds. Each leaflet is a folded
// strip with a brighter ridge. All roadside trees share the mesh.
export function coconutPalm(){
  const p=[],color=[],indices=[]
  let seed=939
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function vertex(x,y,z,r,g,b){
    p.push(x,y,z);color.push(r,g,b)
    return p.length/3-1
  }
  function strip(a,b,c,d){
    indices.push(a,b,c,b,d,c)
  }
  const tau=Math.PI*2
  for(let i=0;i<=82;i++){
    const t=i/82,y=t*8.8
    const radius=.16+.16*(1-t)**5+.13*t**12+.025*(i%2)
    for(let j=0;j<10;j++){
      const a=tau*j/10
      const shade=(.48+random()*.19+.29*(i%2))*(.82+.23*Math.sin(a))
      const v=vertex(.76*t*t+radius*Math.cos(a),y+.025*random(),radius*Math.sin(a),
        shade*.32,shade*.21,shade*.145)
      if(i){
        const next=j===9?v-9:v+1
        strip(v-10,next-10,v,next)
      }
    }
  }
  for(let i=0;i<23;i++){
    const a=i*2.39996+random()*.18,dx=Math.cos(a),dz=Math.sin(a)
    const layer=i/22,reach=(3.15+random()*1.25)*(1-.49*layer**5)
    const rise=1.25+3.55*layer,drop=3.58-1.72*layer
    const tone=.38+random()*.52+layer*.25
    function leaf(t,side,bend,tint){
      const r=t*reach
      const y=8.73+layer*.28+rise*t-drop*t*t+bend
      return vertex(.76+dx*r-dz*side,y,dz*r+dx*side,
        .086*tint*tone,.335*tint*tone,.152*tint*tone)
    }
    let prev
    for(let j=0;j<=16;j++){
      const t=j/16,w=.067*(1-.88*t)
      const v=leaf(t,-w,0,1.2)
      leaf(t,w,0,.8)
      if(j)strip(prev,prev+1,v,v+1)
      prev=v
    }
    for(let j=0;j<21;j++)for(const dir of [-1,1]){
      const t=.08+j*.042+random()*.017
      const span=dir*(.22+.54*Math.sin(Math.PI*t))*(.8+random()*.3)
      const tail=.1+.085*random(),sag=.18+random()*.31
      const v=leaf(t,0,0,1.08)
      leaf(t+.049,0,0,.58)
      leaf(t+tail*.58,.61*span,-sag*.27,1.14)
      leaf(t+tail*.58+.038,.61*span,-sag*.34,.65)
      leaf(t+tail,span,-sag,.55)
      strip(v,v+1,v+2,v+3)
      indices.push(v+2,v+3,v+4)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,uniforms:{clock:fx.cloudTime,storm:fx.storm},
    vertexShader:`
      uniform float clock;
      uniform vec3 storm;
      varying vec3 tint;
      void main(){
        mat4 m=modelMatrix*instanceMatrix;
        vec3 pos=position;
        float wind=clock*1.53+m[3].x*.67;
        float sway=smoothstep(5.,8.7,pos.y)*(.04+.059*storm.x)+.045*length(pos.xz)*step(4.,pos.y);
        pos.xz+=sway*vec2(sin(wind)+.25*sin(wind*3.+pos.z),.41*cos(wind*1.4+pos.x));
        vec3 n=normalize(mat3(m)*normal);
        float rim=.22+.78*abs(dot(n,normalize(vec3(.4,.78,-.55))));
        float foliage=step(.1,color.g-color.r);
        vec3 uplight=instanceColor*(.42+.52*foliage);
        tint=color*(vec3(.49,.61,.85)+uplight+storm.y*1.72)*rim;
        tint+=uplight*(.13+.26*foliage)*abs(n.x)*rim;
        vec4 world=m*vec4(pos,1.);
        tint=mix(tint,vec3(.026,.039,.074),smoothstep(115.,307.,distance(cameraPosition,world.xyz)));
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec3 tint;
      void main(){gl_FragColor=vec4(tint,1.);}
    `
  })
  return {material,geometry}
}
