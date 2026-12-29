import * as T from 'three'

// Back-project the depth at each pixel into the other render. Compensate
// for the floating origin and give the moving vehicle its own rigid transform.
export function interpolator(renderer,ortho){
  const stage=new T.Scene()
  const middle=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const u={phase:{value:.5}}
  for(const name of ['before','after','d0','d1','from0','from1','car0','car1','rig0','rig1'])u[name]={value:null}
  const mat=new T.ShaderMaterial({
    uniforms:u,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D before,after,d0,d1;
      uniform float phase;
      uniform mat4 from0,from1,car0,car1,rig0,rig1;
      vec2 motion(vec2 p,float z,mat4 reproj,mat4 localRig,mat4 vehicle){
        vec4 ndc=vec4(2.*vec3(p,z)-1.,1.);
        vec4 h=localRig*ndc;
        vec3 q=h.xyz/max(.00001,h.w);
        bool car=abs(q.x)<1.155&&abs(q.z)<2.49&&q.y>.025&&q.y<1.2;
        vec4 dest=car?vehicle*ndc:reproj*ndc;
        return clamp(.5+.5*dest.xy/max(dest.w,.001)-p,vec2(-.16),vec2(.16));
      }
      void main(){
        vec2 p=v,q=v;
        for(int i=0;i<2;i++){
          p=v-phase*motion(p,texture2D(d0,p).x,from0,rig0,car0);
          q=v-(1.-phase)*motion(q,texture2D(d1,q).x,from1,rig1,car1);
        }
        vec2 residual=abs(mix(p,q,phase)-v)*2.;
        float mismatch=smoothstep(.001,.012,max(residual.x,residual.y));
        vec3 a=texture2D(before,p).rgb,b=texture2D(after,q).rgb;
        float off0=step(.5,max(abs(p.x-.5),abs(p.y-.5)));
        float off1=step(.5,max(abs(q.x-.5),abs(q.y-.5)));
        float weight=mix(phase,smoothstep(.26,.74,phase),mismatch);
        gl_FragColor=vec4(mix(a,b,clamp(weight+off0-off1,0.,1.)),1.);
      }`
  })
  stage.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
  let previous=null
  return {
    reset(){previous=null},
    release(){previous=null;middle.dispose()},
    sample(phase){
      u.phase.value=phase
      renderer.setRenderTarget(middle)
      renderer.render(stage,ortho)
      return middle.texture
    },
    blend(buffer,camera,root,d,phase){
      const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const rig=root.matrixWorld.clone()
      const prev=previous
      previous={vp,rig,d,buffer}
      if(!prev||Math.abs(d-prev.d)>9)return null
      middle.setSize(buffer.width,buffer.height)
      u.before.value=prev.buffer.texture;u.after.value=buffer.texture
      u.d0.value=prev.buffer.depthTexture;u.d1.value=buffer.depthTexture
      u.rig0.value=prev.vp.clone().multiply(prev.rig).invert()
      u.rig1.value=vp.clone().multiply(rig).invert()
      u.car0.value=vp.clone().multiply(rig).multiply(u.rig0.value)
      u.car1.value=prev.vp.clone().multiply(prev.rig).multiply(u.rig1.value)
      u.from0.value=vp.clone().multiply(new T.Matrix4().makeTranslation(0,0,d-prev.d)).multiply(prev.vp.clone().invert())
      u.from1.value=u.from0.value.clone().invert()
      return this.sample(phase)
    }
  }
}
