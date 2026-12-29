import * as T from 'three'
import {point,land,route,heading} from './world'

// A 32 m moving patch. Each texel is one grain, holding rise, upward velocity,
// cross-bank displacement and lateral velocity. Stationary patches sleep.
export function banks(scene,renderer){
  const layers=4096,width=512
  const opts={type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false}
  let a=new T.WebGLRenderTarget(width,layers,opts),b=new T.WebGLRenderTarget(width,layers,opts)
  const table=new T.DataTexture(new Float32Array(40*161*4),40,161,T.RGBAFormat,T.FloatType)
  const shared={field:{value:a.texture},base:{value:table},cursor:{value:0},offset:{value:0},stepTime:{value:0},
    res:{value:900},speed:{value:0},rear:{value:new T.Vector4()},front:{value:new T.Vector4()}}
  const model=`
    uniform sampler2D field,base;
    uniform float cursor,offset,stepTime,res,speed;
    uniform vec4 rear,front;
    float hash(vec2 p){
      vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    vec2 road(ivec2 id){
      float side=id.x<256?-1.:1.;
      vec2 p=vec2(id);
      return vec2(side*(4.04+(mod(p.x,256.)+hash(p))*.00625),mod((p.y+hash(p+9.))/128.-cursor+8.,32.)-8.);
    }
  `
  const simulation=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  simulation.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:shared,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:model+`
      float pressure(vec2 ground,vec2 wheel){
        vec2 delta=(ground-wheel)/vec2(.215,.43+stepTime*speed*.5);
        return 1.-smoothstep(.15,1.,length(delta));
      }
      void main(){
        ivec2 id=ivec2(gl_FragCoord.xy);
        vec2 p=road(id);
        if(p.y>5.||p.y< -7.8){gl_FragColor=vec4(0.);return;}
        vec4 v=texelFetch(field,id,0);
        float hit=max(max(pressure(p,front.xy),pressure(p,front.zw)),max(pressure(p,rear.xy),pressure(p,rear.zw)));
        float seed=hash(vec2(id)+71.);
        if(hit>.04&&speed>1.&&v.x<.004&&abs(v.z)<.01){
          float launch=hit*min(1.,speed*.054);
          v.y=launch*(.7+seed*seed*4.8);
          v.w=launch*(hash(vec2(id)+229.)-.41)*7.;
          v.x=.005;
        }
        if(v.x>0.||v.y>0.){
          v.y-=(9.81+v.y*.54)*stepTime;
          v.x+=v.y*stepTime;
          v.z+=v.w*stepTime;
          v.w*=exp(-stepTime*1.6);
          if(v.x<=0.){v.x=0.;v.y=max(0.,-v.y*.13-.13);v.w*=.22;}
        }
        gl_FragColor=v;
      }
    `
  })))
  const geom=new T.BufferGeometry()
  geom.boundingSphere=new T.Sphere(new T.Vector3(),100)
  geom.setAttribute('position',new T.BufferAttribute(new Uint8Array(width*layers),1))
  const grains=new T.Points(geom,new T.ShaderMaterial({
    uniforms:shared,transparent:true,depthWrite:false,
    vertexShader:model+`
      varying vec4 tint;
      void main(){
        ivec2 id=ivec2((gl_VertexID/4096*137)%512,gl_VertexID%4096);
        vec2 p=road(id);
        vec4 v=texelFetch(field,id,0);
        float seed=hash(vec2(id)+34.);
        float pop=smoothstep(.004,.18,v.x);
        float u=(abs(p.x)-4.04)*11.25+(p.x>0.?20.:0.);
        float y=(p.y+offset+8.)*4.;
        ivec2 k=ivec2(u,y);
        vec3 b=mix(mix(texelFetch(base,k,0).xyz,texelFetch(base,k+ivec2(1,0),0).xyz,fract(u)),
                   mix(texelFetch(base,k+ivec2(0,1),0).xyz,texelFetch(base,k+ivec2(1,1),0).xyz,fract(u)),fract(y));
        b.z+=offset;
        b.x+=v.z;
        b.y+=v.x+.004+seed*.021;
        vec4 view=modelViewMatrix*vec4(b,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((.0026+.0035*seed+pop*.0045)*res/max(1.,-view.z),.8,6.);
        float fade=(1.-smoothstep(9.,22.,-view.z))*smoothstep(.4,1.7,-view.z);
        vec3 c=mix(vec3(.29,.39,.55),vec3(1.09,1.12,1.2),seed);
        tint=vec4(c+pop*.22,fade*(.144+pop*.46)*smoothstep(4.04,4.39,abs(p.x))*(1.-smoothstep(5.23,5.62,abs(p.x))));
      }`,
    fragmentShader:`varying vec4 tint;
      void main(){float q=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.3,1.,q)));}`
  }))
  grains.frustumCulled=false;grains.layers.set(2);grains.renderOrder=1
  scene.add(grains)
  let anchor=-200,oldRoute=-1,awake=0
  function clear(){
    renderer.setRenderTarget(a);renderer.clear()
    renderer.setRenderTarget(b);renderer.clear()
    renderer.setRenderTarget(null)
  }
  return (s,dt,h,quality)=>{
    const d=s.d
    if(d<anchor||oldRoute!==route||d-anchor>40){clear();anchor=-200;oldRoute=route}
    if(d-anchor>=6){
      anchor=Math.floor(d/6)*6
      for(let i=0;i<=160;i++)for(let j=0;j<40;j++){
        const lon=anchor+i*.25-8,x=(j<20?-1:1)*(4.04+j%20/11.25)
        const v=point(lon,x,land(lon,x));v.z+=anchor
        v.toArray(table.image.data,(i*40+j)*4)
      }
      table.needsUpdate=true
    }
    shared.cursor.value=d%32;shared.offset.value=d-anchor;shared.res.value=h
    const dir=s.yaw-heading(d)
    function axle(z,out){
      const x=s.x-z*Math.sin(dir),y=-z*Math.cos(dir)
      out.value.set(x-.84*Math.cos(dir),y+.84*Math.sin(dir),x+.84*Math.cos(dir),y-.84*Math.sin(dir))
    }
    axle(-1.221,shared.front);axle(1.45,shared.rear)
    shared.speed.value=s.alt<.08?s.speed:0
    const hit=Math.abs(s.x)>2.5&&shared.speed.value>1
    if(hit)awake=1.45
    if(awake>0&&s.granular){
      awake-=dt
      shared.stepTime.value=Math.min(dt,.048)
      renderer.setRenderTarget(b);renderer.render(simulation,ortho);renderer.setRenderTarget(null)
      ;[a,b]=[b,a]
      shared.field.value=a.texture
      if(awake<=0)clear()
    }
    // Interleave IDs in lower presets so both sides retain coverage.
    grains.visible=s.granular
    geom.setDrawRange(0,width*layers/(1<<(quality===3?0:quality)))
  }
}
