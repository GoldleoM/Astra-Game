import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {basename,join} from 'node:path'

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
  b.onLoad({filter:/\.(bin|glb|hdr|wav|mp3)$/},a=>{
    const i=names.push(emit(basename(a.path),readFileSync(a.path)))-1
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
let n=0
const astraFiles=await Promise.all(assets.map(async url=>{
  const response=await fetch(url)
  if(!response.ok)throw new Error('Asset failed to load '+url)
  const data=new Uint8Array(await response.arrayBuffer())
  label.textContent=++n===assets.length?'Preparing Neon Harbor…':'Loading vehicle and sounds '+Math.floor(n/assets.length*100)+'%'
  return data
})).catch(err=>{label.textContent='Download interrupted. Refresh to retry.';throw err});
`
writeFileSync(dir+'/game.js',bootstrap+readFileSync(dir+'/game.js','utf8'))
const notices=['three','@fontsource/barlow','@fontsource/barlow-condensed'].map(name=>readFileSync('node_modules/'+name+'/LICENSE','utf8')).join('\n\n')
writeFileSync(dir+'/licenses.txt',readFileSync('CREDITS.md','utf8')+'\n'+notices+'\n'+readFileSync('node_modules/meshoptimizer/LICENSE.md','utf8'))
const html=readFileSync('src/page.html','utf8')
  .replace('<style>/*STYLE*/</style>','<link rel="icon" href="data:,"><link rel="stylesheet" href="/style.css">')
  .replace('<script>/*SCRIPT*/</script>','<script type="module" src="/game.js"></script>')
writeFileSync(dir+'/index.html',html)

