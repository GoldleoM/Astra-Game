import * as T from 'three'
import {interpolator} from './interpolate'
import {upscaler} from './upscale'
import night from '../assets/night.png'
import ice from '../assets/ice.webp'
import grit from '../assets/aggregate.webp'
import clearcoat from '../assets/finish.webp'
import concrete from '../assets/panels.webp'
import pavers from '../assets/pavement.webp'
import panorama from '../assets/bund.webp'
import lightingData from '../assets/lighting.json'
import repairsMap from '../assets/repairs.webp'
import cumulus from '../assets/cumulus.bin'

export const features=['Neon underlights','','','Ambient occlusion','Environment lighting','Soft shadows','Street reflections','','','Headlight beams','Motion blur','Color grade']
export const switches=features.map(()=>({value:1}))
export const fx=Object.fromEntries(switches.map((x,i)=>['f'+i,x]))
const defs=features.map((_,i)=>'uniform float f'+i+';').join('\n')
export const sunDir=new T.Vector3(...lightingData.moon).normalize()
export const lensFlare={value:1}
export const lights={value:new T.Vector4()}
const citySky={value:null},dark={value:0},cloudTime={value:0},cloudMap={value:null}
Object.assign(fx,{dark,citySky,cloudTime,cloudMap,storm:{value:new T.Vector3(1,0,0)}})
export const enabled=n=>switches[n].value===1

export async function loadTextures(){
  const loader=new T.TextureLoader()
  const [rough,aggregate,repairs,panels,tiles,bund,sky,finish]=await Promise.all(
    [ice,grit,repairsMap,concrete,pavers,panorama,night,clearcoat].map(url=>loader.loadAsync(url)))
  for(const tex of [rough,aggregate,repairs,panels,tiles,finish]){
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.anisotropy=16
    tex.flipY=false
  }
  const data=new Uint8Array(256*256)
  let seed=58
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    data[i]=seed>>>24
  }
  const noise=new T.DataTexture(data,256,256,T.RedFormat)
  noise.wrapS=noise.wrapT=T.RepeatWrapping
  noise.magFilter=noise.minFilter=T.LinearFilter
  noise.needsUpdate=true
  cloudMap.value=noise
  citySky.value=sky
  citySky.value.colorSpace=T.SRGBColorSpace
  bund.colorSpace=T.SRGBColorSpace
  bund.wrapS=T.RepeatWrapping
  fx.bund={value:bund}
  return {rough,aggregate,repairs,panels,tiles,finish}
}

