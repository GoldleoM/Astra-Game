import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
const opts={bundle:true,minify:true,write:false,loader:{'.bin':'binary','.jpeg':'dataurl','.mp3':'binary','.wav':'binary','.hdr':'binary','.jpg':'dataurl','.glb':'binary','.webp':'dataurl','.png':'dataurl','.woff2':'dataurl'},legalComments:'inline'}
const bundle=async path=>(await build({...opts,entryPoints:[path]})).outputFiles[0].text
const html=readFileSync('src/page.html','utf8')
const js=await bundle('src/main.js'),css=await bundle('src/style.css')
const notices=['three','@fontsource/barlow','@fontsource/barlow-condensed'].map(name=>readFileSync('node_modules/'+name+'/LICENSE','utf8')).join('\n\n')
writeFileSync('index.html',html.replace('/*STYLE*/',()=>css).replace('/*SCRIPT*/',()=>js.replaceAll('</script','<\\/script'))+'\n<!--\n'+notices+'\n'+readFileSync('node_modules/meshoptimizer/LICENSE.md','utf8')+'\n-->')

