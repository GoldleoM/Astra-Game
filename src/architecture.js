import * as T from 'three'
import {fx} from './graphics'
import tower from '../assets/tower.png'
import homes from '../assets/homes.png'
import retail from '../assets/retail.png'
import shops from '../assets/shops.png'

// Window UVs use whole stories, even on the cut-back upper floors of a tower.
// Materials share a world-space view vector so the reflection moves across the
// glazing when the camera orbits. All positions are relative to the moving origin.
const vertexShader=`
  flat varying vec3 face,style;
  flat varying vec2 extent;
  varying vec3 eye;
  varying vec2 local;
  void main(){
    vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    mat4 world=modelMatrix*instanceMatrix;
    vec4 pos=world*vec4(position,1.);
    face=normalize(mat3(world)*normal);
    eye=cameraPosition-pos.xyz;
    extent=vec2(abs(normal.x)>.5?size.z:size.x,size.y);
    local=uv;
    style=instanceColor;
    gl_Position=projectionMatrix*viewMatrix*pos;
  }
`
const shared=`
  flat varying vec3 face,style;
  flat varying vec2 extent;
  varying vec3 eye;
  varying vec2 local;
  uniform sampler2D citySky,office,apartments,stores,bars,grit;
  float hash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1073,.1137,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  vec3 reflected(vec3 view,vec3 n){
    vec3 r=reflect(-view,n);
    vec2 a=vec2(atan(r.x,-r.z)*.36+.5,.22+r.y*.48);
    a.x=1.-abs(mod(a.x,2.)-1.);
    return texture2D(citySky,clamp(a,.002,.998),1.2).rgb;
  }
  vec3 haze(vec3 c){
    float meters=length(eye);
    // Only dissolve at the outer streaming boundary. Facades reach zero
    // coverage before their block can be removed, including in rear view.
    if(meters>445.){
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(grain<smoothstep(445.,535.,meters))discard;
    }
    float depth=smoothstep(90.,390.,meters);
    return mix(c,vec3(.032,.055,.116),depth*.32);
  }
`
const facade=`
  // The two source photographs have slightly different floor spacings.
  // Remap the sill heights to the actual slab positions.
  float sill(int i,bool home){
    if(i==0)return 0.;
    if(i==1)return home?.141:.161;
    if(i==2)return home?.298:.318;
    if(i==3)return home?.462:.473;
    if(i==4)return home?.647:.630;
    if(i==5)return home?.817:.813;
    return 1.;
  }
  void main(){
    if(abs(face.y)>.8){gl_FragColor=vec4(haze(vec3(.024,.038,.065)),1.);return;}
    bool home=style.r>.5;
    vec3 view=normalize(eye);
    float seed=style.g*167.;
    float floors=max(1.,floor(extent.y/(home?3.12:3.54)+.5));
    float bays=max(1.,floor(extent.x/(home?4.63:3.2)+.5));
    vec2 uv=local*vec2(bays,floors);
    vec2 cell=floor(uv),f=fract(uv);
    float pane=hash(cell+vec2(seed,17.));
    float row=hash(vec2(cell.y,seed));
    float columns=home?4.:6.;
    float column=mod(cell.x+floor(row*columns),columns);
    int level=int(floor(hash(vec2(seed,cell.y+11.))*5.999));
    float s0=sill(level,home),s1=sill(level+1,home);
    vec2 sampleUV=vec2((column+.007+.986*f.x)/columns,mix(s0,s1,f.y));
    vec2 grad=uv/vec2(columns,6.);
    vec3 photo=home?textureGrad(apartments,sampleUV,dFdx(grad),dFdy(grad)).rgb:
                    textureGrad(office,sampleUV,dFdx(grad),dFdy(grad)).rgb;
    float power=smoothstep(.21,.51,pane)*(.62+.72*row);
    vec3 tone=mix(vec3(1.12,.96,.87),vec3(.56,.91,1.48),style.b);
    float farLight=smoothstep(64.,205.,length(eye));
    vec3 c=photo*(.12+.10*farLight+(1.38+.62*farLight)*power)*tone;
    float frame=smoothstep(.01,.045,min(f.x,1.-f.x))*smoothstep(.02,.08,min(f.y,1.-f.y));
    vec3 refl=reflected(view,normalize(face+vec3(.006*(pane-.5),.009*(row-.5),.0)));
    float fres=pow(1.-abs(dot(view,face)),3.);
    c+=frame*refl*(home?.052:.115+.26*fres);
    c+=vec3(.008,.012,.024)*(.61+.39*face.z);
    c*=.61+.39*smoothstep(.0,.11,1.-f.y);
    gl_FragColor=vec4(haze(c),1.);
  }
`
const storefront=`
  void main(){
    int tile=int(style.r+.5);
    vec2 st=local*.986+.007;
    vec2 offset=vec2(float(tile%3),tile<3?1.:0.);
    vec3 c=tile<6?texture2D(stores,(st+offset)/vec2(3.,2.)).rgb:
      texture2D(bars,vec2((st.x+float(tile-6))*.33333,st.y)).rgb;
    vec3 view=normalize(eye);
    float f=pow(1.-abs(dot(view,face)),3.);
    float glass=smoothstep(.035,.09,local.y)*(1.-smoothstep(.68,.8,local.y));
    float grain=texture2D(grit,local*vec2(2.,1.)).g;
    c*=style.g*(.89+.22*grain);
    c+=reflected(view,face)*glass*(.06+.22*f);
    c*=.62+.38*smoothstep(.0,.075,min(local.x,1.-local.x));
    gl_FragColor=vec4(haze(c),1.);
  }
`
const stone=`
  void main(){
    vec2 st=local*extent;
    vec3 scan=texture2D(grit,st*.25).rgb;
    float grain=scan.g;
    vec2 seam=abs(fract(st*vec2(.7,1.2))-.5);
    float joint=1.-smoothstep(.482,.498,max(seam.x,seam.y));
    vec3 n=normalize(face);
    vec3 tangent=normalize(cross(abs(n.y)>.95?vec3(0.,0.,1.):vec3(0.,1.,0.),n));
    n=normalize(n+.23*((scan.r-.5)*tangent+(scan.b-.5)*cross(n,tangent)));
    vec3 view=normalize(eye);
    float f=pow(1.-abs(dot(n,view)),3.);
    vec3 c=style*(.28+.38*grain)*(.84+.16*joint)*(.73+.21*n.y+.11*n.z);
    c+=reflected(view,n)*(.018+.048*f);
    gl_FragColor=vec4(haze(c),1.);
  }
`

export async function architecture(tex){
  const loader=new T.TextureLoader()
  const maps=await Promise.all([tower,homes,retail,shops].map(path=>loader.loadAsync(path)))
  for(const t of maps){t.colorSpace=T.SRGBColorSpace;t.anisotropy=16}
  const uniforms={citySky:fx.citySky,grit:{value:tex.panels}}
  ;['office','apartments','stores','bars'].forEach((name,i)=>uniforms[name]={value:maps[i]})
  const mat=code=>new T.ShaderMaterial({vertexShader,fragmentShader:shared+code,uniforms})
  return {wall:mat(facade),shop:mat(storefront),stone:mat(stone),retailMap:maps[2]}
}
