import assert from 'node:assert/strict'
import { readFile,writeFile,mkdtemp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
const require=createRequire(new URL('../../frontend/package.json',import.meta.url)),{chromium}=require('playwright')
const fixture=JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH,'utf8')),site=process.env.UPTAB_TEST_SITE_URL
assert.match(site||'',/^http:\/\/uptab\.test:\d+$/)
const root=fileURLToPath(new URL('../../',import.meta.url)),report={date:'2026-10-30',checks:[],browsers:[],errors:[],permissionPrompt:'Native optional permission prompt not automated; an exact host grant is seeded through the test browser developerPrivate API, then the production options page is used.'}
const check=name=>{report.checks.push({name,status:'passed'});console.log('PASS '+name)}
function rate(){if(process.env.UPTAB_TEST_RESET_RATE_SCRIPT)execFileSync(process.env.UPTAB_TEST_PHP,[process.env.UPTAB_TEST_RESET_RATE_SCRIPT])}
async function ready(p){await p.locator('.tabs__item').first().waitFor()}
let context
async function clickPopup(cdp,base){
 const {targetInfos}=await cdp.send('Target.getTargets',{filter:[{}]}),target=targetInfos.find(t=>t.type==='page'&&t.url===base+'/popup.html')
 assert.ok(target,'Toolbar popup must exist')
 const {sessionId}=await cdp.send('Target.attachToTarget',{targetId:target.targetId,flatten:false})
 let resolve;const result=new Promise(r=>resolve=r)
 const handler=e=>{if(e.sessionId===sessionId){const data=JSON.parse(e.message);if(data.id===1)resolve(data)}}
 cdp.on('Target.receivedMessageFromTarget',handler)
 await cdp.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:"document.querySelector('#collect').click()",returnByValue:true}})})
 const value=await Promise.race([result,new Promise(r=>setTimeout(()=>r({}),2000))]);cdp.off('Target.receivedMessageFromTarget',handler);assert.ok(!value.result?.exceptionDetails);return value.result?.result?.value
}
try{
for(const [name,executablePath] of [['Chrome','C:/Program Files/Google/Chrome/Application/chrome.exe'],['Edge','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']]){
 rate();const profile=await mkdtemp(process.env.UPTAB_TEST_PROFILE_ROOT+'/extension-')
 context=await chromium.launchPersistentContext(profile,{executablePath,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--host-resolver-rules=MAP uptab.test 127.0.0.1','--no-proxy-server']});context.setDefaultTimeout(12000)
 context.on('page',p=>p.on('pageerror',e=>{report.errors.push(e.stack);console.log('PAGE ERROR '+e.stack)}))
 const cdp=await context.browser().newBrowserCDPSession(),{id:extensionId}=await cdp.send('Extensions.loadUnpacked',{path:root+'browser-extension'})
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),base='chrome-extension://'+extensionId
 report.browsers.push({name,version:context.browser().version()})
 const config=await context.newPage();await config.goto(base+'/newtab.html');assert.ok(await config.getByRole('button',{name:'配置导航地址'}).isVisible());check(name+': unpacked production manifest loads and unconfigured newtab offers settings')
 const manager=await context.newPage();await manager.goto('chrome://extensions');await manager.evaluate(async({id,origin})=>chrome.developerPrivate.addHostPermission(id,origin+'/*'),{id:extensionId,origin:site});await manager.close()
 const resolved=await context.newPage();await resolved.goto(fixture.pageUrl);await ready(resolved);const navigation=resolved.url();await resolved.close()
 await config.goto(base+'/options.html');await config.locator('#navigation').fill(navigation);await config.locator('#local').check();await config.locator('button').click();await config.getByRole('status').filter({hasText:'已保存'}).waitFor()
 const permissions=await worker.evaluate(()=>chrome.permissions.getAll());assert.deepEqual(permissions.origins,[site+'/*']);report.browsers.at(-1).permissions=permissions;check(name+': options save grants only the configured origin')
 const tab=await context.newPage();await tab.goto('chrome://newtab/');await tab.waitForURL(navigation);await ready(tab);check(name+': real newtab override redirects to configured navigation')
 for(const mode of ['pretty','query']){
  rate();await context.addInitScript(({mode,site})=>{if(location.origin===site)sessionStorage.setItem('uptab.restMode',mode)},{mode,site})
  if(mode==='query'){
    const login=await context.newPage();await login.goto(site+'/wp-login.php?redirect_to='+encodeURIComponent(fixture.pageUrl));await login.locator('#user_login').fill(fixture.login);await login.locator('#user_pass').fill(fixture.password);await login.locator('#wp-submit').click();await login.waitForURL(u=>!u.pathname.endsWith('wp-login.php'));await ready(login);await login.close()
  }
  const source=await context.newPage();await source.goto(site+'/_uptab_probe.html?collect='+name+'-'+mode+'-'+Date.now());await source.evaluate(mode=>document.title='收藏测试 '+mode,mode);await source.bringToFront()
  const infos=await cdp.send('Target.getTargets',{filter:[{type:'tab',exclude:false}]});const targetInfo=infos.targetInfos.find(t=>t.type==='tab'&&t.url===source.url())
  await cdp.send('Extensions.triggerAction',{id:extensionId,targetId:targetInfo.targetId});await source.waitForTimeout(300);const intentPromise=context.waitForEvent('page').catch(()=>null);const popupStatus=await clickPopup(cdp,base);const destination=await intentPromise;assert.ok(destination,'Toolbar result: '+popupStatus);await destination.waitForURL(u=>u.searchParams.has('uptab_collect'));await ready(destination);await destination.getByRole('dialog',{name:'扩展收藏确认'}).waitFor()
  const intentId=new URL(destination.url()).searchParams.get('uptab_collect');assert.match(intentId,/^[a-f0-9]{32}$/);assert.ok(!destination.url().includes(encodeURIComponent(source.url())));check(name+' '+mode+': toolbar passes only a random ID and prefill requires confirmation')
  const wrong=await context.newPage();await wrong.goto(navigation);await ready(wrong)
  const wrongId=await worker.evaluate(async url=>(await chrome.tabs.query({})).find(t=>t.url===url).id,wrong.url())
  const denied=await worker.evaluate(async({tabId,id})=>(await chrome.scripting.executeScript({target:{tabId},func:async id=>chrome.runtime.sendMessage({type:'claim',id}),args:[id]}))[0].result,{tabId:wrongId,id:intentId});assert.ok(denied.error);check(name+' '+mode+': a different tab on the same navigation cannot claim the intent');await wrong.close()
  const expired=await worker.evaluate(async id=>{const k='intent:'+id,row=(await chrome.storage.session.get(k))[k],expires=row.expires;row.expires=Date.now()-1;await chrome.storage.session.set({[k]:row});const result=(await chrome.scripting.executeScript({target:{tabId:row.tabId},func:async id=>chrome.runtime.sendMessage({type:'claim',id}),args:[id]}))[0].result;row.expires=expires;await chrome.storage.session.set({[k]:row});return result},intentId);assert.ok(expired.error);check(name+' '+mode+': expired intent cannot be read even from its bound tab')
  const otherOrigin=await context.newPage();await otherOrigin.goto(site.replace(':8898',':8899')+'/_uptab_probe.html');const blocked=await worker.evaluate(async url=>{const t=(await chrome.tabs.query({})).find(t=>t.url===url);try{await chrome.scripting.executeScript({target:{tabId:t.id},files:['collect-bridge.js']});return false}catch{return true}},otherOrigin.url());assert.equal(blocked,true);await otherOrigin.close();check(name+' '+mode+': nonconfigured origin has no bridge injection permission')
  const dlg=destination.getByRole('dialog',{name:'扩展收藏确认'});const targets=await dlg.locator('select option').evaluateAll(opts=>opts.map(o=>o.value));await dlg.locator('select').selectOption(mode==='pretty'?'library:0':targets.find(x=>x.startsWith('desktop:')))
  const counts=()=>destination.evaluate(async mode=>{if(mode==='pretty'){const d=JSON.parse(localStorage.getItem('uptab.guest.data'));return {items:d.items.length,userlib:d.userlib.length}}const get=async path=>(await fetch('/index.php?rest_route='+encodeURIComponent('/uptab/v1/'+path),{headers:{'X-WP-Nonce':window.uptabConfig.nonce}})).json();const [d,l]=await Promise.all([get('bootstrap'),get('userlib')]);return {items:d.items.length+d.dock.length,userlib:l.total}},mode)
  const before=await counts()
  await dlg.getByRole('button',{name:'预览收藏',exact:true}).click();await dlg.getByRole('button',{name:'确认保存',exact:true}).waitFor()
  if(mode==='query'){
   let dropped=false;await context.route('**/*',async r=>{const u=new URL(r.request().url());if(!dropped&&r.request().method()==='POST'&&(u.pathname.endsWith('/data/commit')||u.searchParams.get('rest_route')?.endsWith('/data/commit'))){dropped=true;const upstream=new URL(r.request().url());upstream.hostname='127.0.0.1';try{const response=await r.fetch({url:upstream.href,headers:{...await r.request().allHeaders(),host:new URL(r.request().url()).host}});assert.equal(response.status(),200)}catch{throw new Error('The isolated commit proxy failed')}await r.abort('failed')}else await r.continue()})
   await dlg.getByRole('button',{name:'确认保存',exact:true}).click();await dlg.getByRole('button',{name:'查询保存回执',exact:true}).waitFor();await context.unroute('**/*');await destination.reload();await ready(destination);await destination.getByRole('button',{name:'查询保存回执',exact:true}).click();await destination.getByRole('heading',{name:'收藏已确认',exact:true}).waitFor();check(name+' '+mode+': lost commit response survives refresh and receipt lookup avoids repeat creation')
  }else{await dlg.getByRole('button',{name:'确认保存',exact:true}).click();await destination.getByRole('heading',{name:'收藏已确认',exact:true}).waitFor()}
  const after=await counts();assert.equal(after[mode==='pretty'?'userlib':'items'],before[mode==='pretty'?'userlib':'items']+1);assert.equal(after[mode==='pretty'?'items':'userlib'],before[mode==='pretty'?'items':'userlib']);check(name+' '+mode+': '+(mode==='pretty'?'guest':'account')+' saves only to the selected location')
  await destination.close();await source.close()
 }
 await context.close();context=null
}
assert.deepEqual(report.errors,[])
}catch(e){report.failure=e.stack;throw e}finally{if(context)await context.close();await writeFile(process.env.UPTAB_TEST_REPORT_PATH||new URL('../../docs/extension-browser-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n')}
