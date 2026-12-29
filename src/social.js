import {onValue,ref,remove,set,update} from 'firebase/database'

const $=id=>document.getElementById(id)
function heading(parent,title){
  const label=document.createElement('small')
  label.className='listTitle';label.textContent=title;parent.append(label)
}
export function row(parent,name,detail='',ready=false){
  const box=document.createElement('div')
  box.className='driverRow'
  const label=document.createElement('strong')
  label.textContent=name;box.append(label)
  if(detail){
    const tag=document.createElement('span')
    tag.textContent=detail
    if(ready)tag.className='ready'
    box.append(tag)
  }
  parent.append(box)
  return (title,action)=>{
    const button=document.createElement('button')
    button.textContent=title;button.onclick=action;box.append(button)
  }
}

export function social(db,uid,prepare,run,status,join,editName){
  let contacts={},requests={},invites={},roomCode,players=[]
  const names=new Map()
  const sent=new Set()
  const path=p=>ref(db,p)
  $('friendId').value='F-'+uid
  async function request(other){
    await prepare()
    if(!/^[a-zA-Z0-9_-]{10,128}$/.test(other)||other===uid)throw new RangeError('Paste another driver’s friend ID.')
    if(contacts[other])throw new RangeError('Already friends.')
    if(requests[other])throw new RangeError('This driver already sent you a request. Accept it under Friends.')
    try{await set(path('requests/'+other+'/'+uid),$('driverName').value.trim())}
    catch{throw new RangeError('Check the friend ID or ask them to check pending requests.')}
    sent.add(other);render()
    $('addId').value='';status('Friend request sent.')
  }
  function accept(other){
    return run(async()=>{
      const name=requests[other]
      if(!name)return
      await prepare()
      await update(ref(db),{
        ['friends/'+uid+'/'+other]:name,
        ['friends/'+other+'/'+uid]:$('driverName').value.trim(),
        ['requests/'+uid+'/'+other]:null
      })
      status('Added '+name+'.')
    })
  }
  $('addFriend').onclick=()=>run(()=>request($('addId').value.trim().replace(/^F-/i,'')))
  function render(){
    const list=$('friendList'),received=$('received'),available=$('roomFriends')
    list.replaceChildren();received.replaceChildren();available.replaceChildren()
    const count=Object.keys(requests).length
    $('friendsTab').textContent='Friends'+(count?' · '+count:'')
    if(count)heading(list,'REQUESTS')
    for(const [other,name] of Object.entries(requests)){
      const button=row(list,name)
      button('Accept',()=>accept(other))
      button('Decline',()=>run(()=>remove(path('requests/'+uid+'/'+other))))
    }
    heading(list,'FRIENDS · '+Object.keys(contacts).length)
    for(const [other,saved] of Object.entries(contacts)){
      const name=names.get(other)?.value||saved
      sent.delete(other)
      row(list,name)('Remove',()=>run(()=>update(ref(db),{
        ['friends/'+uid+'/'+other]:null,['friends/'+other+'/'+uid]:null,
        ['invites/'+uid+'/'+other]:null,['invites/'+other+'/'+uid]:null
      })))
      if(roomCode&&!players.some(p=>p.uid===other)&&players.length<6){
        if(!available.children.length)heading(available,'INVITE FRIENDS')
        row(available,name)('Invite',()=>run(async()=>{
          await set(path('invites/'+other+'/'+uid),roomCode)
          status('Invited '+name+'.')
        }))
      }
      if(invites[other]){
        const dismiss=()=>remove(path('invites/'+uid+'/'+other))
        const button=row(received,name,'Room invite')
        button('Join',()=>run(async()=>{await prepare();await join(invites[other]);await dismiss()}))
        button('Dismiss',()=>run(dismiss))
      }
    }
    $('roster').replaceChildren()
    for(const p of players){
      const other=p.uid,me=other===uid
      const button=row($('roster'),p.name+(me?'  ·  You':''),!p.pad?'Host':p.ready?'Ready':'Waiting',p.ready)
      const tag=$('pads').querySelector('[data-pad="'+p.pad+'"]')
      const kind=me?'self':contacts[other]?'friends':requests[other]?'accept':sent.has(other)?'sent':'add'
      const label={self:'Edit driver name',friends:'Friends',accept:'Accept friend request',sent:'Request sent',add:'Add friend'}[kind]
      tag.dataset.friend=kind
      tag.title=label+' · '+p.name
      tag.disabled=!me&&kind!=='add'&&kind!=='accept'
      tag.onclick=null
      if(me)tag.onclick=editName
      else if(!tag.disabled){
        tag.onclick=kind==='add'?()=>run(()=>request(other)):()=>accept(other)
        button(kind==='add'?'Add':'Accept',tag.onclick)
      }
    }
  }
  const off=['friends','requests','invites'].map((kind,i)=>onValue(path(kind+'/'+uid),snap=>{
    const data=snap.val()||{}
    if(!i){
      contacts=data
      for(const [other,entry] of names)if(!contacts[other]){
        entry.stop();names.delete(other)
      }
      for(const other of Object.keys(contacts))if(!names.has(other)){
        const entry={}
        names.set(other,entry)
        entry.stop=onValue(path('drivers/'+other+'/name'),v=>{entry.value=v.val();render()},()=>{})
      }
    }
    else if(i===1)requests=data
    else invites=data
    render()
  }))
  return {
    lobby(code,drivers){
      players=drivers;roomCode=code
      render()
    },
    stop(){off.forEach(unsubscribe=>unsubscribe());for(const entry of names.values())entry.stop()}
  }
}
