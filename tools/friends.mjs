// Run with the Auth and Realtime Database emulators for demo-astra.
import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import {extname} from 'node:path'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
const server=createServer((req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname
  const file=name==='/'?'/index.html':name
  const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'}
  try{
    const data=readFileSync('dist'+file)
    res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream')
    res.end(data)
  }catch{res.writeHead(404);res.end()}
})
await new Promise(r=>server.listen(4173,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--force-high-performance-gpu','--use-angle=d3d11','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
const id=Date.now()
const errors=[]
const clients=[]
async function client(name){
  const page=await browser.newPage({viewport:{width:950,height:620}})
  clients.push(page)
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('FIREBASE WARNING'))console.log(m.text().slice(0,180))})
  await page.addInitScript(()=>{
    localStorage.setItem('astra.grid.harbor.4000.v2',JSON.stringify([[[0,0,-14000,0,0,0,0,0,0],[83000,4000000,-14000,0,0,0,0,0,0]]]))
  })
  await page.goto('http://127.0.0.1:4173/?test&emulators',{timeout:90000})
  await page.waitForFunction(()=>window.testDrive,null,{timeout:90000})
  await page.click('#startRace');await page.click('#friendButton')
  await page.fill('#email',name+id+'@example.test')
  await page.fill('#password','emulator-'+id)
  await page.click('#register')
  await page.waitForFunction(()=>document.querySelector('#onlineStatus').textContent.includes('local best'),null,{timeout:15000})
  await page.fill('#driverName',name)
  return page
}
async function code(page,button){
  await page.click(button)
  await page.waitForSelector('#myInvite',{timeout:8000})
  return page.inputValue('#myInvite')
}
async function join(page,invite){
  await page.fill('#invite',invite);await page.click('#join')
  await page.waitForFunction(()=>testDrive.race.active,null,{timeout:12000})
}
try{
  const a=await client('Axel'),b=await client('Rei')
  console.log('Signed in two drivers.')
  const ghost=await code(a,'#shareGhost')
  await join(b,ghost)
  assert.deepEqual(await b.evaluate(()=>[testDrive.race.field.length,testDrive.race.ghost.name,testDrive.race.ghost.finish]),[1,'Axel',83])
  await b.keyboard.press('Escape');await b.click('#mainMenu')
  await b.click('#startRace');await b.click('#friendButton')
  await a.click('#cancelInvite');await a.click('#revoke')
  await a.waitForFunction(()=>document.querySelector('#onlineStatus').textContent.includes('unshared'))
  console.log('Friend ghost loaded and revoked.')
  const room=await code(a,'#host')
  await join(b,room)
  await a.waitForFunction(()=>testDrive.race.duel?.live,null,{timeout:10000})
  await Promise.all(clients.map(p=>p.waitForFunction(()=>testDrive.race.phase==='running')))
  const times=await Promise.all(clients.map(p=>p.evaluate(()=>testDrive.race.time)))
  assert.ok(Math.abs(times[0]-times[1])<.6)
  await a.evaluate(()=>Object.assign(testDrive.s,{d:165,x:-31,speed:16,forward:16}))
  await b.waitForFunction(()=>testDrive.race.field[0].d>140,null,{timeout:6000})
  console.log('Live position delivered. Race clocks',times)
  for(const p of clients){
    await p.evaluate(()=>Object.assign(testDrive.s,{d:3999,x:-30,speed:42,forward:42,yaw:0}))
    await p.waitForSelector('#photoFinish')
    await p.keyboard.press('Enter')
    await p.waitForSelector('#leaderboard')
  }
  for(const p of clients)await p.waitForFunction(()=>document.querySelector('#raceInfo').textContent.includes('Both drivers'),null,{timeout:6000})
  const rows=await Promise.all(clients.map(p=>p.locator('#leaderboard tbody tr td:nth-child(4)').allTextContents()))
  assert.deepEqual(rows[0],rows[1])
  assert.equal(rows[0].length,2)
  assert.deepEqual(errors,[])
  console.log('Agreed finish order and times.')
}catch(e){
  for(const p of clients)console.log(await p.evaluate(()=>[document.querySelector('#onlineStatus')?.textContent,window.testDrive?.race.phase,document.querySelector('#raceInfo')?.textContent]))
  throw e
}finally{await browser.close();server.close()}
