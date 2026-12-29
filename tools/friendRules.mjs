// Local demo project only. No production client or admin credentials.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
async function account(){
  const url='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=test'
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    email:randomBytes(8).toString('hex')+'@example.test',password:randomBytes(12).toString('hex'),returnSecureToken:true
  })})
  assert.ok(r.ok)
  const {localId:uid,idToken:token}=await r.json()
  return {uid,token}
}
const [a,b,c]=await Promise.all([account(),account(),account()])
const key=randomBytes(10).toString('hex').toUpperCase()
async function check(user,path,data,allowed){
  const url='http://127.0.0.1:9000/'+path+'.json?ns=demo-astra-default-rtdb'+(user?'&auth='+user.token:'')
  const r=await fetch(url,data===undefined?{}:{method:'PUT',body:JSON.stringify(data)})
  assert.equal(r.ok,allowed,path+' status '+r.status)
}
const room='rooms/'+key,stream=room+'/feed/'
await check(a,'drivers/'+a.uid,{name:'Axel',room:key,share:key},true)
await check(b,'drivers/'+a.uid,undefined,false)
await check(b,'drivers/'+a.uid+'/name','Rei',false)
const share={owner:a.uid,name:'Axel',distance:4000,run:'[]'}
await check(a,'ghosts/'+key,{...share,extra:true},false)
await check(a,'ghosts/'+key,share,true)
await check(null,'ghosts/'+key,undefined,false)
await check(b,'ghosts',undefined,false)
await check(b,'ghosts/'+key,undefined,true)
await check(b,'ghosts/'+key,null,false)
await check(a,'ghosts/'+key,null,true)
await check(b,'ghosts/'+key,undefined,false)
const stamp={'.sv':'timestamp'}
await check(a,room,{owner:a.uid,name:'Axel',distance:4000,created:stamp},true)
await check(b,room,undefined,true)
await check(b,room+'/guest',{uid:b.uid,name:'Rei',joined:stamp},true)
await check(c,room,undefined,false)
await check(c,room+'/guest',{uid:c.uid,name:'Fake',joined:stamp},false)
await check(c,stream+c.uid,{pose:'[]'},false)
await check(a,stream+a.uid,{pose:'[]'},true)
await check(b,stream+a.uid,{pose:'[]'},false)
await check(b,stream+b.uid,{pose:'x'.repeat(201)},false)
await check(b,stream+b.uid,{left:true},true)
await check(b,stream+b.uid,{pose:'[]'},false)
console.log('Local rules passed for owners, guests, third accounts, private profiles, revoked codes and disconnects.')
