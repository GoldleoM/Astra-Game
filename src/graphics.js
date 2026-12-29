import * as T from 'three'
import {interpolator} from './interpolate'
import {upscaler} from './upscale'
import {Reflector} from 'three/addons/objects/Reflector.js'
import vista from '../assets/vista.png'
import night from '../assets/night.png'
import track from '../assets/track.webp'
import ice from '../assets/ice.webp'
import grit from '../assets/grit.webp'
import branchTexture from '../assets/bough.png'
import snowDiffuse from '../assets/snow_02_Diffuse_4k.jpg'
import snowNormal from '../assets/snow_02_nor_gl_4k.jpg'
import snowRoughness from '../assets/snow_02_Rough_4k.jpg'
import rockDiffuse from '../assets/rock_face_03_Diffuse_2k.jpg'
import rockNormal from '../assets/rock_face_03_nor_gl_2k.jpg'
import barkDiffuse from '../assets/bark_willow_02_Diffuse_2k.jpg'
import hdrData from '../assets/winter.hdr'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'

export const features=['Snow noise','Tire normal maps','Ice roughness','Ambient occlusion','HDR sky','Soft shadows','Lake reflections','Snow scattering','Snow spray','Headlight beams','Motion blur','Color grade']
export const switches=features.map(()=>({value:1}))
export const fx=Object.fromEntries(switches.map((x,i)=>['f'+i,x]))
const defs=features.map((_,i)=>'uniform float f'+i+';').join('\n')
export const sunDir=new T.Vector3(-.303,.211,-1).normalize()
export const lensFlare={value:1}
export const lights={value:new T.Vector4()}
export const skyTex={value:null}
const citySky={value:null},dark={value:0},cloudTime={value:0},cloudMap={value:null}
Object.assign(fx,{dark,citySky,cloudTime,cloudMap})
export const enabled=n=>switches[n].value===1

export async function loadTextures(){
  const loader=new T.TextureLoader()
  const [sky,road,rough,aggregate,needles,snowMap,snowN,snowR]=await Promise.all([vista,track,ice,grit,branchTexture,snowDiffuse,snowNormal,snowRoughness].map(url=>loader.loadAsync(url)))
  const [bark,rock,rockN]=await Promise.all([barkDiffuse,rockDiffuse,rockNormal].map(url=>loader.loadAsync(url)))
  rock.colorSpace=bark.colorSpace=sky.colorSpace=needles.colorSpace=T.SRGBColorSpace
  bark.wrapS=bark.wrapT=T.RepeatWrapping
  bark.repeat.set(1,9)
  needles.anisotropy=4
  for(const tex of [road,rough,aggregate,snowMap,snowN,snowR]){
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.anisotropy=16
    tex.flipY=false
  }
  skyTex.value=sky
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
  citySky.value=await loader.loadAsync(night)
  citySky.value.colorSpace=T.SRGBColorSpace
  return {sky,road,rough,aggregate,needles,snowMap,snowN,snowR,bark,rock,rockN}
}

