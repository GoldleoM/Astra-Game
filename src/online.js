import {initializeApp} from 'firebase/app'
import {initializeAuth,browserLocalPersistence,connectAuthEmulator,onAuthStateChanged,
  createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,sendPasswordResetEmail} from 'firebase/auth'
import {getDatabase,connectDatabaseEmulator,ref,get,set,update,remove,onValue,onDisconnect,serverTimestamp} from 'firebase/database'
import {valid,clock} from './timeTrial.js'

const $=id=>document.getElementById(id)
const status=text=>$('onlineStatus').textContent=text
const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
const local=['localhost','127.0.0.1'].includes(location.hostname)&&location.search.includes('emulators')
const config={projectId:'astra-drive-goldleom',appId:'1:796498557818:web:e6faaf844a956cbd65f4c3',
  apiKey:'AIzaSyCZSi6th9pBFd_Q_L9WeitfOI8e-pMeMPk',authDomain:'astra-drive-goldleom.firebaseapp.com',
  databaseURL:'https://astra-drive-goldleom-default-rtdb.asia-southeast1.firebasedatabase.app'}
const message=e=>({
  'auth/invalid-email':'Check your email address.',
  'auth/invalid-credential':'Check your email and password.',
  'auth/email-already-in-use':'Try signing in or resetting your password.',
  'auth/weak-password':'Choose a stronger password.',
  'auth/too-many-requests':'Too many attempts. Try again later.',
  'auth/network-request-failed':'Check your connection and try again.'
})[e.code]||(e instanceof RangeError?e.message:'Could not connect. Check the invite and your connection.')

