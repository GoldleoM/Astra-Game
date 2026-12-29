import {initializeApp} from 'firebase/app'
import {initializeAuth,browserLocalPersistence,connectAuthEmulator,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,browserPopupRedirectResolver,
  createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,sendPasswordResetEmail} from 'firebase/auth'
import {getDatabase,connectDatabaseEmulator,ref,get,set,update,remove,onValue,onDisconnect,serverTimestamp} from 'firebase/database'
import {roster,slots,ping,liveRace} from './live.js'
import {social} from './social.js'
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
  'auth/network-request-failed':'Check your connection and try again.',
  'auth/popup-closed-by-user':'Sign-in cancelled.',
  'auth/popup-blocked':'Allow the Google sign-in popup and try again.',
  'auth/account-exists-with-different-credential':'Sign in with your existing email and password.'
})[e.code]||(e instanceof RangeError?e.message:'Could not connect. Check the invite and your connection.')

export function friends(race,launch,back,refresh,garage,lineup,showLobby){
  let auth,db,uid,profile={},offset=0,connected=false,pending=false,session,network
  let link
  function drawer(open){
    if(!open&&session&&profile.name)$('driverName').value=profile.name
    $('sharePanel').hidden=!open
    $('roomPanel').inert=open
    $('cancelInvite').inert=open
    if(open)$('sharePanel').scrollTop=0
  }
  $('openInvites').onclick=()=>drawer(true)
  $('hideInvites').onclick=()=>drawer(false)
  function editName(){
    drawer(true)
    $('driverName').focus()
    $('driverName').select()
  }
  const path=p=>ref(db,p)
  const personal=()=>path('drivers/'+uid)
  const now=()=>Date.now()+offset
  const name=()=>$('driverName').value.trim()
  const tab=people=>{
    $('social').hidden=!people;$('inviteActions').hidden=people
    $('raceTab').setAttribute('aria-pressed',String(!people))
    $('friendsTab').setAttribute('aria-pressed',String(people))
    if(people)status('Use a friend ID to send a request. Only accepted friends can send room invites.')
  }
  $('raceTab').onclick=()=>ready()
  $('friendsTab').onclick=()=>run(async()=>{await prepare();tab(true)})
  const ticket=(code='',live=false)=>{
    tab(false)
    $('online').classList.toggle('lobby',live)
    $('overlay').classList.toggle('lineup',live)
    drawer(false)
    $('sharePanel').hidden=live
    $('inviteDrawer').hidden=!live
    if(!live)lineup.clear()
    $('onlineTitle').textContent=live?'Race lobby':'Race a friend'
    if(live)$('hideInvites').after($('driverRow'))
    else $('onlineTabs').before($('driverRow'))
    $('driverRow').hidden=!!code&&!live
    $('onlineTabs').hidden=$('inviteActions').hidden=!!code
    $('roomPanel').hidden=!live
    $('ticket').hidden=!code
    $('myInvite').value=code
    $('cancelInvite').textContent=live?'Leave room':'Done'
    $('online').scrollTop=0
  }
  const ready=()=>{
    ticket()
    $('revoke').hidden=!profile.share
    $('shareGhost').disabled=!race.fastest
    status(race.fastest?'Your local best is '+clock(race.best)+'. Sharing replaces your previous ghost link.':
      'Finish a solo race at this distance to share a ghost. Live racing is available now.')
  }
  function cancel(){
    const old=session;session=null
    if(old){
      old.off?.();old.stopPing();clearTimeout(old.expiry)
      remove(old.seat).then(()=>old.disconnect.cancel()).catch(()=>{})
    }
    ticket()
  }
  function init(){
    if(auth)return
    const app=initializeApp(local?{...config,projectId:'demo-astra',databaseURL:'https://demo-astra-default-rtdb.firebaseio.com'}:config)
    auth=initializeAuth(app,{persistence:browserLocalPersistence,popupRedirectResolver:browserPopupRedirectResolver})
    db=getDatabase(app)
    if(local){
      connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true})
      connectDatabaseEmulator(db,'127.0.0.1',9000)
    }
    onValue(path('.info/serverTimeOffset'),v=>offset=v.val()||0)
    onValue(path('.info/connected'),v=>{
      connected=v.val()===true
      if(connected)followLink()
      else if(session){cancel();ready();status('Connection lost. Rejoin the room.')}
    })
    onAuthStateChanged(auth,async user=>{
      network?.stop();network=null
      uid=user?.uid;profile={}
      $('password').value='';$('account').hidden=!!uid;$('club').hidden=!uid
      if(!uid){status(link?'Sign in to join the invited race.':'Sign in to share a ghost or race live. Solo racing needs no account.');return}
      try{
        const p=(await get(personal())).val()
        if(user.uid!==uid)return
        profile=p||{}
        $('driverName').value=profile.name||'Racer'+uid.slice(-4)
        network=social(db,uid,prepare,run,status,joinRoom,editName)
        ready();followLink()
      }catch{status('Unable to load your profile. Check your connection.')}
    })
  }
  async function run(fn){
    if(pending)return
    pending=true
    try{await fn()}catch(e){status(message(e))}finally{pending=false;followLink()}
  }
  $('google').hidden=location.protocol==='file:'
  $('google').onclick=()=>run(async()=>{
    status('Opening Google sign-in…')
    await signInWithPopup(auth,new GoogleAuthProvider())
  })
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
  $('onlineBack').onclick=()=>{
    if(session&&!$('sharePanel').hidden)return drawer(false)
    link=null;cancel();back()
  }
  $('cancelInvite').onclick=()=>{cancel();ready()}
  for(const [button,input] of [['copy','myInvite'],['copyUrl','roomUrl'],['copyId','friendId']]){
    $(button).onclick=()=>run(async()=>{
      try{await navigator.clipboard.writeText($(input).value);status(button==='copyUrl'?'Room link copied.':'Code copied.')}
      catch{$(input).select();status('Select and copy the text.')}
    })
  }
  async function prepare(){
    if(!connected)throw new RangeError('Waiting for a connection. Try again shortly.')
    if(!/^[a-zA-Z0-9_ -]{2,12}$/.test(name()))throw new RangeError('Use 2–12 letters, numbers, spaces, underscores or hyphens.')
    const driver=name()
    const changes={['drivers/'+uid+'/name']:driver}
    if(session){
      const {host,code,seat}=session
      changes['rooms/'+code+(host?'':'/seats/'+seat.key)+'/name']=driver
    }
    await update(ref(db),changes)
    profile.name=driver
  }
  $('driverRow').onsubmit=e=>{
    e.preventDefault()
    run(async()=>{
      await prepare()
      $('driverName').value=profile.name
      $('driverName').blur()
      if(session)drawer(false)
      status('Driver name saved as '+profile.name+'.')
    })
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
  function followLink(){
    if(!link||!network||!connected||pending||$('online').hidden)return
    const code=link;link=null
    $('invite').value='R-'+code
    history.replaceState(null,'',location.pathname+location.search)
    run(async()=>{status('Joining room…');await prepare();await joinRoom(code)})
  }
  $('host').onclick=()=>run(async()=>{
    status('Creating a private race…');await prepare()
    const code=await replace('room','rooms'),room=path('rooms/'+code)
    await set(room,{owner:uid,name:profile.name,...garage.livery,distance:race.length,created:serverTimestamp()})
    await enter(code,room,true)
  })
  async function joinRoom(code,pad){
    const room=path('rooms/'+code)
    for(let attempt=0;attempt<6;attempt++){
      let data
      try{data=(await get(room)).val()}catch{}
      if(!data||data.start||now()-data.created>600000)throw new RangeError('Room expired, closed or already racing.')
      if(data.owner===uid)return enter(code,room,true)
      const existing=slots.find(k=>data.seats?.[k]?.uid===uid)
      const preferred=slots[pad-1]
      const key=existing||(preferred&&!data.seats?.[preferred]?preferred:slots.find(k=>!data.seats?.[k]))
      if(!key)throw new RangeError('Room full. Six drivers have joined.')
      const seat=path('rooms/'+code+'/seats/'+key)
      try{await set(seat,{uid,name:profile.name,...garage.livery,ready:false})}catch{continue}
      return enter(code,seat,false)
    }
    throw new RangeError('Seat unavailable. Check your invite and retry.')
  }
  async function enter(code,seat,host){
    if($('online').hidden){await remove(seat);return}
    const disconnect=onDisconnect(seat)
    await disconnect.remove()
    const current={seat,host,code,disconnect,stopPing:ping(db,uid)}
    session=current
    ticket('R-'+code,true)
    const base=location.protocol==='file:'?'https://astra-drive-goldleom.web.app/':location.origin+location.pathname+(local?location.search:'')
    $('roomUrl').value=base+'#join=R-'+code
    $('startLive').hidden=!host;$('readyUp').hidden=host
    $('startLive').disabled=$('readyUp').disabled=true
    $('cancelInvite').textContent=host?'Close room':'Leave room'
    const lost=()=>{
      if(session!==current)return
      cancel();ready();status('Room closed or expired.')
    }
    current.off=onValue(path('rooms/'+code),snap=>{
      if(session!==current)return
      const data=snap.val()
      if(!data)return lost()
      const players=roster(data),me=players.find(p=>p.uid===uid)
      if(!me)return lost()
      if(data.start){
        clearTimeout(current.expiry)
        if(!host||current.confirmed)begin(current,data)
        return
      }
      current.expiry??=setTimeout(lost,Math.max(0,data.created+600000-now()))
      const guests=players.slice(1),count=guests.filter(p=>p.ready).length
      const all=guests.length>0&&count===guests.length
      $('onlineLength').textContent=data.distance/1000+' KM'
      $('seatCount').textContent=players.length+' / 6 DRIVERS'
      $('readyCount').textContent=guests.length?count+' / '+guests.length+' guest'+(guests.length===1?'':'s')+' ready':'Waiting for drivers'
      $('startLive').disabled=!all
      $('readyUp').disabled=false
      $('readyUp').textContent=me.ready?'Not ready':'Ready'
      $('readyUp').setAttribute('aria-pressed',String(me.ready))
      $('openInvites').textContent=players.length===6?'Drivers':'Invite drivers'
      lineup.update(players,uid)
      network.lobby(host?code:null,players)
      status(host?(all?'Everyone is ready. Start when you like.':'Invite friends and wait for everyone to ready up.'):
        me.ready?'Ready. Waiting for the host to start.':'Ready up to race.')
    },lost)
  }
  function rejoin(code,pad){
    showLobby()
    status('Returning to lobby…')
    run(()=>joinRoom(code,pad))
  }
  function begin(current,data){
    if(session!==current)return
    current.off?.();session=null
    current.disconnect.cancel().catch(()=>{})
    const duel=liveRace({db,uid,code:current.code,room:data,now,connected:()=>connected,race,refresh,stopPing:current.stopPing,rejoin})
    ticket()
    if($('online').hidden)duel.close()
    else launch(duel)
  }
  $('readyUp').onclick=()=>run(async()=>{
    if(!session||session.host)return
    await update(session.seat,{ready:$('readyUp').getAttribute('aria-pressed')!=='true'})
  })
  $('startLive').onclick=()=>run(async()=>{
    const current=session
    if(!current?.host||$('startLive').disabled)return
    $('startLive').disabled=true
    await set(path('rooms/'+current.code+'/start'),serverTimestamp())
    current.confirmed=true
    begin(current,(await get(current.seat)).val())
  })
  $('join').onclick=()=>run(async()=>{
    const invite=$('invite').value.trim().toUpperCase().split('#JOIN=').pop()
    if(!/^[GR]-[A-F0-9]{20}$/.test(invite))throw new RangeError('Paste a complete G- or R- invite code.')
    await prepare()
    const code=invite.slice(2)
    if(invite.startsWith('G-')){
      const data=(await get(path('ghosts/'+code))).val()
      const samples=JSON.parse(data.run)
      if(!valid(samples,data.distance)||samples.some(p=>p.slice(3,8).some(v=>Math.abs(v)>100000)))throw new RangeError('Invalid ghost recording.')
      if(!$('online').hidden)launch({name:data.name,samples,distance:data.distance})
    }else await joinRoom(code)
  })
  return ()=>{
    link=location.hash.match(/^#join=R-([A-F0-9]{20})$/i)?.[1].toUpperCase()
    $('racePanel').hidden=true;$('online').hidden=false
    $('onlineLength').textContent=race.length/1000+' KM'
    $('online').scrollTop=0
    if(!auth){status('Connecting…');init()}
    else if(uid){ready();followLink()}
  }
}
