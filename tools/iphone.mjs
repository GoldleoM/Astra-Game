import {webkit,devices} from 'playwright-core'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await webkit.launch({headless:true,executablePath:process.env.WEBKIT_PATH||undefined})
try{
 const phone=devices['iPhone 13']
 // Start in standalone mode at the screen dimensions. WebKit otherwise
 // retains the device preset's toolbar inset until the first rotation.
 const page=await browser.newPage({...phone,viewport:phone.screen})
 if(process.argv[2]){
   await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}))
   const url=process.argv[2]==='local'?pathToFileURL('index.html').href:process.argv[2]
   await page.goto(url+'?test',{waitUntil:'domcontentloaded',timeout:90000})
   await page.waitForFunction(()=>window.testDrive,null,{timeout:90000})
   await page.click('#endless')
 }else await page.setContent(readFileSync('src/page.html','utf8').replace('/*STYLE*/',()=>readFileSync('src/style.css','utf8')))
 for(const [width,height] of [[390,844],[844,390],[844,324],[844,390],[390,664],[390,844],[375,655],[667,320]]){
   await page.setViewportSize({width,height})
   await page.waitForFunction(([w,h])=>{
     const rect=document.querySelector('#game').getBoundingClientRect()
     if(rect.width!==w||rect.height!==h||document.querySelector('#hud').clientHeight!==h)return false
     if(!window.testDrive)return true
     const {camera,renderer}=testDrive,m=camera.projectionMatrix.elements,gl=renderer.getContext()
     return Math.abs(w*m[0]/(h*m[5])-1)<.002&&Math.abs(gl.drawingBufferWidth/gl.drawingBufferHeight-w/h)<.005
   },[width,height])
   const state=await page.evaluate(()=>{
     const buttons=Array.from(document.querySelectorAll('#touch button'))
     const css=getComputedStyle(buttons[0])
     const fit=buttons.every(b=>{
       const q=b.getBoundingClientRect()
       return q.width>0&&q.left>=0&&q.right<=visualViewport.width&&q.bottom<=visualViewport.height
     })
     const game=document.querySelector('#game').getBoundingClientRect()
     return [innerWidth,innerHeight,visualViewport.scale,css.webkitUserSelect,game.width,game.height===visualViewport.height,fit]
   })
   console.log(state)
   assert.deepEqual(state,[width,height,1,'none',width,true,true])
 }
}finally{await browser.close()}
