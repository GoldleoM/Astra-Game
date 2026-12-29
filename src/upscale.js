import * as T from 'three'

// Five bilinear taps approximate a separable Catmull-Rom reconstruction.
// Avoid bright outlines around signs and thin wires by reducing sharpening
// at high local contrast. The DOM overlay stays at native size.
export function upscaler(renderer,ortho){
  const scene=new T.Scene()
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const size=new T.Vector2(1,1)
  const material=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{frame:{value:target.texture},size:{value:size}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D frame;
      uniform vec2 size;
      vec3 readTap(vec2 p){return texture2D(frame,p/size).rgb;}
      void main(){
        vec2 p=v*size;
        vec2 start=floor(p-.5)+.5;
        vec2 f=p-start;
        vec2 a=-.5*f*(1.-f)*(1.-f);
        vec2 d=-.5*f*f*(1.-f);
        vec2 c=f*(.5+f*(2.-1.5*f));
        vec2 w=1.-a-d;
        vec2 core=start+c/w;
        vec3 center=readTap(core);
        vec3 l=readTap(vec2(start.x-1.,core.y));
        vec3 r=readTap(vec2(start.x+2.,core.y));
        vec3 b=readTap(vec2(core.x,start.y-1.));
        vec3 t=readTap(vec2(core.x,start.y+2.));
        vec3 lo=min(min(l,r),min(b,t)),hi=max(max(l,r),max(b,t));
        float contrast=dot(hi-lo,vec3(.21,.71,.08));
        vec3 recon=center*w.x*w.y+(l*a.x+r*d.x)*w.y+(b*a.y+t*d.y)*w.x;
        recon/=1.-(a.x+d.x)*(a.y+d.y);
        vec3 detail=center-.25*(l+r+b+t);
        float edge=1.-smoothstep(.08,.52,contrast);
        vec3 color=mix(center,recon,.25+.58*edge)+detail*.067*edge;
        gl_FragColor=vec4(clamp(color,max(min(lo,center)-.012,0.),max(hi,center)+.012),1.);
        #include <colorspace_fragment>
      }`
  })
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  let active=false
  return {
    resize(w,h,enabled){
      active=enabled
      size.set(w,h)
      if(active)target.setSize(w,h)
      else target.dispose()
    },
    finish(post){
      renderer.setRenderTarget(active?target:null)
      renderer.render(post,ortho)
      if(active){
        renderer.setRenderTarget(null)
        renderer.render(scene,ortho)
      }
    }
  }
}
