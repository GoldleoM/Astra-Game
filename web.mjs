import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {basename,join} from 'node:path'
import {gzipSync} from 'node:zlib'
import sharp from 'sharp'

// Keep hosted assets separate from source files and the offline bundle.
const dir='dist'
mkdirSync(dir+'/assets',{recursive:true})
const emit=(name,data)=>{
  const key=createHash('sha256').update(data).digest('hex').slice(0,16)
  const url='assets/'+key+'-'+name
  writeFileSync(join(dir,url),data)
  return url
}
const names=[]
const binaries={name:'binary-assets',setup(b){
  b.onLoad({filter:/\.(bin|glb|wav|mp3|png|webp|jpeg|jpg)$/},async a=>{
    const image=/\.(png|webp|jpeg|jpg)$/.test(a.path)
    const packed=a.path.endsWith('.glb')
    const raw=readFileSync(a.path)
    const data=packed?gzipSync(raw):a.path.endsWith('.png')?await sharp(raw).webp({quality:92,effort:5}).toBuffer():raw
    const name=basename(a.path).replace(/\.png$/,'.webp')+(packed?'.pack':'')
    const i=names.push({url:emit(name,data),size:data.length,image,packed})-1
    return {contents:'export default astraFiles['+i+']',loader:'js'}
  })
}}
const options={bundle:true,minify:true,assetNames:'assets/[hash]-[name]',publicPath:'/',legalComments:'inline',
  loader:{'.jpeg':'file','.jpg':'file','.png':'file','.webp':'file','.woff2':'file'}}
await build({...options,entryPoints:['src/style.css'],outfile:dir+'/style.css'})
await build({...options,entryPoints:['src/main.js'],outfile:dir+'/game.js',plugins:[binaries]})
const bootstrap=`
const assets=${JSON.stringify(names)}
const label=document.querySelector('#loading small')
const total=assets.reduce((sum,a)=>sum+a.size,0)
let received=0
const astraFiles=await Promise.all(assets.map(async ({url,packed,image})=>{
  const response=await fetch(url)
  if(!response.ok)throw new Error('Asset failed to load '+url)
  const progress=new TransformStream({transform(chunk,controller){
    received+=chunk.byteLength
    label.textContent=received>=total?'Preparing Neon Harbor…':'Loading '+(received/1048576).toFixed(1)+' / '+(total/1048576).toFixed(1)+' MB'
    controller.enqueue(chunk)
  }})
  const stream=response.body.pipeThrough(progress)
  const data=new Response(packed?stream.pipeThrough(new DecompressionStream('gzip')):stream)
  if(image)return URL.createObjectURL(new Blob([await data.arrayBuffer()],{type:response.headers.get('content-type')}))
  return new Uint8Array(await data.arrayBuffer())
})).catch(err=>{label.textContent='Download interrupted. Refresh to retry.';throw err});
`
writeFileSync(dir+'/game.js',bootstrap+readFileSync(dir+'/game.js','utf8'))
const notices=['three','@fontsource/barlow','@fontsource/barlow-condensed'].map(name=>readFileSync('node_modules/'+name+'/LICENSE','utf8')).join('\n\n')
writeFileSync(dir+'/licenses.txt',readFileSync('CREDITS.md','utf8')+'\n'+notices+'\n'+readFileSync('node_modules/meshoptimizer/LICENSE.md','utf8'))
const html=readFileSync('src/page.html','utf8')
  .replace('<style>/*STYLE*/</style>','<link rel="icon" href="data:,"><link rel="stylesheet" href="/style.css">')
  .replace('<script>/*SCRIPT*/</script>','<script type="module" src="/game.js?v='+createHash('sha256').update(readFileSync(dir+'/game.js')).digest('hex').slice(0,12)+'"></script>')
writeFileSync(dir+'/index.html',html)

