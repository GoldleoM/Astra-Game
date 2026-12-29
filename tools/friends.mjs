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
  await page.addInitScript(driver=>{
    if(location.hostname!=='127.0.0.1')return
    localStorage.setItem('astra.garage',JSON.stringify(driver==='Rei'?{paint:'#155bfa',glow:'#42faff'}:{paint:'#fa4905'}))
    localStorage.setItem('astra.grid.harbor.4000.v2',JSON.stringify([[[0,0,-14000,0,0,0,0,0,0],[83000,4000000,-14000,0,0,0,0,0,0]]]))
  },name)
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
  await page.waitForSelector(button==='#host'?'#openInvites':'#myInvite',{timeout:8000})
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
  await a.click('#friendsTab');await b.click('#friendsTab')
  await b.fill('#addId',await a.inputValue('#friendId'))
  await b.click('#addFriend')
  await a.getByText('Accept',{exact:true}).click({timeout:6000})
  await b.waitForSelector('#friendList .driverRow:has-text("Axel")')
  await a.click('#raceTab');await b.click('#raceTab')
  const room=await code(a,'#host')
  const url=await a.inputValue('#roomUrl')
  assert.ok(url.endsWith('#join='+room))
  await a.waitForSelector('.openPad:visible')
  await a.waitForTimeout(600)
  await a.screenshot({path:'tools/race-solo-room.jpg'})
  await a.locator('.openPad:visible').first().click()
  await a.click('#roomFriends button')
  await a.click('#hideInvites')
  await b.click('#received button')
  await b.waitForSelector('#readyUp')
  assert.ok(await a.isDisabled('#startLive'))
  assert.ok(await b.isHidden('#startLive'))
  await b.click('#cancelInvite')
  await a.waitForFunction(()=>document.querySelector('#roster').children.length===1)
  await b.click('#friendsTab')
  await b.click('#friendList button:has-text("Remove")')
  await b.waitForFunction(()=>!document.querySelector('#friendList .driverRow'))
  await b.goto('about:blank')
  await b.goto(url,{timeout:90000})
  await b.waitForSelector('#readyUp',{timeout:60000})
  await b.waitForFunction(()=>document.querySelector('#roomPing').textContent.match(/^\d+ ms$/))
  await a.click('.driverTag[data-friend=add]:has-text("Rei")')
  await b.click('.driverTag[data-friend=accept]:has-text("Axel")')
  for(const p of clients)await p.waitForSelector('.driverTag[data-friend=friends]')
  console.log('Nameplate request and acceptance passed.')
  for(const [page,other,newName] of [[b,a,'Blue Rei'],[a,b,'Red Axel']]){
    await page.click('.driverTag[data-friend=self]')
    await page.fill('#driverName',newName)
    await page.click('#saveName')
    await other.waitForSelector('.driverTag[data-friend=friends]:has-text("'+newName+'")',{timeout:6000})
  }
  console.log('Both driver names updated in the lineup.')
  // Four extra emulator clients fill the remaining slots without running
  // six GPU renderers on the same laptop.
  const extra=await Promise.all(['b','c','d','e'].map(async(key,i)=>{
    const res=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=test',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        email:'grid'+i+id+'@example.test',password:'emulator-'+id,returnSecureToken:true
      })
    })
    const {localId:uid,idToken}=await res.json()
    const send=async(path,value)=>{
      const url='http://127.0.0.1:9000/rooms/'+room.slice(2)+'/'+path+'.json?ns=demo-astra-default-rtdb&auth='+idToken
      const r=await fetch(url,{method:'PUT',body:JSON.stringify(value)})
      assert.ok(r.ok)
    }
    await send('seats/'+key,{uid,name:'Racer'+i,ready:true,paint:['#aaff33','#ff1177','#9944ff','#ddddee'][i]})
    return done=>send('feed/'+uid,{pose:JSON.stringify([0,20+i,-22+i*3,0,0,0,0,0,0]),...(done?{finish:2+i}: {})})
  }))
  await a.waitForFunction(()=>document.querySelectorAll('#roster .driverRow').length===6)
  await b.click('#readyUp')
  await a.waitForFunction(()=>!document.querySelector('#startLive').disabled)
  assert.ok(await a.evaluate(()=>!testDrive.race.active))
  await a.waitForTimeout(650)
  await a.screenshot({path:'tools/race-room.jpg'})
  assert.equal(await a.locator('.driverTag:visible').count(),6)
  const paint=p=>p.evaluate(()=>testDrive.scene.getObjectByName('Race lobby').children.map(pad=>
    pad.children.at(-1).children.find(m=>m.material?.isMeshPhysicalMaterial&&!m.material.map)?.material.color.getHexString()))
  assert.deepEqual(await paint(a),['fa4905','155bfa','aaff33','ff1177','9944ff','ddddee'])
  assert.deepEqual(await paint(a),await paint(b))
  for(const [width,height] of [[390,844],[844,390],[1440,810]]){
    await a.setViewportSize({width,height})
    await a.waitForTimeout(750)
    await a.screenshot({path:'tools/race-room-'+width+'.jpg'})
  }
  await b.click('#readyUp')
  await a.waitForFunction(()=>document.querySelector('#startLive').disabled)
  await b.click('#readyUp')
  await a.click('#startLive')
  await a.waitForFunction(()=>testDrive.race.duel?.live,null,{timeout:10000})
  await a.waitForFunction(()=>testDrive.race.field.length===5&&testDrive.race.field.every(o=>Number.isFinite(o.x)))
  await a.screenshot({path:'tools/race-live-grid.jpg'})
  assert.ok(await a.isVisible('#ping'))
  await Promise.all(clients.map(p=>p.waitForFunction(()=>testDrive.race.phase==='running')))
  const times=await Promise.all(clients.map(p=>p.evaluate(()=>testDrive.race.time)))
  assert.ok(Math.abs(times[0]-times[1])<.6)
  await Promise.all(extra.map(send=>send(false)))
  await b.waitForFunction(()=>testDrive.race.field.filter(o=>o.d>10).length===4)
  await a.evaluate(()=>Object.assign(testDrive.s,{d:165,x:-31,speed:16,forward:16}))
  await b.waitForFunction(()=>testDrive.race.field[0].d>140,null,{timeout:16000})
  console.log('Live position delivered. Race clocks',times)
  for(const p of clients){
    await p.evaluate(()=>Object.assign(testDrive.s,{d:3999,x:-30,speed:42,forward:42,yaw:0}))
    await p.waitForSelector('#photoFinish')
    await p.keyboard.press('Enter')
    await p.waitForSelector('#leaderboard')
  }
  await Promise.all(extra.map(send=>send(true)))
  for(const p of clients)await p.waitForFunction(()=>document.querySelector('#raceInfo').textContent.includes('All drivers'),null,{timeout:6000})
  const rows=await Promise.all(clients.map(p=>p.locator('#leaderboard tbody tr td:nth-child(4)').allTextContents()))
  assert.deepEqual(rows[0],rows[1])
  assert.equal(rows[0].length,6)
  await a.waitForTimeout(700)
  await a.screenshot({path:'tools/race-live-results.jpg'})
  await b.click('#raceStart')
  await b.waitForFunction(()=>document.querySelector('#raceInfo').textContent.includes('Waiting for the host'))
  await a.click('#raceStart')
  for(const p of clients){
    await p.waitForSelector('.driverTag[data-friend=friends]',{timeout:10000})
    assert.equal(await p.inputValue('#roomUrl'),url)
    assert.equal(await p.locator('.driverTag:visible').count(),2)
  }
  assert.ok(await a.isDisabled('#startLive'))
  await b.click('#readyUp')
  await a.click('#startLive')
  for(const p of clients){
    await p.waitForFunction(()=>testDrive.race.phase==='running')
    assert.ok(await p.evaluate(()=>testDrive.race.field.length===1&&!testDrive.race.field[0].finished))
    await p.keyboard.press('Escape')
  }
  assert.ok(await b.isHidden('#reset'))
  await a.click('#reset')
  for(const p of clients)await p.waitForSelector('.driverTag[data-friend=friends]',{timeout:10000})
  assert.ok(await a.isDisabled('#startLive'))
  await a.click('#cancelInvite')
  await b.waitForSelector('#host')
  await a.click('#friendsTab')
  await a.waitForSelector('#friendList .driverRow:has-text("Blue Rei")')
  await b.fill('#driverName','Rei 99')
  await b.click('#saveName')
  await a.waitForSelector('#friendList .driverRow:has-text("Rei 99")')
  await b.reload()
  await b.click('#startRace',{timeout:60000});await b.click('#friendButton')
  await b.waitForFunction(()=>document.querySelector('#driverName').value==='Rei 99')
  console.log('Friends list and saved profile name passed.')
  console.log('Rematch, fresh grid, host restart and lobby close passed.')
  assert.deepEqual(errors,[])
  console.log('Agreed finish order and times.')
}catch(e){
  for(const p of clients)console.log(await p.evaluate(()=>[document.querySelector('#onlineStatus')?.textContent,window.testDrive?.race.phase,window.testDrive?.s.d,window.testDrive?.race.field.map(o=>[o.name,o.d,o.frames?.length,o.left]),document.querySelector('#raceInfo')?.textContent]))
  throw e
}finally{await browser.close();server.close()}
