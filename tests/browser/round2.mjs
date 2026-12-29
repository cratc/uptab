import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
const require=createRequire(new URL('../../frontend/package.json',import.meta.url)),{chromium}=require('playwright')
const site=process.env.UPTAB_TEST_SITE_URL,fixture=JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH,'utf8'))
assert.match(site||'',/^http:\/\/uptab\.test:\d+$/)
const report={date:'2026-10-30',versions:fixture.versions,checks:[],errors:[],realMobileDevice:'not tested',userObservation:'User reported local website 502; PHP CGI restarted and HTTP 200 verified. User retested add/import, search, refresh draft recovery and full backup, and replied: 能打开，流程正常.'}
const browser=await chromium.launch({headless:true,args:['--host-resolver-rules=MAP uptab.test 127.0.0.1','--no-proxy-server']});report.versions.chromium=browser.version()
browser.on('disconnected',()=>console.log('Browser closed'))
const check=(name)=>{report.checks.push({name,status:'passed'});console.log('PASS '+name)}
const errors=[]
let activePage
async function ready(p){await p.locator('.tabs__item').first().waitFor();const skip=p.getByRole('button',{name:'跳过 / 关闭',exact:true});if(await skip.isVisible())await skip.click()}
async function login(p,account=fixture){await p.goto(site+'/wp-login.php?redirect_to='+encodeURIComponent(fixture.pageUrl));await p.locator('#user_login').fill(account.login);await p.locator('#user_pass').fill(account.password);await p.locator('#wp-submit').click();await p.waitForURL(u=>!u.pathname.endsWith('/wp-login.php'));await p.goto(fixture.pageUrl);await ready(p)}
async function context(mode,seen=true){const c=await browser.newContext({viewport:{width:1440,height:1000}});await c.route('**/*',r=>new URL(r.request().url()).origin===site?r.continue():r.abort());await c.addInitScript(({mode,ids,site,seen})=>{if(location.origin!==site)return;sessionStorage.setItem('uptab.restMode',mode);if(seen)for(const id of ['guest',...ids.map(id=>'user:'+id)])localStorage.setItem(`${location.origin}:${id}:onboarding:v1`,'seen')},{mode,ids:[fixture.userId,fixture.second.userId],site,seen});c.on('page',p=>p.on('pageerror',e=>{errors.push({url:p.url(),stack:e.stack});console.log('PAGE ERROR '+p.url()+' '+e.stack)}));return c}
async function rest(p,path,method='GET',body,revision,anonymous=false){return p.evaluate(async({path,method,body,revision,anonymous})=>{const query=sessionStorage.getItem('uptab.restMode')==='query',url=query?'/index.php?rest_route='+encodeURIComponent('/uptab/v1'+path):'/wp-json/uptab/v1'+path,headers={'Content-Type':'application/json'};if(!anonymous)headers['X-WP-Nonce']=window.uptabConfig.nonce;if(revision!==undefined){headers['X-Uptab-Revision']=String(revision);headers['X-Uptab-Operation']='browser-round2-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}const res=await fetch(url,{method,headers,body:body?JSON.stringify(body):undefined});return{status:res.status,data:await res.json()}},{path,method,body,revision,anonymous})}
async function dataPanel(p){await p.goto(fixture.pageUrl+'&uptab=dock');await ready(p);await p.locator('.panel .side__item').filter({hasText:'数据管理'}).click()}
const board=JSON.parse(await readFile(new URL('../../frontend/tests/fixtures/board.json',import.meta.url),'utf8'))
try{
 const welcome=await context('pretty',false),newUser=await welcome.newPage();activePage=newUser
 await newUser.goto(fixture.pageUrl);await ready(newUser)
 assert.equal(await newUser.getByRole('dialog',{name:'开始使用 uptab'}).count(),0)
 await newUser.reload();await ready(newUser)
 assert.equal(await newUser.getByRole('dialog',{name:'开始使用 uptab'}).count(),0);await welcome.close();check('Fresh guest opens desktop directly without first-run help, including after refresh')
 for(const mode of ['pretty','query']){
  const guest=await context(mode);guest.setDefaultTimeout(10000);const g=await guest.newPage();activePage=g;console.log('Start '+mode+' guest');await g.goto(fixture.pageUrl);await ready(g);await dataPanel(g)
  await g.locator('input[accept="application/json,.json"]').setInputFiles({name:'board.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(board))})
  await g.locator('.dlg').getByRole('button',{name:'导入',exact:true}).click();await g.locator('.toast').filter({hasText:'已导入'}).waitFor();console.log('Seeded guest')
  await g.locator('.panel .body__close').click();await g.locator('.note-card').first().click();await g.locator('textarea').fill('跨刷新草稿 '+mode)
  await g.waitForFunction(()=>new Promise(resolve=>{const r=indexedDB.open('uptab-nav');r.onerror=()=>resolve(false);r.onsuccess=()=>{const db=r.result,tx=db.transaction('drafts'),q=tx.objectStore('drafts').getAll();q.onsuccess=()=>{resolve(q.result.length>0);db.close()}}}));console.log('Draft persisted')
  await g.reload();await ready(g);await g.getByRole('button',{name:'恢复编辑',exact:true}).first().click();await g.locator('textarea').waitFor();assert.equal(await g.locator('textarea').inputValue(),'跨刷新草稿 '+mode)
  await g.locator('.pad__foot .primary').click();await g.waitForFunction(()=>!document.querySelector('.pad__hint')?.textContent.includes('有改动还没保存'));await g.locator('.pad__close').click();check(mode+': guest draft survives refresh and clears after confirmed save')
  await dataPanel(g);const download=await Promise.all([g.waitForEvent('download'),g.getByRole('button',{name:'导出完整 ZIP',exact:true}).click()]);const zip=await readFile(await download[0].path());assert.ok(zip.length>100)
  await g.locator('input[accept=".zip"]').setInputFiles({name:'full.zip',mimeType:'application/zip',buffer:zip});await g.getByRole('button',{name:'确认完整恢复',exact:true}).click();await g.locator('.restore-preview').waitFor({state:'hidden'});check(mode+': guest ZIP preview and complete restore')
  await g.locator('.panel .body__close').click();await g.getByRole('combobox',{name:'搜索',exact:true}).fill('2*(3+4)');assert.ok(await g.getByText('2*(3+4) = 14',{exact:true}).isVisible());await g.getByRole('combobox',{name:'搜索',exact:true}).press('Escape')
  const before=await g.evaluate(()=>localStorage.getItem('uptab.guest.data'));await g.locator('.minimal-control').hover();await g.getByRole('button',{name:'进入极简模式',exact:true}).click();await g.waitForFunction(()=>document.documentElement.dataset.uptabMinimal==='true');assert.equal(await g.locator('.grid').isVisible(),false);await g.locator('.minimal-control').hover();await g.getByRole('button',{name:'退出极简模式',exact:true}).click();await g.waitForFunction(()=>document.documentElement.dataset.uptabMinimal==='false');const after=await g.evaluate(()=>localStorage.getItem('uptab.guest.data'));assert.deepEqual(JSON.parse(before).items,JSON.parse(after).items);check(mode+': local calculator and corner minimal control retain layout')
  await guest.close()
  const account=await context(mode);account.setDefaultTimeout(10000);const a=await account.newPage();activePage=a;await login(a)
  const r=(await rest(a,'/sync/status')).data.revision
  const first=await rest(a,'/settings','POST',{icon_size:73},r);assert.equal(first.status,200)
  const second=await rest(a,'/settings','POST',{icon_size:92},r);assert.equal(second.status,409);assert.equal((await rest(a,'/bootstrap')).data.settings.icon_size,73);check(mode+': two clients detect same-revision conflict')
  await a.reload();await ready(a);await a.locator('.note-card').first().click();await a.locator('textarea').fill('冲突中保留 '+mode)
  const nr=(await rest(a,'/sync/status')).data.revision;assert.equal((await rest(a,'/settings','POST',{icon_size:74},nr)).status,200)
  await a.locator('.pad__foot .primary').click();await a.locator('.recovery').getByText('保存与恢复',{exact:true}).waitFor();assert.equal(await a.locator('textarea').inputValue(),'冲突中保留 '+mode);check(mode+': UI conflict keeps note draft')
  await a.locator('.pad__close').click();await a.getByRole('button',{name:'保留草稿并采用服务器版',exact:true}).click();await a.getByRole('button',{name:'保留两份',exact:true}).first().click();await a.waitForFunction(()=>!document.querySelector('.pad__hint')?.textContent.includes('有改动还没保存'));await a.locator('.pad__close').click()
  const image='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf9kAAAAASUVORK5CYII='
  const upload=await rest(a,'/media','POST',{title:'Round2 image',content:image});assert.equal(upload.status,200);const id=upload.data.item.id
  const bytes=await a.evaluate(async id=>{const r=await fetch('/wp-json/uptab/v1/media/'+id+'/content',{headers:{'X-WP-Nonce':window.uptabConfig.nonce}});return{status:r.status,type:r.headers.get('content-type'),size:(await r.arrayBuffer()).byteLength}},id);assert.equal(bytes.status,200);assert.equal(bytes.type,'image/png');assert.equal(bytes.size,Buffer.from(image,'base64').length)
  const other=await context(mode),b=await other.newPage();await login(b,fixture.second);assert.equal((await rest(b,'/media/'+id)).status,404);await other.clearCookies();assert.equal((await rest(b,'/media/'+id,'GET',undefined,undefined,true)).status,401);await other.close();check(mode+': personal media binary and other-user/anonymous isolation')
  const full=(await rest(a,'/data/backup')).data;assert.equal(full.schema,2);assert.ok(full.assets.length);assert.equal(full.assets[0].source_ref,undefined)
  for(const type of ['weather','calendar','pomodoro']){const data=(await rest(a,'/bootstrap')).data;assert.equal((await rest(a,'/items','POST',{page_id:data.pages[0].id,kind:'widget',title:type,w:2,h:2,payload:{widget_type:type,config:{}}})).status,200)}
  await a.reload();await ready(a);assert.ok(await a.getByText('番茄钟 · 专注',{exact:true}).count());await a.getByRole('button',{name:'开始',exact:true}).first().click();await a.waitForTimeout(1100);await a.reload();await ready(a);assert.ok(await a.getByRole('button',{name:'暂停',exact:true}).count());check(mode+': new components and timer survive refresh')
  await a.getByRole('button',{name:'暂停',exact:true}).first().click()
  await a.getByText('番茄钟 · 专注',{exact:true}).first().locator('..').getByRole('button',{name:'开始',exact:true}).waitFor()
  const paused=await a.getByText('番茄钟 · 专注',{exact:true}).first().locator('..').locator('b').innerText();await a.waitForTimeout(1200)
  assert.equal(await a.getByText('番茄钟 · 专注',{exact:true}).first().locator('..').locator('b').innerText(),paused)
  const expire=await a.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('uptab-nav');r.onsuccess=()=>{const db=r.result,tx=db.transaction('timers','readwrite'),st=tx.objectStore('timers'),q=st.getAll();q.onsuccess=()=>{for(const row of q.result){row.running=true;row.remaining=0;row.deadline=Date.now()-1000;row.records=[];st.put(row)}};tx.oncomplete=()=>{db.close();resolve(true)}}}));assert.equal(expire,true)
  const twin=await account.newPage();await twin.goto(fixture.pageUrl);await ready(twin);await a.waitForTimeout(1600)
  const records=await a.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('uptab-nav');r.onsuccess=()=>{const db=r.result,tx=db.transaction('timers'),q=tx.objectStore('timers').getAll();q.onsuccess=()=>{resolve(q.result.map(t=>t.records.length));db.close()}}}));assert.ok(records.length);assert.ok(records.every(n=>n===1));await twin.close();check(mode+': paused timer freezes and two tabs produce one completion record')
  await dataPanel(a);await a.getByRole('button',{name:'导出完整 ZIP',exact:true}).click();check(mode+': account full backup UI')
  for(const width of [390,768,1366,1440]){await a.setViewportSize({width,height:900});await a.screenshot({path:fileURLToPath(new URL(`../../docs/round2-${mode}-${width}.png`,import.meta.url))});assert.ok(await a.locator('input[accept=".zip"]').count());assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);check(mode+': data controls fit '+width+'px')}
  await account.close()
 }
 assert.deepEqual(errors,[]);check('No uncaught browser errors')
}catch(e){report.errors.push(e.stack);if(activePage&&!activePage.isClosed()){report.failureState=await activePage.evaluate(()=>({url:location.href,theme:document.documentElement.dataset.uptabTheme,minimal:document.documentElement.dataset.uptabMinimal,controls:document.querySelector('.wall__top')?.textContent,recovery:document.querySelector('.recovery')?.innerText,settings:JSON.parse(localStorage.getItem('uptab.guest.data')||'{}').settings}));await activePage.screenshot({path:fileURLToPath(new URL('../../docs/round2-failure.png',import.meta.url))})}throw e}finally{await browser.close();await writeFile(new URL('../../docs/round2-browser-results.json',import.meta.url),JSON.stringify(report,null,2))}
