import {fork,tangent,fallen,phase,medianOpen,road as shoulder} from './streets'
import {lampStandard} from './lamp'
import {coconutPalm} from './palms'
import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {point,heading,radial,center,PI} from './world'
import {lights,enabled,fx} from './graphics'
import {architecture} from './architecture'
import {harbor} from './quay'
import {docks,marquee} from './docks'

// Wet asphalt uses a live planar view, warped by the aggregate and standing water.
function pavement(tex){
  const mirror=new Reflector(new T.PlaneGeometry(720,1100),{textureWidth:1280,textureHeight:720,multisample:0})
  mirror.position.set(0,0,-300)
  mirror.rotation.x=-Math.PI/2
  const material=mirror.material
  Object.assign(material.uniforms,{storm:fx.storm,clock:fx.cloudTime})
  Object.assign(material.uniforms,{gravel:{value:tex.aggregate},repairs:{value:tex.repairs},pools:{value:tex.rough},d:{value:0},head:lights,reflectivity:{value:1}})
  material.vertexShader=material.vertexShader.replace('void main()', 'varying vec3 world;void main()').replace('vUv =','world=(modelMatrix*vec4(position,1.)).xyz;vUv =')
  material.fragmentShader=`
  varying vec4 vUv;
  varying vec3 world;
  uniform sampler2D tDiffuse,gravel,pools,repairs;
  uniform float d,reflectivity;
  uniform vec3 storm;
  uniform float clock;
  uniform vec4 head;
  // A damped wave train behind a moving crest. Each cell has its own
  // impact phase and each new drop lands at a different point.
  vec3 ripple(vec2 uv,float footprint,float phaseShift){
    vec2 cell=floor(uv);
    vec3 key=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
    key+=dot(key,key.yzx+33.33);
    vec3 seed=fract((key.xxy+key.yzz)*key.zyx);
    float cycle=clock*(1.22+.63*seed.z)+phaseShift+seed.x;
    float age=fract(cycle);
    vec2 center=.34+.32*fract(seed.yz+floor(cycle)*vec2(.618,.414));
    vec2 delta=fract(uv)-center;
    float r=length(delta);
    float offset=r-age*(.28+.066*seed.y);
    float width=.016+footprint*.37;
    float front=exp(-offset*offset/(width*width));
    float fade=(1.-smoothstep(.29,.348,r))*(1.-age)*(1.-smoothstep(.035,.195,footprint));
    float train=sin(94.*offset)*exp(-abs(offset)*16.)*(1.-smoothstep(-.01,.028,offset));
    float slope=(train+.72*front)*fade;
    float crown=exp(-r*31.-age*19.);
    return vec3(slope*delta/max(.001,r),fade*(front+.57*abs(train))+crown);
  }
  void main(){
    float lon=d-world.z;
    float t=mod(lon,540.);
    float gap=(18.+3.*sin(lon*.024))*(.5-.5*cos(3.141593*clamp((t-76.)/133.,0.,1.)))*(.5-.5*cos(3.141593*clamp((440.-t)/133.,0.,1.)));
    float base=world.x-(9.*sin(lon*.014-.94)+4.*sin(lon*.028+1.83)+13.*sin(.019*lon-1.35)+4.6*cos(.037*lon+.67)+6.*sin(.009*lon));
    float x=abs(base)-gap-12.45;
    vec2 p=vec2(x,lon);
    vec3 chip=texture2D(gravel,p/3.).grb;
    vec3 wear=texture2D(repairs,p/vec2(14.4,42.)).rgb;
    float lane=abs(mod(x,3.6)-1.8);
    float tracks=1.-smoothstep(.08,.38,abs(lane-.82+(wear.r-.5)*.32+.075*sin(lon*.54)));
    float seal=wear.g,repair=wear.b;
    float rough=texture2D(pools,p*vec2(.16,.074)).r;
    float pool=texture2D(pools,p*vec2(.36,.12)).r;
    float near=1.-smoothstep(17.,96.,abs(world.z));
    vec2 q=vUv.xy/vUv.w;
    vec2 n=(chip.gb-.5)*vec2(.033,-.033)+vec2(.003,.02)*(rough-.54);
    float puddle=smoothstep(.43,.85,pool+.18*chip.r+.34*(wear.r-.5)+.12*tracks-.18*repair+.21*seal);
    // Outside the quay rail the reflected city breaks up in long moving ripples.
    float quay=step(base,0.)*smoothstep(15.25,16.6,x)*max(smoothstep(.61,.8,cos(lon*.015)),smoothstep(3.95,5.2,gap));
    vec2 swell=texture2D(pools,p*vec2(.036,.19)+clock*vec2(.009,.025)).gb-.5;
    n*=1.-.35*tracks+.48*repair;
    float footprint=length(fwidth(vec2(world.x,lon)));
    float splash=0.;
    vec2 waves=vec2(0.);
    if(storm.x>0.&&abs(world.z)<32.){
      vec2 ground=vec2(world.x,lon);
      vec3 wave=ripple(ground*1.69,footprint*1.69,0.);
      wave+=ripple(mat2(.8,.6,-.6,.8)*ground*2.63+12.7,footprint*2.63,.57)*.79;
      puddle=mix(puddle,1.,storm.x*.29);
      float visibility=storm.x*(1.-smoothstep(9.,32.,abs(world.z)))*(.31+.69*puddle);
      waves=wave.xy*visibility;
      splash=wave.z*visibility;
    }
    q+=mix(n*near*(1.-puddle*.79)+waves*vec2(.026,.049),swell*vec2(.027,.18),quay);
    vec3 reflection=vec3(0.);
    for(int i=-3;i<=3;i++){
      float f=float(i);
      reflection+=texture2D(tDiffuse,q+vec2(0.,.007)*f*(1.-puddle*.94)*near).rgb/7.;
    }
    float asphalt=(.55+.94*wear.r)*(1.-.23*tracks-.44*repair-.53*seal);
    vec3 c=vec3(.027,.032,.047)*(.36+chip.r*1.58+rough*.28)*asphalt;
    // Six 3.6 m lanes on each carriageway. Reverse the directional arrows
    // across the central reservation. Antialias the paint in metres.
    float aa=clamp(fwidth(x)*.52,.009,.27);
    float stripe=1.-smoothstep(.089-aa,.089+aa,abs(x-10.8));
    float broken=step(30.,t)*(1.-step(102.,t));
    float median=(1.-smoothstep(.087-aa,.087+aa,abs(x+10.8)))*(1.-broken);
    float lineDist=abs(mod(x+1.8,3.6)-1.8);
    float dash=(1.-smoothstep(.074-aa,.074+aa,lineDist))*step(5.7,mod(lon,9.))*step(abs(x),9.);
    float arrowX=abs(mod(x,3.6)-1.8);
    float arrowZ=-sign(base)*(mod(lon+28.,72.)-36.);
    float shaft=step(-2.15,arrowZ)*step(arrowZ,.95)*(1.-smoothstep(.115-aa,.115+aa,arrowX));
    float tip=step(.24,arrowZ)*step(arrowZ,2.15)*(1.-smoothstep(.065-aa,.065+aa,abs(arrowX-(2.15-arrowZ)*.348)));
    float arrow=max(tip,shaft)*step(abs(x),10.6);
    float stud=(1.-smoothstep(.019,.06,abs(lineDist-.158)))*(1.-smoothstep(.04,.095,abs(mod(lon,9.)-5.42)))*step(abs(x),9.);
    vec3 paint=vec3(.73,.47,.028)*median+vec3(.47,.51,.58)*(dash+stripe+arrow);
    paint*=mix(1.,smoothstep(.15,.42,chip.r+.19*wear.r)*(1.-.55*seal),near*.75);
    c+=(paint*(.39+chip.r)+vec3(1.03,.93,.68)*stud)*(1.-smoothstep(34.,122.,abs(world.z)));
    float lampZ=mod(lon-3.+12.,24.)-12.;
    float lampX=x-8.36;
    c+=vec3(.037,.042,.058)*exp(-.027*lampZ*lampZ-.048*lampX*lampX)*(.4+chip.r);
    vec2 delta=world.xz-head.xy;
    float reach=dot(delta,head.zw);
    float off=abs(dot(delta,vec2(-head.w,head.z)));
    float beam=(1.-smoothstep(.14,1.,abs(off-.76)/max(.01,reach*.28)))*smoothstep(2.,5.,reach)*(1.-smoothstep(7.,41.,reach));
    c+=vec3(.16,.23,.36)*beam*((.1+chip.r)*asphalt+dash);
    float fres=pow(1.-clamp(normalize(cameraPosition-world).y,0.,1.),4.);
    float gloss=.076+.34*puddle+.11*chip.r+.17*fres+storm.x*.09+.54*splash+.075*tracks;
    c+=reflectivity*reflection*mix(gloss,.68,quay);
    vec3 glint=mix(vec3(.16,.46,.93),vec3(.96,.18,.59),.5+.5*sin(world.x*.76+lon*.25));
    c+=glint*splash*(.17+.36*abs(waves.y))+.38*splash*beam;
    c+=vec3(.16,.25,.45)*storm.y*(.2+pool*.53);
    c+=vec3(1.,.016,.012)*exp(-abs(reach+2.71)*1.87-abs(off-.65)*4.)*.39;
    c+=vec3(.022,.053,.139)*smoothstep(11.6,15.,abs(x));
    gl_FragColor=vec4(mix(c,vec3(.042,.062,.126),smoothstep(88.,360.,-world.z)),1.);
  }`
  return mirror
}
function sign(text,color,vertical=false){
  const cn=document.createElement('canvas')
  cn.width=vertical?256:1024;cn.height=vertical?1024:256
  const g=cn.getContext('2d')
  g.fillStyle='#060b21';g.fillRect(0,0,cn.width,cn.height)
  g.strokeStyle=color;g.lineWidth=9;g.shadowColor=color;g.shadowBlur=23
  g.strokeRect(13,13,cn.width-26,cn.height-26)
  g.font=vertical?'bold 166px "Microsoft YaHei",sans-serif':'italic 900 142px Arial'
  g.fillStyle=color;g.textAlign='center';g.textBaseline='middle'
  if(vertical)[...text].forEach((ch,i)=>g.fillText(ch,128,148+i*240))
  else g.fillText(text,512,136,925)
  const tex=new T.CanvasTexture(cn);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,color:new T.Color(2.6,2.6,2.6)})
}
export async function metropolis(scene,tex){
  const city=new T.Group();scene.add(city)
  const road=pavement(tex);city.add(road)
  const blocks=new Map(),box=new T.BoxGeometry()
  const [{wall,shop,stone,retailMap},updateDocks,billboard]=await Promise.all([architecture(tex),docks(city),marquee()])
  const waterfront=harbor(retailMap)
  const plain=new T.MeshBasicMaterial(),deck=new T.MeshStandardMaterial({map:tex.tiles,normalMap:tex.tiles,color:0x7888a1,roughness:.42})
  tex.tiles.repeat.set(2.62,3.12)
  deck.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 tile=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=.16+.79*tile.g;
    `).replace('#include <normal_fragment_maps>',`
      vec3 slope=vec3((tile.rb-.5)*vec2(1.,-1.),1.);
      normal=normalize(tbn*slope);
    `)
  }
  const metal=new T.MeshStandardMaterial({color:0x394a65,metalness:.64,roughness:.31})
  const planes=new T.PlaneGeometry()
  const signs=[sign('夜景酒店','#ff4096',true),sign('電脳都市','#3eeaff',true),sign('不夜城','#ff8148',true),sign('深夜食堂','#ff45cd',true)]
  const store=[sign('PULSE  /  24','#37dcff'),sign('APEX','#ff367e'),sign('TOKYO  08','#ff7748'),sign('NOVA','#bb6aff')]
  const glow=radial(2.2)
  const standard=lampStandard()
  const palm=coconutPalm()
  const apron=new T.PlaneGeometry().rotateX(-PI*.5)
  const spill=new T.MeshBasicMaterial({map:radial(1.5),transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const glowColors=[0xff9d44,0xffc779,0xfc7547,0xffedd6,0xffb45a,0x579eff,0xff9347,0x56cbff,0xff3985]
  const lamps=new T.MeshBasicMaterial({map:glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide})
  const colors=[0x09bcff,0xff1675,0x8864ff,0x1b7dff,0xff5731]
  const way=[sign('↖  QUAY','#4be7ff'),sign('ARCADE  ↗','#ff56ae')]
  function sector(k){
    const group=new T.Group(),start=k*60
    let state=(k+173)*14927
    const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
    const batches=new Map(),obj=new T.Object3D()
    let lampId=null,inside=false
    function put(mat,s,x,y,w,h,d,color=0xffffff,angle=-heading(s),strength=1,geom=box){
      if(!inside&&x){
        const side=Math.sign(x)
        x+=side*(shoulder-5.24+fork(s))
        angle+=heading(s)-tangent(s,side)
      }
      obj.position.copy(point(s,x,y));obj.position.z+=start
      obj.rotation.set(0,angle,0);obj.scale.set(w,h,d);obj.updateMatrix()
      record(mat,color,strength,geom)
    }
    function record(mat,color,strength,geom){
      if(!batches.has(mat))batches.set(mat,{geom,list:[]})
      batches.get(mat).list.push([obj.matrix.clone(),new T.Color(color).multiplyScalar(strength),lampId])
    }
    for(const side of [-1,1]){
      for(let i=0;i<10;i++){
        const s=start+3+i*6
        put(deck,s,side*8.1,.025,5.49,.31,6.56)
        put(metal,s,side*5.41,.159,.23,.27,6.21)
        if((s-15)%24===0||((s-9)%24===0&&side<0&&fork(s)>17)){
          const h=.79+.36*(.5+.5*Math.sin(s*.184+side))
          const tint=Math.sin(s*.115)>0?0x41fcd6:side===1?0xff6b99:0x5bafff
          const x=side*(6.96+.22*Math.cos(s*.076))
          put(palm.material,s,x,.21,1,h,1,tint,s*3.14+side,1,palm.geometry)
          put(stone,s,x,.29,1.56,.29,1.56,0x443b48)
          put(plain,s,x,.44,1.31,.035,1.31,tint,-heading(s),1.3)
          put(spill,s,x,.46,4.8,1,4.8,tint,-heading(s),.51,apron)
        }
        put(plain,s,side*5.274,.173,.031,.032,6.2,side<0?0x22c9ff:0xff419f,-heading(s),2.5)
        if((s-3)%24===0){
          lampId=side+'@'+s
          const a=tangent(s,side)
          const base=point(s,side*(fork(s)+shoulder+.41),.18)
          obj.position.copy(base);obj.position.z+=start
          obj.rotation.set(0,-a+(side<0?PI:0),0)
          obj.scale.setScalar(1);obj.updateMatrix()
          record(standard.material,0xffffff,1,standard.geometry)
          obj.position.x-=side*3.49*Math.cos(a);obj.position.y+=9.95
          obj.position.z-=side*3.49*Math.sin(a)
          obj.rotation.set(0,-a,0);obj.scale.set(4.8,3.4,1);obj.updateMatrix()
          record(lamps,0xffe6c3,.56,planes)
          lampId=null
        }
      }
      for(let i=0;i<3;i++){
        const s=start+10+i*20
        const col=colors[Math.floor(rand()*colors.length)]
        const angle=-heading(s)
        if(!(side===-1&&(Math.cos(s*.015)>.63||fork(s)>16.45))){
          // Align the whole frontage to one tangent, including its recessed
          // windows. Offsetting each column along the spline bends the shop.
          const theta=tangent(s,side),sn=Math.sin(theta),cs=Math.cos(theta)
          const width=(19.05+rand()*.69)/cs,depth=13+rand()*6
          const baseX=center(s)+side*(shoulder+4.59+fork(s)+rand()*.41)
          const idx=(k*3+i+(side<0?3:0)+3000000)
          const home=idx%3===1,artDeco=!home&&idx%3===2
          const open=phase(s)>45&&phase(s)<278
          const floors=open?2+Math.floor(rand()*3):home?5+Math.floor(rand()*7):7+Math.floor(rand()**1.6*16)
          const pitch=home?3.12:3.54,height=pitch*floors,top=height+4.72
          const skin=new T.Color(home?1:0,rand(),rand())
          const trim=home?0x81786c:artDeco?0x857767:0x364960
          const accent=home?0xffbd78:col
          const faceAngle=-theta-side*PI*.5
          function part(mat,u,inset,y,w,h,d,color=0xffffff,strength=1,rotation=-theta,geom=box){
            obj.position.set(baseX+sn*u+side*cs*inset,y,start-s-cs*u+side*sn*inset)
            obj.rotation.set(0,rotation,0);obj.scale.set(w,h,d);obj.updateMatrix()
            record(mat,color,strength,geom)
          }
          // Stone podium, tenancy recesses, canopy soffit, and individual
          // shop windows with a different depth and header for each tenant.
          part(stone,0,depth*.5+.72,2.38,depth,4.76,width,0x344053)
          part(stone,0,.37,.19,1.5,.19,width,trim)
          part(stone,0,depth*.5-.52,4.51,depth+1.8,.45,width+.24,trim)
          const unit=width/3
          // Rotate through nine storefronts without repeating across neighbors.
          const first=idx%3*3,cycle=Math.floor(idx/3)
          for(let j=0;j<3;j++){
            const u=(j-1)*unit,tile=((first+(j+cycle)%3)*5+cycle*3)%9
            const recess=.17+.42*rand()
            part(shop,u,recess,2.28,unit-.17,4.02,1,new T.Color(tile,1.04+rand()*.63,0),1,faceAngle,planes)
            part(spill,u,-.94,.192,6.7,1,unit*1.26,glowColors[tile],tile===3?.31:.18,-theta,apron)
            part(stone,u,-.04,4.23,1.76+rand()*.5,.17,unit-.08,0x293649)
            part(stone,u,recess-.32,3.29,.7,.068,unit-.21,0x293344)
            for(const dir of [-1,1]){
              part(plain,u+dir*unit*.29,-.57,4.115,.19,.04,.27,0xffdcaa,2.25)
              part(metal,u+dir*(unit*.5-.17),recess-.06,1.78,.095,3.02,.052)
            }
            part(plain,u,-.85,4.23,.033,.04,unit-.29,tile===5?0x4bafff:0xffc68c,1.24)
            if(tile===1||tile===4){
              for(const dir of [-1,1]){
                part(metal,u+dir*.19,recess-.088,1.53,.075,.75,.044)
                part(plain,u+dir*.19,recess-.129,1.53,.013,.71,.022,0xffcb88,.52)
              }
              part(stone,u,-.28,.253,1.15,.065,2.74,0x161b24)
            }
          }
          for(let j=0;j<4;j++){
            const u=width*(j/3-.5)
            part(stone,u,.2,2.26,1.27,4.4,.31,trim)
            part(stone,u,.13,.52,1.54,.55,.42,0x36323a)
            part(plain,u,-.445,2.54,.03,1.78,.033,0xffdcaa,.91)
          }
          // Wrap the exposed end walls with a lit lobby and bronze dividers.
          for(const dir of [-1,1]){
            const u=dir*(width*.5+.025)
            const faceYaw=-theta+(dir>0?PI:0)
            for(let j=0;j<2;j++){
              const into=.72+depth*(j+.5)/2
              part(shop,u,into,2.27,depth*.5-.14,4.05,1,new T.Color(j?4:1,.78,0),1,faceYaw,planes)
            }
            part(stone,u,depth*.5+.72,4.39,depth+.35,.22,.53,trim)
            for(let j=0;j<5;j++)part(stone,u,.72+depth*j/4,2.22,.14,4.26,.24,trim)
          }
          // A setback above the podium, floor slabs, return corners and
          // vertical fins. Apartments have projecting wraparound balconies.
          const setback=home?.83:artDeco?.63:.21
          part(wall,0,depth*.5+setback,4.72+height*.5,depth,height,width,skin)
          const cols=home?4:artDeco?6:3
          for(let j=0;j<=cols;j++){
            const u=width*(j/cols-.5)
            part(stone,u,setback-.14,4.72+height*.5,home?.54:.42,height,.19,trim)
            if(artDeco)part(plain,u,setback-.362,4.72+height*.5,.035,height-.48,.048,0xffdc9c,.56)
          }
          for(let j=0;j<=floors;j++){
            const y=4.72+j*pitch
            if(home){
              part(stone,0,setback-.58,y,1.58,.21,width+.13,trim)
              if(j===floors)continue
              part(metal,0,setback-1.23,y+1.02,.069,.066,width)
              part(metal,0,setback-1.23,y+.33,.046,.04,width)
              for(let post=0;post<=12;post++){
                part(metal,width*(post/12-.5),setback-1.23,y+.54,.043,.96,.043)
              }
            }else{
              part(stone,0,depth*.5+setback,y,depth+.33,j%4===0?.27:.105,width+.33,trim)
              if(j%6===0&&j>0)part(plain,0,setback-.19,y,.038,.049,width-.32,accent,1.3)
            }
          }
          // Roof parapets, rooftop utilities, stepped penthouses and aerials.
          part(stone,0,depth*.5+setback,top+.2,depth+.51,.41,width+.39,trim)
          const crown=home?0:artDeco?3:1
          for(let j=0;j<crown;j++){
            const w=width-3-j*2.4
            part(wall,0,depth*.5+setback,top+2.04+j*3.54,depth-2.2-j*2,3.54,w,skin)
            part(plain,0,depth*.5+setback,top+3.8+j*3.54,depth-2-j*2,.1,w+.1,accent,1.7)
          }
          const roof=top+.4+crown*3.54
          part(stone,1,depth*.5,roof+1.63,6.5,3.28,5.4,0x65717c)
          for(let j=0;j<3;j++){
            part(stone,-4+j*2.3,depth*.27,roof+.68,2.3,1.36,1.83,0x747474)
          }
          if(!home){
            part(metal,0,depth*.5,roof+7,.18,8,.18)
            part(plain,0,depth*.5,roof+11.1,.25,.28,.25,0xff2421,3.15)
            if(idx%5===0){
              for(const corner of [-1,1]){
                part(plain,corner*(width*.5-.4),.45,roof*.5+2.6,.11,roof-5,.11,col,1.8)
                part(plain,corner*(width*.5-.4),.45,roof+2.2,.14,4.4,.14,col,2.4)
              }
              part(plain,0,.45,roof+.15,.14,.18,width,col,2.2)
            }
          }
          // Projecting sign boxes have a back plate and two support brackets.
          if(idx%4!==2){
            const u=-width*.37,y=home?6.96:8.32,h=home?5.2:7.24
            for(const z of [-1,1])part(metal,u,-.67,y+z*h*.4,3.14,.13,.16)
            part(stone,u,-1.56,y,1.85,h+.14,.26,0x282733)
            for(const dir of [-1,1]){
              part(signs[idx%signs.length],u+dir*.14,-1.56,y,1.79,h,1,0xffffff,.72,-theta+(dir>0?PI:0),planes)
            }
            part(lamps,u-.2,-1.57,y,5.7,h+3,1,col,.19,-theta,planes)
          }
          // Set back the second row to make alleys readable from the main road.
          for(let j=0;j<3;j++){
            const hh=(open?4+Math.floor(rand()*4):10+Math.floor(rand()*24))*3.54
            put(wall,s+6*j,side*(36+rand()*54),hh*.5,14+rand()*10,hh,18,new T.Color(0,rand(),rand()),angle)
          }
        }else{
          if(i===1){
            const district=Math.floor(k/9)
            const index=((k%9)+9)%9
            const terminal=index===0&&district%2===0
            const crane=(index===3||index===5)&&district%3!==1
            if(terminal||crane){
              const module=waterfront[+crane]
              const yaw=PI*.5-tangent(s,-1)
              put(module.material,s,crane?-23:-17.6,0,1,1,1,0xffffff,yaw,1,module.geometry)
              put(lamps,s,crane?-22.3:-17,crane?18:10,24,6,1,crane?0xff8430:0x00cfff,yaw,.17,planes)
            }
          }
          put(metal,s,side*9.56,.53,.15,1.1,20.6)
          put(plain,s,side*9.52,1.1,.14,.067,20.6,0x39c2ff,angle,2.3)
          // Warm strings of market lights along the open quay.
          put(metal,s-10,side*9.4,2.43,.11,4.82,.11)
          put(metal,s+10,side*9.4,2.43,.11,4.82,.11)
          for(let j=0;j<14;j++){
            const at=s-10+j*20/14,y=4.78-.93*Math.sin(PI*j/14)
            const next=at+20/14,dy=4.78-.93*Math.sin(PI*(j+1)/14)-y
            const a=point(at,side*(fork(at)+shoulder+4.16),y+.08)
            const b=point(next,side*(fork(next)+shoulder+4.16),y+dy+.08)
            obj.position.lerpVectors(a,b,.5);obj.position.z+=start
            obj.scale.set(.032,.032,b.distanceTo(a))
            obj.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),b.sub(a).normalize())
            obj.updateMatrix();record(metal,0x403428,1,box)
            put(plain,at,side*9.4,y,.108,.16,.108,0xffac59,4.2)
            put(lamps,at,side*9.4,y,1.24,1.24,1,0xffbd65,angle+PI*.5,.49,planes)
          }
        }
      }
    }
    inside=true
    for(let i=0;i<10;i++){
      const s=start+3+i*6,gap=fork(s),span=gap-shoulder
      if(!medianOpen(s)){
        if(span<2.3)put(metal,s,0,.24,span*1.92,.48,6.42,0xffffff,-heading(s))
        if(span>2.3)put(deck,s,0,.13,2*span-4.5,.26,6.6,0xffffff,0)
        for(const side of [-1,1]){
          const tint=side<0?0x26ebff:0xff308f
          const yaw=-tangent(s,side)
          put(metal,s,side*span,.39,.24,.78,6.84,0xffffff,yaw)
          put(plain,s,side*span,.79,.27,.041,6.84,tint,yaw,1.08)
          if((s-3)%24===0){
            put(standard.material,s,side*(span-.33),.52,1,1,1,0xffffff,yaw+(side>0?PI:0),1,standard.geometry)
            put(lamps,s,side*(span+3.15),10.42,4.2,2.9,1,0xffdebb,yaw,.45,planes)
          }
        }
        if(span>4&&i%2===1){
          const h=phase(s)<328?6+rand()*5:10+rand()**2*43
          put(wall,s,0,h*.5,span*1.42,h,11,new T.Color(rand()>.76?1:0,rand(),rand()),-heading(s))
          put(plain,s,0,h+.04,span*1.44,.1,11,0xff68ac,-heading(s),.85)
        }
      }
      if(phase(s)>164&&phase(s)<331){
        const a=-tangent(s,1)
        put(metal,s,gap+1,11.91,29.7,.77,7.3,0xffffff,a)
        put(plain,s,gap+1,11.48,27.4,.08,.33,i%2?0xf630be:0x7a4aff,a,2.3)
        for(const j of [-12.7,15.62])put(metal,s,gap+j,5.88,.39,11.76,.66,0xffffff,a)
      }
    }
    if(phase(start)===60){
      const s=start+24
      put(metal,s,0,11.6,57,.34,1.3)
      for(const side of [-1,1]){
        put(metal,s,side*27,5.76,.49,11.52,.53)
        put(way[side<0?0:1],s,side*12.45,11.23,11.2,2.66,1,0xffffff,-heading(s),1,planes)
      }
    }else if(k%3===1){
      const s=start+14,span=35+fork(s)*2
      put(wall,s,0,14.4,span,4.2,5.8,new T.Color(0,.55,.96))
      put(metal,s,0,12.1,span,.45,6)
      put(plain,s,0,11.8,span,.083,5.9,0x385bff,-heading(s),1.4)
      if(billboard&&k%2===0)put(billboard,s-3.1,0,14.4,8,4,1,0xffffff,-heading(s),1,planes)
      else put(store[Math.abs(k)%4],s-3.1,0,13.7,7.6,1.65,1,0xffffff,-heading(s),1,planes)
    }
    group.userData.poles=[]
    for(const [mat,{geom,list}] of batches){
      const mesh=new T.InstancedMesh(geom,mat,list.length)
      list.forEach(([matrix,col,id],i)=>{
        mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,col)
        if(!id)return
        const [side,s]=id.split('@').map(Number)
        const base=point(s,side*(shoulder+.41+fork(s)),.19)
        base.z+=start
        group.userData.poles.push({id,base,mesh,i,matrix})
      })
      // The small car cubemap needs the skyline, facade light and signage.
      // Railings, palms and individual lamp hardware stay in the road mirror.
      if(mat!==lamps&&mat!==standard.material&&mat!==palm.material&&mat!==metal&&mat!==stone)mesh.layers.enable(1)
      mesh.receiveShadow=mat===deck
      group.add(mesh)
    }
    city.add(group)
    return group
  }
  const hinge=new T.Matrix4(),offset=new T.Matrix4()
  return (d,on,dt,quality,rw)=>{
    city.visible=on
    if(!on)return
    updateDocks(d,dt,quality)
    const width=quality===3?Math.min(3200,Math.max(1024,Math.ceil(rw/16)*16)):[Math.min(2048,Math.max(1280,Math.ceil(rw/16)*16)),1280,896][quality]
    road.getRenderTarget().setSize(width,width*9/16)
    road.material.uniforms.d.value=d
    road.material.uniforms.reflectivity.value=enabled(6)?1:0
    const current=Math.floor(d/60)
    for(const [id,age] of fallen){
      if(+id.split('@')[1]<d-160)fallen.delete(id)
      else fallen.set(id,age+dt)
    }
    // Retain skyline meshes beyond the fade distance in both directions.
    // Keep detailed street fixtures local to avoid extra reflection draws.
    for(const [k,block] of blocks)if(k<current-10||k>current+10){
      block.children.forEach(child=>child.dispose());city.remove(block);blocks.delete(k)
    }
    for(let k=current-10;k<=current+10;k++){
      if(!blocks.has(k))blocks.set(k,sector(k))
      const group=blocks.get(k)
      group.position.z=d-k*60
      for(const child of group.children){
        child.visible=child.material===wall||Math.abs(group.position.z-30)<330
      }
      for(const pole of group.userData.poles){
        const {id,mesh,i,base,matrix}=pole
        if(!fallen.has(id)&&!pole.hit)continue
        const t=Math.min(1,(fallen.get(id)||0)*1.7)
        if(t===1&&pole.down)continue
        pole.hit=t>0;pole.down=t===1
        hinge.makeRotationX(-1.55*(1-(1-t)**2)).setPosition(base)
        offset.makeTranslation(-base.x,-base.y,-base.z)
        mesh.setMatrixAt(i,hinge.multiply(offset).multiply(matrix))
        mesh.instanceMatrix.needsUpdate=true
      }
    }
  }
}
