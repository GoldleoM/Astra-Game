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
await check(a,room,{owner:a.uid,name:'Axel',distance:4000,created:stamp,paint:'#fa4905',glow:'spectrum'},true)
await check(b,room,undefined,true)
const guests=[b,...await Promise.all(Array.from({length:4},account))]
const seat=(p,ready=false)=>({uid:p.uid,name:'Driver',ready})
const start=()=>check(a,room+'/start',stamp,false)
await start()
await check(b,room+'/seats/a',seat(b),true)
await check(b,room+'/seats/a/paint','bad color',false)
await check(b,room+'/seats/a/glow','#42faff',true)
await check(c,room+'/seats/a/paint','#fa4905',false)
await check(c,room+'/seats/a',seat(c),false)
await check(b,room+'/seats/b',seat(b),false)
await check(a,room+'/seats/a/ready',true,false)
for(let i=1;i<5;i++)await check(guests[i],room+'/seats/'+'abcde'[i],seat(guests[i],true),true)
await check(c,room+'/seats/f',seat(c),false)
await start()
await check(b,room+'/seats/a/ready',true,true)
await check(b,room+'/start',stamp,false)
await check(b,room+'/seats/a',null,true)
await check(c,room+'/seats/a',seat(c),true)
await start()
await check(c,room+'/seats/a',null,true)
await check(b,room+'/seats/a',seat(b,true),true)
await check(b,'drivers/'+b.uid+'/name','Rei',true)
await check(b,'requests/'+a.uid+'/'+b.uid,'Axel',false)
await check(b,'requests/'+a.uid+'/'+b.uid,'Rei',true)
await check(c,'requests/'+a.uid,undefined,false)
await check(b,'friends/'+a.uid+'/'+b.uid,'Rei',false)
await check(a,'friends/'+a.uid+'/'+b.uid,'Rei',true)
await check(a,'friends/'+b.uid+'/'+a.uid,'Axel',true)
await check(a,'requests/'+a.uid+'/'+b.uid,null,true)
await check(c,'friends/'+a.uid,undefined,false)
await check(a,'invites/'+b.uid+'/'+a.uid,key,true)
await check(c,'invites/'+b.uid+'/'+c.uid,key,false)
await check(a,room+'/start',stamp,true)
await start()
await check(b,room+'/seats/a/ready',false,false)
await check(c,room,undefined,false)
await check(c,stream+c.uid,{pose:'[]'},false)
for(const p of [a,...guests])await check(p,stream+p.uid,{pose:'[]'},true)
await check(b,stream+a.uid,{pose:'[]'},false)
await check(b,stream+b.uid,{pose:'x'.repeat(201)},false)
await check(b,stream+b.uid,{left:true},true)
await check(b,stream+b.uid,{pose:'[]'},false)
console.log('Six seats, ready checks, host-only launch, friend consent, private reads, revocation and feed permissions passed.')