export function friends(race,launch,back,refresh){
  let auth,db,uid,profile={},offset=0,connected=false,waiting,unsubscribe,pending=false
  const path=p=>ref(db,p)
  const personal=()=>path('drivers/'+uid)
  const now=()=>Date.now()+offset
  const name=()=>$('driverName').value.trim()
  const ticket=(code='',hosting=false)=>{
    $('inviteActions').hidden=!!code;$('ticket').hidden=!code
    $('myInvite').value=code
    $('driverName').disabled=!!code
    $('cancelInvite').textContent=hosting?'Cancel race':'Done'
  }
  const ready=()=>{
    ticket()
    $('revoke').hidden=!profile.share
    $('shareGhost').disabled=!race.fastest
    status(race.fastest?'Your local best is '+clock(race.best)+'. Sharing replaces your previous ghost link.':
      'Finish a solo race at this distance to share a ghost. Live racing is available now.')
  }
  function cancel(){
    unsubscribe?.();unsubscribe=null
    if(waiting)remove(waiting).catch(()=>{})
    waiting=null
    ticket()
  }
  function init(){
    if(auth)return
    const app=initializeApp(local?{...config,projectId:'demo-astra',databaseURL:'https://demo-astra-default-rtdb.firebaseio.com'}:config)
    auth=initializeAuth(app,{persistence:browserLocalPersistence})
    db=getDatabase(app)
    if(local){
      connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true})
      connectDatabaseEmulator(db,'127.0.0.1',9000)
    }
    onValue(path('.info/serverTimeOffset'),v=>offset=v.val()||0)
    onValue(path('.info/connected'),v=>connected=v.val()===true)
    onAuthStateChanged(auth,async user=>{
      uid=user?.uid;profile={}
      $('password').value='';$('account').hidden=!!uid;$('club').hidden=!uid
      if(!uid){status('Sign in to share a ghost or race live. Solo racing needs no account.');return}
      try{
        const p=(await get(personal())).val()
        if(user.uid!==uid)return
        profile=p||{};$('driverName').value=profile.name||''
        ready()
      }catch{status('Unable to load your profile. Check your connection.')}
    })
  }
  async function run(fn){
    if(pending)return
    pending=true
    try{await fn()}catch(e){status(message(e))}finally{pending=false}
  }
  $('account').onsubmit=e=>{
    e.preventDefault()
    const action=e.submitter===$('register')?createUserWithEmailAndPassword:signInWithEmailAndPassword
    run(async()=>{status('Signing in…');await action(auth,$('email').value.trim(),$('password').value)})
  }
  $('recover').onclick=()=>run(async()=>{
    if(!$('email').value||!$('email').reportValidity())throw new RangeError('Enter your email first.')
    await sendPasswordResetEmail(auth,$('email').value.trim())
    status('If an account exists, check your email for a reset link.')
  })
  $('logout').onclick=()=>run(async()=>{cancel();await signOut(auth);$('email').value=''})
  $('onlineBack').onclick=()=>{cancel();back()}
  $('cancelInvite').onclick=()=>{cancel();ready()}
  $('copy').onclick=()=>run(async()=>{
    try{await navigator.clipboard.writeText($('myInvite').value);status('Code copied. Send it to your friend.')}
    catch{$('myInvite').select();status('Select and copy the invite code.')}
  })
  async function prepare(){
    if(!connected)throw new RangeError('Waiting for a connection. Try again shortly.')
    if(!/^[a-zA-Z0-9_-]{2,12}$/.test(name()))throw new RangeError('Use 2–12 letters, numbers, underscores or hyphens for your driver name.')
    const driver=name()
    await update(personal(),{name:driver})
    profile.name=driver
  }
  async function replace(key,collection){
    const code=randomCode()
    if(profile[key])await remove(path(collection+'/'+profile[key])).catch(()=>{})
    await update(personal(),{[key]:code})
    profile[key]=code
    return code
  }
  $('shareGhost').onclick=()=>run(async()=>{
    if(!race.fastest)return
    status('Uploading your best run…');await prepare()
    const code=await replace('share','ghosts')
    await set(path('ghosts/'+code),{owner:uid,name:profile.name,distance:race.length,run:JSON.stringify(race.fastest)})
    ticket('G-'+code)
    status('Anyone signed in with this code can race your ghost. Unshare to revoke access.')
  })
  $('revoke').onclick=()=>run(async()=>{
    await remove(path('ghosts/'+profile.share))
    await update(personal(),{share:null});delete profile.share
    ready();status('Ghost unshared.')
  })
  $('host').onclick=()=>run(async()=>{
    status('Creating a private race…');await prepare()
    const code=await replace('room','rooms'),room=path('rooms/'+code)
    await set(room,{owner:uid,name:profile.name,distance:race.length,created:serverTimestamp()})
    if($('online').hidden){await remove(room);return}
    waiting=room;ticket('R-'+code,true)
    status('Waiting for a friend. The first guest starts the countdown. This invite expires in 10 minutes.')
    unsubscribe=onValue(room,snap=>{
      const data=snap.val()
      if(!data?.guest||waiting!==room)return
      unsubscribe();unsubscribe=null;waiting=null
      startLive(code,data)
    },()=>{cancel();status('Room closed. Host a new race.')})
  })
  $('join').onclick=()=>run(async()=>{
    const invite=$('invite').value.trim().toUpperCase()
    if(!/^[GR]-[A-F0-9]{20}$/.test(invite))throw new RangeError('Paste a complete G- or R- invite code.')
    await prepare()
    const code=invite.slice(2)
    if(invite.startsWith('G-')){
      const data=(await get(path('ghosts/'+code))).val()
      const samples=JSON.parse(data.run)
      if(!valid(samples,data.distance)||samples.some(p=>p.slice(3,8).some(v=>Math.abs(v)>100000)))throw new RangeError('Invalid ghost recording.')
      if(!$('online').hidden)launch({name:data.name,samples,distance:data.distance})
    }else{
      const room=path('rooms/'+code)
      const data=(await get(room)).val()
      if(!data||data.guest||data.owner===uid)throw new RangeError('This room is full or belongs to you.')
      if($('online').hidden)return
      await set(path('rooms/'+code+'/guest'),{uid,name:profile.name,joined:serverTimestamp()})
      startLive(code,(await get(room)).val())
    }
  })
  function startLive(code,room){
    const hosting=room.owner===uid,other=hosting?room.guest.uid:room.owner
    const root='rooms/'+code+'/feed/',mine=path(root+uid)
    const start=room.guest.joined+4500
    const remote={d:0,x:-14.25,y:0,yaw:0,roll:0,pitch:0,steer:0,boosting:false}
    let last=0,closed=false,done=false,frames=[]
    const disconnect=onDisconnect(mine)
    const exit={left:true}
    const listen=onValue(path(root+other),snap=>{
      if(closed)return
      const value=snap.val()
      if(!value)return
      if(value.left||value.finish){
        if(value.finish)remote.d=room.distance
        remote.finished=true;remote.finish=value.finish;remote.left=!!value.left
        refresh();return
      }
      try{
        const p=JSON.parse(value.pose)
        if(!Array.isArray(p)||p.length!==9||!p.every(Number.isFinite)||p[1]>room.distance||p[1]<-500||p.slice(2).some(x=>Math.abs(x)>100))return
        frames.push(p);if(frames.length>6)frames.shift()
      }catch{}
    },()=>{remote.left=true;remote.finished=true;refresh()})
    disconnect.set(exit).catch(()=>{})
    const duel={live:true,remote,name:hosting?room.guest.name:room.name,distance:room.distance,
      elapsed:()=>(now()-start)/1000,
      tick(s){
        const t=duel.elapsed()
        if(!closed&&!done&&connected&&(race.phase==='finished'||now()-last>=100)){
          last=now()
          const pose=JSON.stringify([t,s.d,s.x,s.groundY+s.alt+s.heave,s.yaw,s.roll,s.bodyPitch,s.steerAngle,+s.boosting].map(v=>Math.round(v*1000)/1000))
          const data={pose}
          if(race.phase==='finished'){data.finish=race.time;done=true}
          set(mine,data).then(()=>{if(data.finish)disconnect.cancel().catch(()=>{})}).catch(()=>{})
        }
        if(!frames.length||remote.finished)return
        const at=t-.16
        while(frames.length>2&&frames[1][0]<at)frames.shift()
        const [a,b=a]=frames
        const f=Math.max(0,Math.min(1.65,(at-a[0])/Math.max(.001,b[0]-a[0])))
        const mix=i=>a[i]+(b[i]-a[i])*f
        Object.assign(remote,{d:mix(1),x:mix(2),y:mix(3),yaw:mix(4),roll:mix(5),pitch:mix(6),steer:mix(7),boosting:!!b[8]})
      },
      close(){
        closed=true;listen()
        if(!done)set(mine,exit).catch(()=>{})
        disconnect.cancel().catch(()=>{})
      }}
    if($('online').hidden)duel.close()
    else launch(duel)
  }
  return ()=>{
    $('racePanel').hidden=true;$('online').hidden=false
    $('onlineLength').textContent=race.length/1000+' KM'
    $('online').scrollTop=0
    if(!auth){status('Connecting…');init()}
    else if(uid)ready()
  }
}
