import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import model from '../assets/svj.glb'
import occlusion from '../assets/svj-occlusion.bin'
import carbon from '../assets/svj-weave.jpeg'
import {hardware} from './trim'
import {afterburner} from './boost'
import {radial,PI,clamp} from './world'
import {enabled} from './graphics'
import {underlights} from './underlights'

// Average normals only across shallow splits in the paint. Keep the actual
// panel gaps, sharp shut lines, glass and lamp geometry intact.
function softenPaint(geometry){
  const {position,normal}=geometry.attributes
  const shared=new Map(),key=new T.Vector3(),n=new T.Vector3(),sum=new T.Vector3()
  const original=normal.clone()
  for(let i=0;i<position.count;i++){
    key.fromBufferAttribute(position,i).multiplyScalar(5000).round()
    const id=(key.x*32768+key.y)*32768+key.z
    const list=shared.get(id)
    if(list)list.push(i)
    else shared.set(id,[i])
  }
  for(const list of shared.values())if(list.length>1){
    for(const i of list){
      n.fromBufferAttribute(original,i)
      sum.copy(n)
      for(const j of list)if(j!==i){
        key.fromBufferAttribute(original,j)
        if(n.dot(key)>.63)sum.addScaledVector(key,.73)
      }
      sum.normalize()
      normal.setXYZ(i,sum.x,sum.y,sum.z)
    }
  }
}

