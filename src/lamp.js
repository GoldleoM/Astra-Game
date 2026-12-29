import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A tapered galvanized steel shaft, cast pedestal and cantilevered LED luminaire.
// Bake dimensions into the vertices so the weathering stays in metre units.
export function lampStandard(){
  const parts=[]
  function add(shape,x,y,z,color,emission=0){
    const geo=shape.index?shape.toNonIndexed():shape
    geo.deleteAttribute('uv')
    geo.translate(x,y,z)
    const n=geo.attributes.position.count,tint=new T.Color(color)
    const colors=new Float32Array(n*3)
    for(let i=0;i<n;i++)tint.toArray(colors,3*i)
    geo.setAttribute('color',new T.BufferAttribute(colors,3))
    geo.setAttribute('lit',new T.BufferAttribute(new Float32Array(n).fill(emission),1))
    parts.push(geo)
  }
  const steel=0x8693a2,dark=0x38444d,aluminum=0xacb6b9
  const pipe=(top,bottom,h,y,color,n=24)=>add(new T.CylinderGeometry(top,bottom,h,n),0,y,0,color)
  const box=(w,h,d,x,y,z,color,lit)=>add(new T.BoxGeometry(w,h,d),x,y,z,color,lit)
  pipe(.068,.146,8.6,4.34,steel)
  pipe(.265,.29,.12,.06,dark)
  pipe(.204,.232,.16,.19,steel)
  pipe(.156,.206,.93,.72,dark)
  pipe(.137,.183,.096,1.214,aluminum)
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3
    add(new T.CylinderGeometry(.027,.027,.047,6),.249*Math.cos(a),.142,.249*Math.sin(a),aluminum)
  }
  box(.042,.56,.18,-.186,.68,0,steel)
  box(.045,.48,.139,-.19,.68,0,dark)
  for(const y of [.48,.88])box(.026,.022,.022,-.214,y,0,aluminum)
  for(const y of [1.54,1.74]){
    const r=.153-.009*y
    pipe(r,r,.096,y,0xffba47)
    pipe(r+.002,r+.002,.018,y+.05,dark)
  }
  for(const y of [2.55,5.8,8.23,8.52]){
    const r=.17-.0091*y
    pipe(r,r,.085,y,dark)
  }
  const boom=new T.CatmullRomCurve3([new T.Vector3(0,8.56,0),new T.Vector3(-.13,9.02,0),
    new T.Vector3(-.57,9.43,0),new T.Vector3(-1.64,9.83,0),new T.Vector3(-2.93,9.97,0)])
  add(new T.TubeGeometry(boom,24,.066,12,false),0,0,0,steel)
  const brace=new T.LineCurve3(new T.Vector3(0,8.23,0),new T.Vector3(-1.66,9.81,0))
  add(new T.TubeGeometry(brace,1,.03,8,false),0,0,0,dark)
  box(1.37,.139,.45,-3.46,9.96,0,dark)
  box(1.29,.069,.412,-3.46,10.039,0,steel)
  for(let i=0;i<10;i++)box(.028,.046,.341,-3.64+i*.069,10.095,0,aluminum)
  box(1.21,.036,.39,-3.48,9.876,0,aluminum)
  box(1.12,.036,.325,-3.5,9.852,0,0xffecc9,1.48)
  for(let i=0;i<8;i++)for(const z of [-.077,.077])
    box(.102,.022,.105,-3.975+i*.136,9.825,z,0xfff5e5,6)
  const geometry=mergeGeometries(parts)
  const material=new T.ShaderMaterial({
    vertexColors:true,
    vertexShader:`
      attribute float lit;
      varying float light;
      varying vec3 base,n,p,eye;
      void main(){
        mat4 m=modelMatrix*instanceMatrix;
        vec4 world=m*vec4(position,1.);
        n=mat3(m)*normal;
        base=color;
        light=lit;
        p=position;
        eye=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying float light;
      varying vec3 base,n,p,eye;
      float noise(vec3 q){
        vec3 v=fract(floor(q)*vec3(.123,.164,.137));
        v+=dot(v,v.zxy+27.7);
        return fract((v.x+v.y)*v.z);
      }
      void main(){
        vec3 N=normalize(n);
        vec3 R=reflect(-normalize(eye),N);
        float rough=mix(.5,.62*noise(p*51.)+.38*noise(p*169.),1.-smoothstep(4.,24.,length(eye)));
        float brushed=.83+.26*rough+.036*sin(p.y*127.)*(1.-smoothstep(2.,9.,length(eye)));
        vec3 c=base*(.23+.26*max(0.,N.y)+.12*N.z)*brushed;
        c+=mix(vec3(.006,.063,.17),vec3(.165,.012,.064),smoothstep(-.44,.44,R.x))*pow(abs(R.z),5.);
        c+=vec3(.25,.3,.35)*pow(abs(R.x),30.)*(.7+rough);
        c*=.47+.53*smoothstep(.01,.69,p.y);
        c+=base*light;
        gl_FragColor=vec4(mix(c,vec3(.026,.049,.108),smoothstep(40.,292.,length(eye))),1.);
      }`
  })
  return {material,geometry}
}