const skyFn=`
uniform sampler2D citySky;
uniform sampler2D bund;
uniform sampler2D cloudMap;
uniform highp sampler3D cloudDensity;
uniform int cloudSteps;
uniform float cloudDistance;
uniform float cloudTime;
uniform vec3 storm;
uniform float dark;
uniform vec3 sun;
// Integrate from cloud base toward the anvil. A second lookup on the
// lit side estimates how much of the distant glow reaches the sample.
vec3 bank(vec3 sky,vec3 ray,float flash,float ridge){
  float up=max(.12,ray.y);
  vec3 wind=vec3(cloudTime*.0013,0.,-cloudTime*.00065-cloudDistance*.000045);
  vec3 dir=ray/up;
  vec3 light=normalize(vec3(sin(storm.z),.74,-cos(storm.z)));
  vec3 sum=vec3(0.);
  float transmission=1.;
  float dt=1./float(cloudSteps);
  for(int i=0;i<12;i++){
    if(i>=cloudSteps||transmission<.025)break;
    float h=(float(i)+.5)*dt;
    vec3 p=dir*(.096+.084*h)+wind;
    p.y=h*.43;
    float f=texture(cloudDensity,p).r;
    float detail=texture(cloudDensity,p*5.7+wind*.7).r;
    float layer=smoothstep(0.,.24,h)*(1.-smoothstep(.66,1.,h));
    float density=smoothstep(.41,.78,f+.39*(detail-.5)+.14*ridge)*layer;
    float alpha=1.-exp(-density*dt*3.45/max(.34,up));
    float sunward=texture(cloudDensity,p+light*.058).r;
    float exposed=clamp(.34+(f-sunward)*1.85+.33*h+.23*(detail-.5),.0,1.);
    vec3 color=mix(vec3(.006,.011,.031),vec3(.13,.205,.34),exposed*exposed);
    color+=vec3(.59,.68,1.)*flash*(.38+exposed)*(.38+h);
    sum+=transmission*alpha*color;
    transmission*=1.-alpha;
  }
  return sum+sky*transmission;
}
vec3 skyColor(vec3 r){
  float az=atan(r.x,-r.z);
  float el=asin(clamp(r.y,-1.,1.));
  if(dark>.5){
    float s=1.-abs(mod(.5+az*.399,2.)-1.);
    vec3 col=texture2D(citySky,vec2(s,clamp(.13+1.53*el,.04,1.))).rgb;
    // Distant lit towers across the bay. Keep the promenade below the horizon.
    vec3 bay=texture2D(bund,vec2(.75+.159155*az,clamp(.509+.264*el,.509,.85))).rgb;
    float waterfront=smoothstep(.04,.48,-r.x)*(1.-smoothstep(.12,.36,el));
    col=mix(col,bay*vec3(.72,.85,1.08),waterfront*.86);
    vec2 p=.011*r.xz/max(.095,r.y)+vec2(.00028,.00014)*cloudTime;
    float n=.52*texture2D(cloudMap,p).r+.25*texture2D(cloudMap,p*2.08).r+
      .14*texture2D(cloudMap,p*4.35).r+.075*texture2D(cloudMap,p*8.23).r+
      .04*texture2D(cloudMap,p*16.7).r;
    vec3 clearSky=mix(vec3(.009,.013,.05),mix(vec3(.043,.112,.196),vec3(.135,.045,.142),.5+.5*r.x),
      smoothstep(.34,.75,n)*(1.-.56*r.y));
    vec2 wind=vec2(cloudTime*.0014,-cloudTime*.00082);
    float wisps=texture2D(cloudMap,p*7.3+wind+vec2(n*.018)).r;
    float ridge=smoothstep(.27,.80,n+.14*(wisps-.5));
    vec3 overcast=mix(vec3(.002,.004,.012),vec3(.079,.114,.196),ridge*ridge);
    float dx=atan(sin(az-storm.z),cos(az-storm.z));
    float flash=storm.y*exp(-2.8*dx*dx);
    overcast+=vec3(.52,.66,1.)*flash*(.27+ridge);
    if(cloudSteps>0&&el>.055&&storm.x>0.)
      overcast=mix(overcast,bank(clearSky*.76,r,flash,ridge),smoothstep(.055,.18,el));
    vec3 sky=mix(col*(.77-.18*storm.x),mix(clearSky,overcast,storm.x),smoothstep(.31-.247*storm.x,.69-.52*storm.x,el));
    float angle=length(r-sun);
    float halo=.19*exp(-angle*8.)+.44*exp(-angle*48.);
    float disc=1.-smoothstep(.009,.0105,angle);
    sky+=vec3(.68,.82,1.)*(disc*1.9+halo)*(1.-smoothstep(.38,.91,n))*(1.-.96*storm.x);
    if(flash>.008&&el>.07){
      float bend=.12*(texture2D(cloudMap,vec2(el*.045,storm.z)).r-.5)
          +.033*(texture2D(cloudMap,vec2(el*.34,storm.z)).r-.5)
          +.008*(texture2D(cloudMap,vec2(el*1.14,storm.z)).r-.5);
      float dist=abs(dx+bend-.1*el);
      float branch=abs(dx+bend*.77-.1*el+.68*max(0.,.257-el));
      sky+=vec3(.53,.69,1.)*flash*2.7*exp(-branch*470.)*smoothstep(.11,.18,el)*(1.-smoothstep(.23,.26,el));
      sky+=vec3(.62,.74,1.)*flash*(2.*exp(-dist*55.)+10.*exp(-dist*580.))*smoothstep(.07,.19,el)*(1.-smoothstep(.44,.68,el));
    }
    return sky;
  }
  return vec3(.01,.03,.08);
}`
export function lighting(scene,renderer){
  const density=new T.Data3DTexture(cumulus,64,64,64)
  density.format=T.RedFormat
  density.wrapS=density.wrapT=density.wrapR=T.RepeatWrapping
  density.minFilter=density.magFilter=T.LinearFilter
  density.needsUpdate=true
  const cloudSteps={value:0},cloudDistance={value:0}
  const dome=new T.Mesh(new T.SphereGeometry(50,64,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{sun:{value:sunDir},cloudSteps,cloudDistance,cloudDensity:{value:density},...fx},
    vertexShader:`varying vec3 ray;
    void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader:defs+skyFn+`
    varying vec3 ray;
    void main(){gl_FragColor=vec4(skyColor(normalize(ray)),1.);}`
  }))
  dome.frustumCulled=false
  // Let opaque towers occlude expensive cloud pixels before shading the sky.
  dome.renderOrder=100
  const environment=fx.bund.value.clone()
  environment.mapping=T.EquirectangularReflectionMapping
  environment.needsUpdate=true
  dome.layers.enable(1)
  scene.add(dome)
  scene.environment=environment
  // cmgen's unscaled radiance coefficients. Three applies the cosine kernel.
  const diffuse=new T.LightProbe(new T.SphericalHarmonics3().fromArray(lightingData.sh))
  scene.add(diffuse)
  scene.environmentIntensity=.56
  scene.fog=new T.FogExp2(0xb7c8db,.00225)
  const skyLight=new T.HemisphereLight(0xc4dcff,0xb4bfd6,1.03)
  const key=new T.DirectionalLight(0xffdfb0,3.25)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-37,right:37,top:34,bottom:-34,near:.1,far:205})
  key.shadow.mapSize.set(2048,2048)
  key.shadow.bias=-.00014
  key.shadow.normalBias=.035
  key.shadow.radius=2.5
  skyLight.layers.enable(1)
  scene.add(key,key.target,skyLight)
  const blue=new T.PointLight(0x167fff,1,15,1.7),pink=new T.PointLight(0xff1764,1,15,1.7)
  scene.add(blue,pink)
  return (x,quality,night,d,time,chase)=>{
    cloudTime.value=time
    cloudDistance.value=d
    cloudSteps.value=quality===3?12:quality===0?7:0
    dark.value=night?1:0
    scene.fog.density=night?.00194:.00153
    scene.fog.color.setHex(night?0x27375e:0x7496af)
    skyLight.color.setHex(night?0x98c6ff:0xc4dcff)
    skyLight.groundColor.setHex(night?0x392445:0xb4bfd6)
    const storm=fx.storm.value
    diffuse.intensity=enabled(4)?.092-.034*storm.x:0
    skyLight.intensity=.61-.16*storm.x+1.62*storm.y
    key.intensity=1.12-.19*storm.x+4.4*storm.y
    key.color.setHex(night?0x8eb2ff:0xffdfb0)
    blue.position.set(x-4,3.6,2+Math.sin(d*.118)*3)
    pink.position.set(x+4,3.8,2+Math.cos(d*.118)*3)
    blue.intensity=night?31+Math.sin(d*.23)*15:0
    pink.intensity=night?27+Math.cos(d*.21)*13:0
    if(chase?.active){
      const glow=155/(1+(chase.distance/21)**2)
      blue.intensity+=glow*chase.pulse
      pink.intensity+=glow*(1-chase.pulse)
    }
    key.target.position.set(x,0,-19)
    key.position.copy(key.target.position).addScaledVector(sunDir,110)
    renderer.shadowMap.enabled=enabled(5)
    key.castShadow=enabled(5)
    scene.environmentIntensity=enabled(4)?.21:0
    const resolution=Math.min(renderer.capabilities.maxTextureSize,[3072,2048,1024,4096][quality])
    if(key.shadow.mapSize.x!==resolution){
      key.shadow.mapSize.setScalar(resolution)
      key.shadow.map?.dispose()
      key.shadow.map=null
    }
  }
}

export function film(renderer,scene,camera){
  const mobile=matchMedia('(pointer:coarse)').matches
  const target=(w,h,samples,depth)=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples,
    depthTexture:depth?new T.DepthTexture(w,h,T.UnsignedIntType):null})
  let buffer=target(1,1,2,false),other=null,pending=false,multiplier=1,step=0
  const post=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const shafts=new T.WebGLRenderTarget(1,1)
  const pass=new T.Scene()
  const uniforms={...fx,screenTex:{value:buffer.texture},velocity:{value:0},px:{value:new T.Vector2()},flare:lensFlare,sunUV:{value:new T.Vector2()},rays:{value:shafts.texture}}
  const quad=new T.PlaneGeometry(2,2)
  uniforms.prism={value:new T.Vector3()}
  uniforms.boost={value:0}
  uniforms.shutter={value:mobile?.62:1}
  uniforms.pan={value:new T.Vector2()}
  let prevYaw,prevTilt
  const basicVertex=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`
  pass.add(new T.Mesh(quad,new T.ShaderMaterial({uniforms,vertexShader:basicVertex,fragmentShader:`
    uniform sampler2D screenTex;
    uniform vec2 sunUV,px;
    varying vec2 v;
    void main(){
      vec2 aspect=vec2(px.y/px.x,1.);
      vec2 d=v-sunUV;
      float len=length(d*aspect);
      float mask=0.;
      float visible=0.;
      if(all(greaterThan(sunUV,vec2(0.)))&&all(lessThan(sunUV,vec2(1.)))){
        for(int i=0;i<9;i++){
          float a=float(i)*2.4;
          visible+=smoothstep(1.32,2.6,texture2D(screenTex,sunUV+vec2(sin(a),cos(a))*.009/aspect).r)/9.;
        }
        if(len<.81){
          for(int i=0;i<28;i++){
            float t=(float(i)+.5)/28.;
            vec2 q=sunUV+d*mix(.048,.86,t*t);
            vec3 c=texture2D(screenTex,q).rgb;
            mask+=smoothstep(.65,1.3,c.r)*(.065-.056*t);
          }
        }
      }
      gl_FragColor=vec4(mask*pow(max(0.,1.-len*1.24),2.),visible,0.,1.);
    }`})))
  const shader=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:defs+`
    uniform sampler2D screenTex,rays;
    uniform float velocity,flare,dark;
    uniform vec3 prism;
    uniform float boost,shutter;
    uniform vec2 px,sunUV,pan;
    // Grade in linear light, before the final sRGB conversion. Keep the
    // exposure fixed so passing signs can't change the whole scene.
    vec3 nightFilm(vec3 rgb,vec2 position){
      const vec3 weights=vec3(.2126,.7152,.0722);
      float luma=dot(rgb,weights);
      float peak=max(rgb.r,max(rgb.g,rgb.b));
      float chroma=(peak-min(rgb.r,min(rgb.g,rgb.b)))/max(peak,.0001);
      float shadow=1.-smoothstep(.012,.22,luma);
      float highlight=smoothstep(.14,.78,luma);
      // Petrol-blue shadows, neutral paint and warm practical lights.
      // Reduce the split tone on strongly colored signs and exhaust flames.
      vec3 balance=vec3(1.025,1.,.972)
        +shadow*vec3(-.27,.084,.064)
        +highlight*vec3(.17,.012,-.16);
      rgb*=mix(balance,vec3(1.),chroma*.82);
      rgb.g+=.105*max(rgb.b-rgb.r,0.)*shadow;
      rgb*=1.-.32*smoothstep(.055,.54,dot(position,position));
      // A common film curve for all three channels preserves hues as
      // reflective paint and signs approach display white.
      luma=dot(rgb,weights);
      peak=max(rgb.r,max(rgb.g,rgb.b));
      float x=mix(luma,peak,.46*chroma);
      float gain=(x+.045)/(x*(x+.132)+.136);
      vec3 film=rgb*gain;
      float sat=1.14-.15*shadow-.11*highlight-.095*chroma;
      film=mix(vec3(luma*gain),film,sat);
      // Compress only out-of-gamut chroma toward the same brightness.
      float y=min(.992,dot(film,weights));
      float top=max(film.r,max(film.g,film.b));
      float span=max(.0001,top-y);
      float room=1.-y;
      float excess=max(0.,span-.74*room);
      film=mix(vec3(y),film,1.-excess*excess/(span*(excess+.26*room)));
      return clamp(film+vec3(.0008,.0016,.0031)*shadow,0.,1.);
    }
    float ghost(vec2 u,vec2 axis,float pos,float r){
      vec2 v=u-axis*pos;
      float hex=max(abs(v.x),abs(v.y)*.866+abs(v.x)*.5)/r;
      return (1.-smoothstep(.8,1.07,hex))*(.32+.68*hex*hex);
    }
    varying vec2 v;
    void main(){
      vec2 d=v-vec2(.5,.58);
      float speedBlur=.079*smoothstep(.18,.94,velocity);
      float nitroBlur=.107*smoothstep(.0,.42,boost)+.045*boost;
      float amt=f10*(speedBlur+nitroBlur)*smoothstep(.10,.55,length(d*vec2(1.45,1.)));
      float body=1.-smoothstep(.13,.225,abs(d.x));
      amt*=1.-body*(1.-smoothstep(.45,.56,v.y));
      vec2 uv=v;
      float edge=prism.x*smoothstep(.19,.52,length(d*vec2(1.25,1.)))*(1.-body*(1.-smoothstep(.46,.65,v.y)));
      if(edge>.001){
        float t=prism.y;
        float roll=.034*sin(9.*length(d)-1.5*t)+.017*sin(14.*d.y+t);
        uv+=edge*(vec2(-d.y,d.x)*roll-d*(.056+.055*prism.z+.018*sin(t+12.*d.y)));
      }
      vec3 c=texture2D(screenTex,uv).rgb;
      // Filter high-contrast subpixel edges along the body, especially
      // on single-sampled frames used for reprojection.
      if(abs(d.x)<.37&&v.y<.65){
        vec3 nw=texture2D(screenTex,uv-.52*px).rgb;
        vec3 se=texture2D(screenTex,uv+.52*px).rgb;
        vec3 ne=texture2D(screenTex,uv+vec2(.52,-.52)*px).rgb;
        vec3 sw=texture2D(screenTex,uv+vec2(-.52,.52)*px).rgb;
        vec3 luma=vec3(.24,.66,.10);
        vec2 grad=vec2(dot(ne+se-nw-sw,luma),dot(sw+se-nw-ne,luma));
        vec2 along=vec2(-grad.y,grad.x)/(length(grad)+.001)*px;
        vec3 aa=.5*(texture2D(screenTex,uv+.72*along).rgb+texture2D(screenTex,uv-.72*along).rgb);
        float mask=(1.-smoothstep(.26,.37,abs(d.x)))*(1.-smoothstep(.53,.65,v.y));
        c=mix(c,mix(aa,.25*(nw+ne+sw+se),.45),mask*.67*smoothstep(.035,.33,length(grad)));
      }
      vec2 trail=shutter*(d*amt+pan*(.36+.64*smoothstep(.1,.53,length(d)))*(1.-body*(1.-smoothstep(.45,.56,v.y))));
      if(length(trail)>.0005){
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        float sum=1.;
        for(int i=0;i<10;i++){
          float t=(float(i)+jitter)*.1;
          float weight=1.-.68*t;
          c+=texture2D(screenTex,uv-trail*t).rgb*weight;
          sum+=weight;
        }
        c/=sum;
      }
      if(edge>.001){
        vec2 spread=d*(.011+.009*velocity+.031*prism.z)*edge;
        vec3 split=vec3(texture2D(screenTex,uv+spread).r,c.g,texture2D(screenTex,uv-spread).b);
        c=mix(c,split,.55*edge);
        vec3 echo=vec3(0.);
        for(int j=1;j<=6;j++){
          float k=float(j);
          vec3 tap=texture2D(screenTex,uv-spread*k).rgb;
          echo+=min(max(tap-.47,0.),vec3(2.))*(.5+.5*cos(vec3(.1,4.3,2.1)+k*.84+prism.y))*(1.-k*.11);
        }
        c+=echo*edge*(.14+.18*velocity+.25*prism.z);
      }
      vec3 glow=vec3(0.);
      for(int i=0;i<8;i++){
        float a=float(i)*2.4;
        vec2 q=px*vec2(cos(a),sin(a))*(2.+float(i)*1.56);
        glow+=max(texture2D(screenTex,uv+q).rgb-1.08,0.);
      }
      c+=min(glow,vec3(8.))*(.021+.054*dark);
      vec2 aspect=vec2(px.y/px.x,1.);
      vec2 axis=(sunUV-.5)*aspect;
      vec2 u=(v-.5)*aspect;
      vec2 sunRay=u-axis;
      float a=atan(sunRay.y,sunRay.x);
      float dist=length(sunRay);
      vec2 light=texture2D(rays,v).rg;
      float streak=pow(abs(cos(a*6.)),54.)+pow(abs(cos(a*13.+.12)),80.)*.57;
      float haze=.76+.14*sin(27.*a+.47)+.075*sin(52.*a)+.06*sin(101.*a);
      c+=f4*vec3(1.,.64,.27)*(light.r*haze*.32+light.g*streak*.41*exp(-dist*7.));
      if(flare*light.g*f4>.001){
        vec3 flareRGB=vec3(1.,.37,.12)*(.105*ghost(u,axis,.65,.034)+.23*ghost(u,axis,-.68,.054)+.094*ghost(u,axis,-1.29,.136));
        flareRGB+=vec3(.15,.7,.72)*(.13*ghost(u,axis,.39,.016)+.084*ghost(u,axis,-.91,.092));
        flareRGB+=vec3(1.,.56,.23)*(.17*exp(-abs(sunRay.y)*240.-dist*2.)+.13*exp(-dist*4.));
        c+=flareRGB*light.g*.81;
      }
      c=max(c,vec3(0.));
      float rush=boost*(.45+.55*smoothstep(.1,.6,length(d)));
      c*=mix(vec3(1.),vec3(.58,1.23,1.74),rush);
      c+=vec3(.002,.081,.18)*rush*(.15+2.7*dot(d,d));
      if(f11>.5)c=nightFilm(c,v-vec2(.5,.52));
      else c=mix(c,1.-.22*exp(-max(c-.78,0.)*4.54),step(vec3(.78),c));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`})
  post.add(new T.Mesh(new T.PlaneGeometry(2,2),shader))
  const interpolation=interpolator(renderer,ortho)
  const upscale=upscaler(renderer,ortho)
  function finish(texture){
    uniforms.screenTex.value=texture
    upscale.finish(post)
  }
  return {
    get pending(){return pending},
    boost:uniforms.boost,
    motion(s,dt){
      const {x,y}=camera.rotation
      const delta=y-(prevYaw??y)
      const turn=Math.atan2(Math.sin(delta),Math.cos(delta))/Math.max(.006,dt)
      const tilt=(x-(prevTilt??x))/Math.max(.006,dt)
      prevYaw=y;prevTilt=x
      const impact=s.hit*s.hit
      const pan=uniforms.pan.value
      const strength=enabled(10)?1:0
      const blur=(rate,extra)=>T.MathUtils.clamp(.028*rate+extra,-.062,.062)*strength
      pan.x=T.MathUtils.damp(pan.x,blur(turn-.42*s.omega,.045*impact*Math.sign(s.sideSpeed||1)),26,dt)
      pan.y=T.MathUtils.damp(pan.y,blur(-tilt,.034*impact),26,dt)
      if(!strength)pan.set(0,0)
    },
    present(){
      step++
      pending=step<multiplier
      finish(pending?interpolation.sample(step/multiplier):buffer.texture)
      return pending
    },
    reset(){interpolation.reset();pending=false;prevYaw=prevTilt=undefined;uniforms.pan.value.set(0,0)},
    resize(w,h,samples,gen,scaling){
      upscale.resize(w,h,scaling)
      buffer.dispose();other?.dispose()
      interpolation.release();pending=false
      multiplier=gen
      buffer=target(w,h,samples,gen>1)
      other=gen>1?target(w,h,samples,true):null
      shafts.setSize(Math.floor(w/4),Math.floor(h/4))
      uniforms.px.value.set(1/w,1/h)
    },
    render(speed,trippy,time,surge,d,root){
      if(other)[buffer,other]=[other,buffer]
      uniforms.screenTex.value=buffer.texture
      uniforms.prism.value.set(trippy?(mobile?.23:1):0,time,surge)
      uniforms.velocity.value=speed/59
      renderer.setRenderTarget(buffer)
      renderer.render(scene,camera)
      const source=sunDir.clone().multiplyScalar(240).add(camera.position).project(camera)
      uniforms.sunUV.value.set(.5+.5*source.x,.5+.5*source.y)
      if(dark.value)uniforms.sunUV.value.set(-2,-2)
      renderer.setRenderTarget(shafts)
      renderer.render(pass,ortho)
      step=1
      const blend=other&&interpolation.blend(buffer,camera,root,d,1/multiplier)
      pending=!!blend
      finish(blend||buffer.texture)
    }
  }
}
