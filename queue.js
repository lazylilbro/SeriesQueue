const $=id=>document.getElementById(id), tabId=Number(new URLSearchParams(location.search).get('tab'))
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const statusText=s=>$('status').textContent=s
let rows=[],home,busy=false,stopRequested=false
function clean(text){
 return text.replace(/[<>:"/\\|?*\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,70).replace(/[. ]+$/,'').replace(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i,'_$1$2')
}
function series(override){
 const decode=value=>{try{return decodeURIComponent(value)}catch{return value}}
 const words=value=>decode(value||'').normalize('NFKC').toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 const marker=/\b(?:s(\d+)\s*e(\d+)|(?:season\s*(\d+)\s*)?(?:episode|ep)\s*(\d+))\b/i
 function key(text){
  return words(text).split(marker)[0].trim()
   .replace(/(?:^| )(?:(?:english )?(?:dubbed|subbed|dub|sub|subtitled)|episodes?(?: list)?|season \d+|online)(?:$)/,'').trim()
   .replace(/ (?:english )?(?:dubbed|subbed|dub|sub)$/,'').trim()
 }
 const heading=document.querySelector('main h1, article h1, .entry-title, .cat-eps h1')?.innerText||document.querySelector('h1')?.innerText
 const slug=location.pathname.match(/^\/(?:anime|cartoon|cartoons|series|show|category)\/([^/]+)\/?$/i)?.[1]
 const page=(heading||document.title||'').split(/\s+[|–—-]\s+Watch\b|\s*\|/i)[0].replace(/^Watch (.+) Online$/i,'$1')
 const useSlug=slug&&!/^\d+$/.test(slug)&&key(slug)!==key(page)
 const detected=useSlug?decode(slug).replace(/[-_]/g,' '):page
 const name=override||detected
 const target=key(name)
 const ignore='aside,nav,footer,[role="complementary"],[rel~="sponsored"],[data-ad-slot],.ad,.ads,.advertisement,.sidebar,#sidebar,.related,.recommendations,.recent-posts'
 const list='.episode-list,#episode-list,.episodes,#episodes,.cat-eps,.episodelist,[data-episode-list]'
 let skipped=0
 const found=new Map()
 function classify(text){
  const t=text.replace(/[_-]/g,' ')
  const sub=/\b(?:english\s*)?sub(?:s|bed|titled|titles)?\b/i.test(t)
  const dub=/\b(?:english\s*)?dub(?:s|bed)?\b/i.test(t)
  return sub===dub?'Unclear':sub?'Sub':'Dub'
 }
 for(const a of document.querySelectorAll('a[href]')){
  const u=new URL(a.href,location.href)
  if(u.origin!==location.origin || u.pathname===location.pathname && u.search===location.search)continue
  const title=(a.innerText||a.title||'').trim().replace(/\s+/g,' ')
  const path=u.pathname.replace(/^\/(?:watch|episode|episodes|anime|cartoons?|series|show)\//i,'/')
  const label=words(title), route=words(path)
  const lm=label.match(marker), rm=route.match(marker)
  const m=lm||rm
  if(!m)continue
  const names=[lm&&key(label),rm&&key(route)].filter(Boolean)
  const container=a.closest?.(list)
  const scoped=container&&key(detected)===target&&document.querySelectorAll(list).length===1
  if(!target||a.closest?.(ignore)||names.some(n=>n!==target)||(!names.length&&!scoped)){
   skipped++
   continue
  }
  if(lm&&rm&&Number(lm[2]||lm[4])!==Number(rm[2]||rm[4])){skipped++;continue}
  u.hash=''
  const evidence=[title,a.title,a.getAttribute?.('aria-label'),u.pathname,...u.searchParams.values()].join(' ')
  const previous=found.get(u.href)
  const labels=previous?previous.labels+' '+evidence:evidence
  found.set(u.href,{labels,version:classify(labels),url:u.href,title:title||u.pathname,season:Number(m[1]||m[3]||rm?.[1]||rm?.[3]||1),episode:Number(m[2]||m[4])})
 }
 return {home:location.href,name,skipped,items:[...found.values()].sort((a,b)=>a.season-b.season||a.episode-b.episode)}
}
function media(expected){
 if(location.href!==expected)return null
 function read(doc){
  for(const el of doc.querySelectorAll('a[href],video,video source')){
   const src=el.href||el.currentSrc||el.src
   if(!src||!/^https?:\/\//i.test(src))continue
   const url=new URL(src)
   if(url.protocol!==location.protocol||url.username||url.password)continue
   const ext=url.pathname.match(/\.(mp4|webm|m4v|mkv)$/i)?.[1]?.toLowerCase()
   if(el.tagName==='A'&&!el.hasAttribute('download')&&!/download/i.test(el.innerText))continue
   if(ext)return {src,ext}
   if(el.tagName==='VIDEO'&&el.videoWidth&&el.canPlayType('video/mp4')&&!/\.m3u8|\.mpd/i.test(src))return {src,ext:'mp4'}
  }
  for(const frame of doc.querySelectorAll('iframe')){
   if(frame.contentDocument){const v=read(frame.contentDocument);if(v)return v}
  }
 }
 return read(document)||null
}
async function run(func,...args){
 const [r]=await chrome.scripting.executeScript({target:{tabId},func,args})
 return r.result
}
function visible(){
 const filter=$('version').value
 return rows.filter(r=>!filter||r.version===filter)
}
function refresh(){
 const shown=visible(), n=shown.filter(r=>r.check.checked).length
 const matching=new Set(shown)
 for(const r of rows)r.label.hidden=!matching.has(r)
 $('count').textContent=n+' / '+shown.length
 $('start').textContent='Download selected ('+n+')'
 for(const id of ['all','first','none'])$(id).disabled=busy||!shown.length
 $('start').disabled=busy||!n
 for(const id of ['scan','version','folder','show'])$(id).disabled=busy
 for(const r of rows)r.check.disabled=busy
 $('stop').disabled=!busy||stopRequested
}
async function scan(){
 busy=true;refresh()
 rows=[];$('list').replaceChildren();$('bar').value=0
 try{
  const data=await run(series,String($('show').value||'').trim())
  home=data.home
  $('show').placeholder=data.name||'Enter the exact series name'
  $('summary').textContent='Series • '+data.name+'  /  '+data.skipped+' links excluded'
  $('folder').value=clean(data.name)
  rows=data.items.map(item=>{
   const label=document.createElement('label'),check=document.createElement('input'),name=document.createElement('span'),state=document.createElement('output')
   check.type='checkbox';check.checked=true;check.onchange=refresh
   name.textContent=item.title;name.title=item.url
   const badge=document.createElement('small')
   badge.textContent=item.version
   label.append(check,badge,name,state);$('list').append(label)
   return {...item,check,state,label}
  })
  statusText(!rows.length?'No matching episodes. Check the series name and rescan.':visible().length?'Review the matching episodes before downloading.':'No matches for this version. Try All versions.')
 }catch{statusText('Open the extension again from the signed-in series tab.')}
 busy=false;refresh()
}
async function save(video,filename,row){
 const id=await chrome.downloads.download({url:video.src,filename,conflictAction:'uniquify',saveAs:false})
 while(true){
  const [d]=await chrome.downloads.search({id})
  if(!d||d.state==='interrupted')throw Error(d?.error||'Interrupted')
  if(d.mime&&!/^(video\/|application\/octet-stream)/i.test(d.mime)){
   if(d.state==='in_progress')await chrome.downloads.cancel(id).catch(()=>{})
   throw Error('Unexpected file type. Check Downloads.')
  }
  if(d.state==='complete')return
  row.state.textContent=(d.bytesReceived/1048576).toFixed(1)+' MB'
  await wait(700)
 }
}
async function start(){
 const folder=clean($('folder').value)
 if(!folder)return statusText('Enter a series folder name.')
 busy=true;stopRequested=false;refresh()
 const selected=visible().filter(r=>r.check.checked)
 $('bar').max=selected.length;$('bar').value=0
 let saved=0,failed=0,expected=home
 try{
  for(const row of selected){
   if(stopRequested)break
   if((await chrome.tabs.get(tabId)).url!==expected)throw Error('Original tab changed. Reopen from the series page.')
   statusText('Episode '+($('bar').value+1)+' of '+selected.length+' • '+row.title)
   row.state.textContent='Checking…'
   await chrome.tabs.update(tabId,{url:row.url})
   expected=row.url
   let video
   for(let i=0;i<24&&!video;i++){
    await wait(500)
    video=await run(media,expected).catch(()=>null)
   }
   try{
    if(!video)throw Error('No direct video found')
    const pad=n=>String(n).padStart(2,'0')
    await save(video,folder+'/Season '+pad(row.season)+'/S'+pad(row.season)+'E'+pad(row.episode)+' - '+(clean(row.title)||'Episode')+'.'+video.ext,row)
    saved++;row.check.checked=false;row.state.textContent='Saved'
   }catch(e){failed++;row.state.textContent=e.message}
   $('bar').value++
  }
  if((await chrome.tabs.get(tabId)).url===expected)await chrome.tabs.update(tabId,{url:home})
  statusText((stopRequested?'Stopped. ':'Finished. ')+saved+' saved • '+failed+' failed. Unsaved selections remain checked.')
 }catch(e){statusText(e.message)}
 finally{busy=false;refresh()}
}
$('version').onchange=()=>{
 refresh()
 statusText(visible().length?'Only checked episodes shown here will download.':'No matches. Try All versions or check the series page.')
}
$('show').oninput=()=>{
 rows=[];$('list').replaceChildren();$('summary').textContent=''
 statusText('Click Rescan to apply the series name.');refresh()
}
$('scan').onclick=scan
$('all').onclick=$('none').onclick=e=>{for(const r of visible())r.check.checked=e.target.id==='all';refresh()}
$('first').onclick=()=>{const shown=visible();for(const r of shown)r.check.checked=r===shown[0];refresh()}
$('start').onclick=start
$('stop').onclick=()=>{stopRequested=true;refresh()}
scan()
