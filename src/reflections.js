import * as T from 'three'
import {fx} from './graphics'
import {neonTint,neonColor} from './underlights'

// Capture a consistent landscape at one instant on all six faces.
export function reflections(renderer,scene,player,tex){
  const makeTarget=()=>new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  let target=makeTarget(),capture=makeTarget(),face=0
  const visible={value:target.texture}
  const probe=new T.CubeCamera(.12,67,target)
  probe.layers.set(1)
  probe.coordinateSystem=renderer.coordinateSystem
  probe.updateCoordinateSystem()
  let frame=0
  for(const mat of [player.glass,player.orange,player.plastic]){
    const isGlass=mat===player.glass
    const compress=mat.onBeforeCompile
    mat.customProgramCacheKey=()=>isGlass?'tint':mat===player.orange?'paint':'carbon'
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{neonColor,probe:visible,flakes:{value:tex.aggregate},nightMode:fx.dark,underglow:fx.f0})
      shader.vertexShader='varying vec3 local;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n local=position;')
      shader.fragmentShader=neonTint+'uniform float nightMode,underglow; uniform samplerCube probe; uniform sampler2D flakes; varying vec3 local;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          vec3 V=normalize(vViewPosition);
          vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
          vec2 uvDust=vec2(local.x+.47*local.z,local.y+.35*local.z);
          float lod=${isGlass?'1.95':mat===player.orange?'2.45':'2.92'}+log2(float(textureSize(probe,0).x)/256.);
          vec3 surroundings=textureLod(probe,R,lod).rgb;
          surroundings/=1.+.47*max(surroundings.r,max(surroundings.g,surroundings.b));
          float grain=texture2D(flakes,uvDust*1.08).r;
          float patchy=texture2D(flakes,uvDust*.233).r;
          float angle=pow(1.-abs(dot(V,normal)),3.);
          float lower=1.-smoothstep(.08,.68,local.y);
          float snow=smoothstep(.58,.82,patchy*.45+grain*.69+.17*lower);
          float speck=smoothstep(.45,.93,grain);
          float ice=snow*(.15+.68*lower)+speck*.147*lower;
          ${mat===player.orange?'outgoingLight*=vec3(1.88,1.51,1.14)*(.97+grain*.085);':''}
          outgoingLight+=surroundings*(${isGlass?'.24':mat===player.orange?'.099':'.056'}+angle*.43);
          outgoingLight=mix(outgoingLight,vec3(.57,.67,.78),ice*(1.-nightMode));
          outgoingLight+=neonTint(local.z)*underglow*.18*(1.-smoothstep(.075,.33,local.y));
          #include <opaque_fragment>
        `)
      compress(shader)
    }
  }
  let lastNight=-1
  const update=(moving,quality)=>{
    const size=[256,192,128,512][quality]
    const refresh=target.width!==size||lastNight!==fx.dark.value
    lastNight=fx.dark.value
    if(refresh){face=0;target.setSize(size,size);capture.setSize(size,size)}
    if(frame&&!moving&&!face&&!refresh)return
    if(!face){probe.position.copy(player.root.position);probe.position.y+=1.25}
    probe.updateMatrixWorld()
    const auto=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    // Publish a complete mip chain, never a partly updated cube. Spreading
    // the captures over several frames avoids six extra scene draws at once.
    const end=Math.min(6,face+(refresh?6:[2,2,1,3][quality]))
    for(;face<end;face++){
      capture.texture.generateMipmaps=face===5
      renderer.setRenderTarget(capture,face)
      renderer.render(scene,probe.children[face])
    }
    if(face===6){
      ;[target,capture]=[capture,target]
      visible.value=target.texture
      face=0
    }
    frame++
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate=auto
  }
  update.visible=visible
  return update
}
