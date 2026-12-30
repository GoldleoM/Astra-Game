// Rebuild source cache for the offline material and light bakes.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const dir='tools/.studio/'
await mkdir(dir,{recursive:true})
async function get(url){
  const response=await fetch(url,{headers:{'User-Agent':'Astra-Game/1.0 (github.com/GoldleoM/Astra-Game)'}})
  if(!response.ok)throw Error(response.status+' '+url)
  return response
}
const hash=data=>createHash('md5').update(data).digest('hex')
async function cache({url,md5},name){
  const path=dir+name
  if(await readFile(path).then(b=>hash(b)===md5,()=>false))return
  const data=Buffer.from(await (await get(url)).arrayBuffer())
  if(hash(data)!==md5)throw Error('Corrupt download '+url)
  await writeFile(path,data)
  console.log(name,data.length)
}
for(const id of ['asphalt_02','concrete_pavement_03','concrete','shanghai_bund']){
  const files=await (await get('https://api.polyhaven.com/files/'+id)).json()
  if(files.hdri)await cache(files.hdri['4k'].hdr,id+'.hdr')
  else for(const k of ['Diffuse','nor_gl','Rough'])await cache(files[k]['4k'].jpg,id+'-'+k+'.jpg')
}
