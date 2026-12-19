chrome.action.onClicked.addListener(tab=>{
 chrome.windows.create({type:'popup',width:640,height:740,url:chrome.runtime.getURL('queue.html?tab='+tab.id)})
})