const skyFn=`
uniform sampler2D vista;
uniform sampler2D citySky;
uniform sampler2D cloudMap;
uniform float cloudTime;
uniform float dark;
uniform vec3 sun;
vec3 skyColor(vec3 r){
  float az=atan(r.x,-r.z);
  float el=asin(clamp(r.y,-1.,1.));
  if(dark>.5){
    float s=1.-abs(mod(.5+az*.399,2.)-1.);
    vec3 col=texture2D(citySky,vec2(s,clamp(.13+1.53*el,.04,1.))).rgb;
    vec2 p=.014*r.xz/max(.18,r.y)+vec2(.00028,.00014)*cloudTime;
    float n=.52*texture2D(cloudMap,p).r+.25*texture2D(cloudMap,p*2.08).r+
      .14*texture2D(cloudMap,p*4.35).r+.075*texture2D(cloudMap,p*8.23).r+
      .04*texture2D(cloudMap,p*16.7).r;
    vec3 storm=mix(vec3(.009,.013,.05),mix(vec3(.043,.112,.196),vec3(.135,.045,.142),.5+.5*r.x),
      smoothstep(.34,.75,n)*(1.-.56*r.y));
    return mix(col*.77,storm,smoothstep(.31,.69,el));
  }
  float u=.5+az*.41;
  u=1.-abs(mod(u,2.)-1.);
  vec2 uv=vec2(u, .09+el*1.18);
  vec3 c=texture2D(vista,clamp(uv,0.,1.)).rgb;
  c=mix(c,vec3(.025,.12,.34),smoothstep(.77,1.15,uv.y));
  c=mix(vec3(.43,.53,.68),c,smoothstep(-.2,.01,el));
  float d=distance(r,sun);
  c+=vec3(1.,.64,.29)*(.012/(.024+d)+9.*exp(-d*130.));
  return mix(vec3(.52,.72,.95),c,f4);
}`
export function lighting(scene,renderer){
  const dome=new T.Mesh(new T.SphereGeometry(50,64,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{vista:skyTex,sun:{value:sunDir},...fx},
    vertexShader:`varying vec3 ray;
    void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader:defs+skyFn+`
    varying vec3 ray;
    void main(){gl_FragColor=vec4(skyColor(normalize(ray)),1.);}`
  }))
  dome.frustumCulled=false
  dome.renderOrder=-100
  const hdr=new HDRLoader().parse(hdrData.buffer)
  const environment=new T.DataTexture(hdr.data,hdr.width,hdr.height,T.RGBAFormat,hdr.type)
  environment.mapping=T.EquirectangularReflectionMapping
  environment.magFilter=environment.minFilter=T.LinearFilter
  environment.flipY=true;environment.needsUpdate=true
  dome.layers.enable(1)
  scene.add(dome)
  scene.environment=environment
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
  // A lower-resolution second view, reflected around the plane of the lake.
  const lake=new Reflector(new T.PlaneGeometry(1650,2090),{textureWidth:1024,textureHeight:576,multisample:0,clipBias:.001})
  lake.rotation.x=-Math.PI/2
  lake.position.set(0,-1.35,-235)
  lake.material.fragmentShader=lake.material.fragmentShader.replace('vec4 base = texture2DProj( tDiffuse, vUv );',`
    vec3 p=vUv.xyz/vUv.w;
    float ripple=sin(p.y*1700.+sin(p.x*130.))*cos(p.x*322.+p.y*33.);
    vec4 base=texture2D(tDiffuse,p.xy+vec2(.001,.002)*ripple);
  `).replace('blendOverlay( base.rgb, color )','base.rgb*vec3(.56,.74,.87)+vec3(.03,.063,.09)+.024*ripple')
  const plain=new T.Mesh(lake.geometry,new T.MeshBasicMaterial({color:0x6384a0}))
  plain.position.copy(lake.position)
  plain.rotation.copy(lake.rotation)
  scene.add(lake,plain)
  const blue=new T.PointLight(0x167fff,1,15,1.7),pink=new T.PointLight(0xff1764,1,15,1.7)
  scene.add(blue,pink)
  return (x,quality,night,d,time)=>{
    cloudTime.value=time
    dark.value=night?1:0
    scene.fog.density=night?.00194:.00153
    scene.fog.color.setHex(night?0x27375e:0x7496af)
    skyLight.color.setHex(night?0x98c6ff:0xc4dcff)
    skyLight.groundColor.setHex(night?0x392445:0xb4bfd6)
    skyLight.intensity=night?.61:1.16
    key.intensity=night?1.12:3.08
    key.color.setHex(night?0x8eb2ff:0xffdfb0)
    blue.position.set(x-4,3.6,2+Math.sin(d*.118)*3)
    pink.position.set(x+4,3.8,2+Math.cos(d*.118)*3)
    blue.intensity=night?31+Math.sin(d*.23)*15:0
    pink.intensity=night?27+Math.cos(d*.21)*13:0
    key.target.position.set(x,0,-19)
    key.position.copy(key.target.position).addScaledVector(sunDir,110)
    renderer.shadowMap.enabled=enabled(5)
    key.castShadow=enabled(5)
    scene.environmentIntensity=night?.085:enabled(4)?.28:.06
    const resolution=Math.min(renderer.capabilities.maxTextureSize,[3072,2048,1024,4096][quality])
    const lakeWidth=quality===3?2560:1024
    lake.getRenderTarget().setSize(lakeWidth,lakeWidth*9/16)
    if(key.shadow.mapSize.x!==resolution){
      key.shadow.mapSize.setScalar(resolution)
      key.shadow.map?.dispose()
      key.shadow.map=null
    }
    lake.visible=!night&&enabled(6)
    plain.visible=!night&&!lake.visible
  }
}

export function groundMaterial(tex){
  const m=new T.MeshStandardMaterial({roughness:1,side:T.DoubleSide})
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,fx,{tracks:{value:tex.road},ice:{value:tex.rough},asphalt:{value:tex.aggregate},head:lights,sun:{value:sunDir}})
    Object.assign(s.uniforms,{snowMap:{value:tex.snowMap},snowN:{value:tex.snowN},snowR:{value:tex.snowR}})
    s.vertexShader='varying vec2 st;varying vec3 worldPos;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      st=uv;
      worldPos=(modelMatrix*vec4(position,1.)).xyz;
    `)
    s.fragmentShader=defs+`varying vec2 st;varying vec3 worldPos;
    uniform sampler2D tracks,ice,asphalt,snowMap,snowN,snowR;
    uniform vec4 head;
    uniform vec3 sun;
    `+s.fragmentShader
    .replace('#include <map_fragment>',`
      float edge=abs(st.x);
      float road=1.-smoothstep(4.2,4.92,edge);
      float off=st.x+.17*sin(st.y*.28)+.12*sin(st.y*.63);
      vec2 trackUV=vec2(off*.1+.5,st.y/24.);
      vec2 snowUV=vec2(worldPos.x*.087,st.y*.097);
      vec3 t=texture2D(tracks,trackUV).rgb;
      vec3 powder=texture2D(tracks,snowUV).rgb;
      float micro=texture2D(ice,st*vec2(.52,.27)).r;
      vec2 fieldUV=st*.21;
      float packedSnow=texture2D(snowMap,fieldUV).r;
      float snowGloss=texture2D(snowR,fieldUV).r;
      vec2 normalSnow=texture2D(snowN,fieldUV).rg-.5;
      vec3 chip=texture2D(asphalt,st*.367).rgb;
      float gravel=texture2D(asphalt,st*.143).r;
      float coarse=texture2D(ice,st*.092).r;
      float salt=clamp((micro-.53)*.3+(coarse-.54)*.41+(gravel-.42)*.52+(chip.r-.42)*.4,-.4,.5);
      float exposed=road*f0*(1.-smoothstep(.52,.81,t.r+salt*.75+smoothstep(3.25,4.5,edge)*.36));
      float alb=mix(.905+(powder.r-.76)*.22,t.r,road);
      float grain=(micro-.55)*.105;
      vec3 snow=vec3(.86,.919,.98)*pow(mix(.95,max(.1,alb+grain),f0),1.73);
      snow*=clamp(.98+(packedSnow-.77)*1.68,.52,1.21);
      float flecks=smoothstep(.57,.93,chip.r+.48*(gravel-.44)+.16*salt);
      vec3 tar=vec3(.098,.111,.13)*max(.13,.41+gravel*.84+(chip.r-.38)*2.8+salt*.7);
      snow=mix(snow,tar+vec3(.63,.69,.75)*flecks,exposed);
      snow+=f0*(chip.r-.38)*.093;
      snow=max(snow,vec3(.007));
      float ridge=exp(-pow(abs(edge-4.95)*1.6,2.));
      float occ=1.-f3*(.19*ridge+.13*smoothstep(6.,16.,edge));
      diffuseColor.rgb=snow*occ;
      vec2 delta=worldPos.xz-head.xy;
      float reach=dot(delta,head.zw);
      float sideDist=abs(dot(delta,vec2(-head.w,head.z)));
      float beam=(1.-smoothstep(.2,1.1,abs(sideDist-.74)/max(.01,reach*.23)))*smoothstep(1.9,5.,reach)*(1.-smoothstep(6.,36.,reach));
    `)
    .replace('#include <roughnessmap_fragment>',`
      float iceval=texture2D(ice,trackUV).r;
      float roughnessFactor=mix(.69+.27*snowGloss,clamp(iceval*.78+(chip.r-.32)*.15,.255,.94),f2*road);
    `)
    .replace('#include <normal_fragment_maps>',`
      vec2 ruts=(mix(powder.gb,t.gb,road)-.5)*vec2(1.,-1.);
      ruts+=(chip.gb-.5)*(.21+.81*exposed);
      ruts+=vec2(normalSnow.x,-normalSnow.y)*(1.-exposed)*2.04;
      normal=normalize(normal+mat3(viewMatrix)*vec3(ruts.x,0.,ruts.y)*f1*1.11);
    `)
    .replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance+=beam*vec3(.27,.33,.4)*f9*(snow+.22);
      float forward=pow(max(0.,dot(sun,normalize(worldPos-cameraPosition))),9.);
      vec3 normalWS=inverseTransformDirection(normal,viewMatrix);
      float thin=pow(max(dot(normalize(worldPos-cameraPosition),normalize(sun-normalWS*.24)),0.),7.);
      float wrap=clamp((dot(normalWS,sun)+.41)/1.41,0.,1.);
      totalEmissiveRadiance+=f7*(.022+.09*forward+.16*thin*(.5+wrap))*vec3(1.,.73,.5)*snow*(1.-.64*road);
    `)
  }
  return m
}

export function film(renderer,scene,camera){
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
    uniform float boost;
    uniform vec2 px,sunUV,pan;
    float ghost(vec2 u,vec2 axis,float pos,float r){
      vec2 v=u-axis*pos;
      float hex=max(abs(v.x),abs(v.y)*.866+abs(v.x)*.5)/r;
      return (1.-smoothstep(.8,1.07,hex))*(.32+.68*hex*hex);
    }
    varying vec2 v;
    void main(){
      vec2 d=v-vec2(.5,.58);
      float speedBlur=.034*smoothstep(.43,1.19,velocity);
      float nitroBlur=.095*smoothstep(.0,.54,boost)+.035*boost;
      float amt=f10*(speedBlur+nitroBlur)*smoothstep(.17,.62,length(d*vec2(1.45,1.)));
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
      vec2 trail=d*amt+pan*(.36+.64*smoothstep(.1,.53,length(d)))*(1.-body*(1.-smoothstep(.45,.56,v.y)));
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
      vec3 grade=c*(1.045+.09*smoothstep(.08,.64,c))*vec3(.975,1.,1.058);
      grade=grade*vec3(1.03,1.,.99)+vec3(.003,.008,.017);
      grade=mix(grade,c*vec3(1.04,1.08,1.18)+vec3(.001,.002,.006),dark);
      grade=mix(vec3(dot(grade,vec3(.27,.63,.1))),grade,1.09);
      grade*=1.-.32*dot(d,d);
      c=mix(c,grade,f11);
      float rush=boost*(.45+.55*smoothstep(.1,.6,length(d)));
      c*=mix(vec3(1.),vec3(.58,1.23,1.74),rush);
      c+=vec3(.002,.081,.18)*rush*(.15+2.7*dot(d,d));
      c=mix(c,1.-.22*exp(-max(c-.78,0.)*4.54),step(vec3(.78),c));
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
      const blur=(rate,extra)=>T.MathUtils.clamp(.014*rate+extra,-.042,.042)*strength
      pan.x=T.MathUtils.damp(pan.x,blur(turn,.024*impact*Math.sign(s.sideSpeed||1)),26,dt)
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
      buffer=target(w,h,gen>1?0:samples,gen>1)
      other=gen>1?target(w,h,0,true):null
      shafts.setSize(Math.floor(w/4),Math.floor(h/4))
      uniforms.px.value.set(1/w,1/h)
    },
    render(speed,trippy,time,surge,d,root){
      if(other)[buffer,other]=[other,buffer]
      uniforms.screenTex.value=buffer.texture
      uniforms.prism.value.set(+trippy,time,surge)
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