// SDC PERFORMANCE, CC BY 4.0. See the in-game credits and tools/prepare_car.py.
export async function car(scene,textures){
  const root=new T.Group(),body=new T.Group()
  root.add(body);scene.add(root)
  const neon=underlights(root,body,textures)
  const paint=(color,metalness=.28,roughness=.39)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const weave=await new T.TextureLoader().loadAsync(carbon)
  weave.flipY=false;weave.anisotropy=16;weave.colorSpace=T.SRGBColorSpace
  weave.wrapS=weave.wrapT=T.RepeatWrapping
  const orange=new T.MeshPhysicalMaterial({color:0xfa4905,metalness:.48,roughness:.32,clearcoat:.91,clearcoatRoughness:.225,side:T.DoubleSide})
  const glass=paint(0x0b1120,.65,.233)
  const plastic=new T.MeshPhysicalMaterial({map:weave,color:0xbac9df,metalness:.38,roughness:.375,clearcoat:.47,clearcoatRoughness:.235,side:T.DoubleSide})
  const chrome=paint(0xe2dfda,.94,.16),metal=paint(0x33363c,.73,.31),steel=paint(0xbabdc3,.82,.23)
  const rubber=paint(0x15171b,.02,.79)
  const led=paint(0x8c0310,.22,.148)
  led.emissive.setRGB(1,.008,.002)
  const wire=paint(0x8f140b)
  const black=paint(0x040406,0,.63)
  const lens=new T.MeshPhysicalMaterial({color:0xbad0df,transparent:true,transmission:0,opacity:.16,depthWrite:false,metalness:.28,roughness:.21,clearcoat:.65,clearcoatRoughness:.22})
  const materials={CARROSSERIE:orange,CARBONE:plastic,MetalDark:metal,GlassLights:lens,Chrome:chrome,GlassRedLights:led,
    GLASS:glass,Aluminum:steel,MetalExhaustTextured:paint(0x6e665b,.86,.38),GlassOrangeLights:wire,GLS_MR:wire,
    HdLightsLens:lens,intAlcantara:rubber,intTexButtonsGlossy:plastic,intPlasticDkPlain:black,
    'Material001':paint(0x009641),'Material002':paint(0xf4f5f1),'Material003':paint(0xd22315),
    'Material005':paint(0x7c838c,.72,.29),'Material006':black,
    GlassWhite:paint(0x616971),WheelTireBump:rubber,WheelMetalBlack:paint(0x525761,.89,.204),
    MetalGoldenLogo:paint(0xe9b25d,.69,.195),LightEmissiveWhite:new T.MeshBasicMaterial({color:0xffffff}),
    MetalRedEngine:wire,material_0:steel,Undercarriage:black,ExteriorDetailTex:metal}
  // Compress specular peaks before the scene bloom pass. Preserve RGB ratios.
  for(const mat of new Set(Object.values(materials))){
    if(mat===led||mat.isMeshBasicMaterial||mat===lens)continue
    mat.vertexColors=true
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight*=.43+.57*vColor.r;
        float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        float excess=max(0.,peak-.52);
        outgoingLight*=1.-excess*excess/((.68+excess)*max(peak,.001));
        #include <opaque_fragment>
      `)
    }
  }
  const wheels=['FL','FR','RL','RR'].map((id,i)=>{
    const hub=new T.Group(),spin=new T.Group()
    root.add(hub);hub.add(spin)
    const origin=new T.Vector3(i<2?(i? .8358:-.8277):i===2?-.8364:.8364,i<2?.3226:.3557,i<2?-1.2208:1.4504)
    hub.position.copy(origin)
    return {id,hub,spin,origin}
  })
  const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(model.buffer,'')
  gltf.scene.updateMatrixWorld(true)
  const parts=[],replayParts=[]
  gltf.scene.traverse(m=>{if(m.isMesh)parts.push(m)})
  let start=0
  for(const m of parts){
    const name=m.name,raw=name.slice(name.indexOf('_')+1)
    const mat=materials[raw]?raw:raw.replace(/\.?\d{3}$/,'')
    const wheel=wheels.find(w=>name.startsWith('spin'+w.id)||name.startsWith('brake'+w.id))
    const geometry=m.geometry.applyMatrix4(m.matrixWorld)
    if(mat==='CARROSSERIE')softenPaint(geometry)
    const n=geometry.attributes.position.count,shade=new Uint8Array(n*3)
    for(let i=0;i<n;i++){
      const ao=occlusion[start+i]/255
      const light=mat==='GlassWhite'||mat==='Chrome'?.6+.4*ao:.23+.77*ao
      shade.fill(Math.round(255*light),i*3,i*3+3)
    }
    start+=n
    geometry.setAttribute('color',new T.BufferAttribute(shade,3,true))
    const caliper=name.startsWith('brake')
    const finish=caliper?paint(0xff6409,.32,.29):materials[mat]??(wheel?steel:black)
    const obj=new T.Mesh(geometry,finish)
    replayParts.push({geometry,mat,hub:wheels.indexOf(wheel),caliper,finish})
    obj.name=name
    // The key light sees the silhouette. Internal brake and lamp geometry
    // sits behind these panels and only adds depth-pass overdraw.
    obj.castShadow=/CARROSSERIE|CARBONE|GLASS|WheelTire|Undercarriage/.test(mat)
    obj.receiveShadow=true
    if(wheel){
      geometry.translate(-wheel.origin.x,-wheel.origin.y,-wheel.origin.z)
      ;(caliper?wheel.hub:wheel.spin).add(obj)
    }else body.add(obj)
  }
  if(start!==occlusion.length)throw Error('Vehicle shadow data does not match the mesh')
  hardware(body,wheels)
  const jet=afterburner(body)
  const patchMat=new T.MeshBasicMaterial({map:radial(.58),transparent:true,depthWrite:false,color:0x010103,opacity:.98})
  for(const {origin} of wheels){
    const patch=new T.Mesh(new T.PlaneGeometry(.76,1.33),patchMat)
    patch.rotation.x=-PI/2;patch.position.set(origin.x,.016,origin.z);root.add(patch)
  }
  const glow=radial(2),halos=[]
  const beamMaterial=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.BackSide,
    vertexShader:`varying vec3 eye,boundary;
      void main(){
        boundary=position;
        eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 eye,boundary;
      void main(){
        vec3 ray=boundary-eye;
        float density=0.;
        for(int i=0;i<18;i++){
          vec3 p=eye+ray*((float(i)+.5)/18.);
          float depth=7.5-p.y;
          if(depth<0.||depth>15.||p.z<-.58)continue;
          float r=.088+depth*.174;
          density+=(1.-smoothstep(.06,1.,length(p.xz)/r))*exp(-depth*.16);
        }
        gl_FragColor=vec4(.66,.81,1.,min(.39,density*length(ray)*.0033));
      }`
  })
  for(const side of [-1,1]){
    const halo=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff1e09,blending:T.AdditiveBlending,depthWrite:false,transparent:true}))
    halo.position.set(side*.646,.786,2.274);body.add(halo);halos.push(halo)
    const beam=new T.Mesh(new T.CylinderGeometry(.088,2.7,15,36,1,true),beamMaterial)
    beam.position.set(.68*side,.55,-9.66);beam.rotation.x=PI/2;body.add(beam)
  }
  const shadow=new T.Mesh(new T.PlaneGeometry(3.65,7.52),new T.MeshBasicMaterial({transparent:true,map:radial(.36),color:0x010313,depthWrite:false}))
  shadow.rotation.x=-PI/2;root.add(shadow)
  return {root,body,orange,plastic,glass,replayParts,wheels,update(s,dt){
    neon(s,dt)
    jet(s,dt)
    for(let i=0;i<4;i++){
      const {hub,spin,origin}=wheels[i]
      const w=s.wheels[i]
      hub.position.y=origin.y+w.compression+s.heave+origin.x*s.roll-origin.z*s.bodyPitch
      hub.rotation.set(0,-w.steer,-Math.sign(origin.x)*w.compression*.32,'YXZ')
      spin.rotation.x=w.angle
    }
    led.emissiveIntensity=s.brake?3.85:.66
    for(const f of halos){
      f.scale.set(s.brake?.95:.56,s.brake?.34:.17,1)
      f.material.opacity=s.brake?.73:.21
    }
    shadow.visible=enabled(3)
    patchMat.visible=shadow.visible
    shadow.position.y=.033-s.alt
    shadow.material.opacity=.94/(1+s.alt)
    beamMaterial.visible=enabled(9)
    body.position.y=clamp(s.heave,-.068,.081)+.006
    body.rotation.x=s.bodyPitch
    body.rotation.z=s.roll
  }}
}
