import * as T from 'three'
import {fork,tangent} from './streets'
import {point,heading} from './world'

// A single instanced strip. Its moving lobes and luminous cores are visible
// to the street mirror and the environment camera as well as the driver.
export function prismArches(scene){
  const count=96, spacing=4.8
  const strip=new T.PlaneGeometry(1,1,128,1)
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time:{value:0},surge:{value:0}},
    vertexShader:`
      uniform float time,surge;
      attribute float phase;
      varying float along,across,fade;
      void main(){
        float a=uv.x*3.141593;
        float wave=phase*.37-time*.68;
        float spiral=sin(6.*a+wave)*.58+sin(3.*a-.61*wave)*.33;
        float radius=11.29+spiral*(1.+.32*surge)+.42*sin(phase*.26+time);
        float dist=-instanceMatrix[3].z;
        float thick=(uv.y-.5)*(.96+.44*surge);
        vec3 p=vec3(cos(a)*(radius+thick),.23+sin(a)*(radius+thick-1.36),.68*cos(a*4.+wave));
        along=a*2.6+phase*.31-time*.53+.42*spiral;
        across=uv.y*2.-1.;
        fade=(1.-smoothstep(66.,164.,dist))*smoothstep(-15.,-6.,dist)
          *(.16+.84*smoothstep(-.8,.32,sin(phase*.194+1.1)));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float along,across,fade;
      uniform float surge;
      void main(){
        vec3 rgb=.5+.5*cos(along+vec3(.1,4.29,2.28));
        rgb=rgb*rgb+vec3(.015,.006,.056);
        float d=abs(across);
        float w=max(.025,fwidth(across)*.62);
        float core=1.-smoothstep(.0,.065+w,d);
        float halo=exp(-d*5.)*.56;
        float strand=.78*(1.-smoothstep(.0,.023+w,abs(d-.31)));
        vec3 light=(rgb*(3.6*core+strand+halo)+.22*core)*(.68+surge*.35);
        gl_FragColor=vec4(light,fade);
      }`
  })
  material.forceSinglePass=true
  const rings=new T.InstancedMesh(strip,material,count)
  const phases=new T.InstancedBufferAttribute(new Float32Array(count),1)
  strip.setAttribute('phase',phases)
  rings.layers.enable(1)
  rings.frustumCulled=false
  scene.add(rings)
  const matrix=new T.Matrix4()
  return (d,active,time,surge)=>{
    rings.visible=active
    if(!active)return
    material.uniforms.time.value=time
    material.uniforms.surge.value=surge
    for(let i=0;i<count;i++){
      const index=Math.floor(d/spacing)+i%48-5
      const s=index*spacing
      const gap=fork(s)
      const side=i<48?1:-1
      const p=point(s,side*gap)
      if(side<0&&gap<4.5)p.y=-80
      p.z+=d
      rings.setMatrixAt(i,matrix.makeRotationY(-tangent(s,side)).setPosition(p))
      phases.setX(i,index)
    }
    rings.instanceMatrix.needsUpdate=phases.needsUpdate=true
  }
}
