import {webkit,devices} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await webkit.launch({headless:true,executablePath:process.env.WEBKIT_PATH||undefined})
try{
 const page=await browser.newPage({...devices['iPhone 13']})
 await page.setContent(readFileSync('src/page.html','utf8').replace('/*STYLE*/',()=>readFileSync('src/style.css','utf8')))
 for(const [width,height] of [[390,844],[844,390],[375,655],[667,320]]){
   await page.setViewportSize({width,height})
   await page.waitForTimeout(200)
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
