import * as T from 'three'
import data from '../assets/quay.bin'
import {fx} from './graphics'

// Blender coordinates were converted to Y-up when baked. One draw per module.
export function harbor(shops){
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
  let offset=0
  function read(){
    const vertices=view.getUint32(offset,true),indices=view.getUint32(offset+4,true)
    offset+=8
    const pos=new Float32Array(vertices*3),rgb=new Uint8Array(vertices*3)
    for(let i=0;i<vertices;i++,offset+=10){
      for(let j=0;j<3;j++){
        pos[3*i+j]=view.getInt16(offset+j*2,true)/512
        rgb[3*i+j]=view.getUint8(offset+6+j)
      }
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(pos,3))
    geometry.setAttribute('color',new T.BufferAttribute(rgb,3,true))
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(data.buffer,data.byteOffset+offset,indices),1))
    offset+=indices*2
    const material=new T.ShaderMaterial({
      vertexColors:true,side:T.DoubleSide,uniforms:{storm:fx.storm,shops:{value:shops},sky:fx.citySky},
      vertexShader:`
        uniform vec3 storm;
        varying vec3 radiance;
        varying vec3 local,eye;
        varying float glazing;
        void main(){
          vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
          local=position;
          eye=cameraPosition-(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
          glazing=abs(position.z-.165)<.002&&position.y<9.4?1.:0.;
          vec3 c=4.*color*color;
          float level=smoothstep(.05,1.6,position.y);
          c*=mix(.46,1.,level)*vec3(.79,.89,1.21);
          c+=storm.y*(c*.32+.04);
          radiance=mix(c,vec3(.026,.04,.086),smoothstep(40.,339.,length(p.xyz))*.86);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        uniform sampler2D shops,sky;
        varying vec3 radiance,local,eye;
        varying float glazing;
        void main(){
          vec3 c=radiance;
          if(glazing>.98){
            vec3 v=normalize(eye);
            vec2 uv=vec2(local.x*.046+.5,local.y*.094);
            vec2 windowUV=uv+vec2(v.z,v.y)*.07;
            vec3 interior=texture2D(shops,windowUV).rgb;
            vec3 r=reflect(-v,normalize(cross(dFdx(eye),dFdy(eye))));
            vec3 environment=texture2D(sky,vec2(.5+.15*atan(r.x,-r.z),.14+.48*max(0.,r.y))).rgb;
            c*=.09+1.66*interior;
            c+=environment*.14;
          }
          gl_FragColor=vec4(c,1.);
        }`
    })
    return {geometry,material}
  }
  return [read(),read()]
}
