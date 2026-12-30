// Render the three scalar channels of Astra's Material Maker graph directly.
// The installed MM node shaders are only loaded by this offline tool.
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const directory=process.argv[2]||'tools/.studio/mm/material_maker_1_8_windows/nodes'
const graph=JSON.parse(await readFile('tools/finish.ptex','utf8'))
const size=2**graph.nodes.find(n=>n.type==='material').parameters.size
assert.ok(size>=2048&&size<=4096)
const globals=new Map()
const expressions=Array(3)
for(const edge of graph.connections){
  const node=graph.nodes.find(n=>n.name===edge.from)
  assert.ok(edge.to==='Material'&&edge.from_port===0&&['voronoi','perlin'].includes(node.type))
  const shader=JSON.parse(await readFile(join(directory,node.type+'.mmg'),'utf8')).shader_model
  globals.set(node.type,shader.global.join('\n'))
  const p=node.parameters
  const scale='vec2('+p.scale_x+','+p.scale_y+')'
  expressions[edge.to_port]=node.type==='perlin'?
    'perlin(uv,'+scale+','+p.iterations+','+p.persistence+',.412)':
    'voronoi(uv,'+scale+',vec2('+p.stretch_y+','+p.stretch_x+'),float('+p.intensity+'),float('+p.randomness+'),.757).z'
}
const fs=`#version 300 es
precision highp float;
out vec4 color;
float rand(vec2 v){
  vec3 p=fract(v.xyx*vec3(.1327,.1769,.1193));
  p+=dot(p.yxz,p+31.413);
  return fract(p.z*(p.x+p.y));
}
vec2 rand2(vec2 v){return vec2(rand(v),rand(v.yx+18.721));}
${[...globals.values()].join('\n')}
void main(){
  vec2 uv=gl_FragCoord.xy/float(${size});
  color=vec4(${expressions.join(',')},1.);
}`
const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl','--force-high-performance-gpu']})
try{
  const page=await browser.newPage()
  const png=await page.evaluate(({size,fs})=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=size
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:false})
    const program=gl.createProgram()
    function compile(type,code){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,code)
      gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program,shader)
    }
    compile(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}')
    compile(gl.FRAGMENT_SHADER,fs)
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    gl.drawArrays(gl.TRIANGLES,0,3)
    return canvas.toDataURL().split(',')[1]
  },{size,fs})
  const paint=sharp(Buffer.from(png,'base64'))
  assert.ok((await paint.stats()).channels.slice(0,3).every(c=>c.stdev>9))
  console.log(await paint.webp({quality:92,effort:6,smartSubsample:true}).toFile('assets/finish.webp'))
}finally{await browser.close()}
