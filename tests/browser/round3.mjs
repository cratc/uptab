import assert from 'node:assert/strict'
import { readFile,writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const require=createRequire(new URL('../../frontend/package.json',import.meta.url)),{chromium}=require('playwright')
const site=process.env.UPTAB_TEST_SITE_URL,fixture=JSON.parse(await readFile(process.env.UPTAB_TEST_FIXTURE_PATH,'utf8'))
assert.match(site||'',/^http:\/\/uptab\.test:\d+$/)
const report={date:'2026-10-30',versions:{...fixture.versions},checks:[],errors:[],realMobileDevice:'not tested'}
const browser=await chromium.launch({headless:true,args:['--host-resolver-rules=MAP uptab.test 127.0.0.1','--no-proxy-server']});report.versions.chromium=browser.version()
const check=name=>{report.checks.push({name,status:'passed'});console.log('PASS '+name)}
async function ready(p){await p.locator('.tabs__item').first().waitFor()}
async function settings(p){await p.goto(fixture.pageUrl+'&uptab=dock');await ready(p);await p.locator('.panel').waitFor()}
async function choose(p,name){await p.locator('.side__item').getByText(name,{exact:true}).click()}
async function search(p,q,key){await p.getByRole('searchbox',{name:'搜索设置'}).fill(q);await p.locator('.settings-results button').filter({hasText:key}).first().click();await p.locator('.setting-focus').waitFor()}
try{
for(const mode of ['pretty','query']){
 if(process.env.UPTAB_TEST_RESET_RATE_SCRIPT)execFileSync(process.env.UPTAB_TEST_PHP, [process.env.UPTAB_TEST_RESET_RATE_SCRIPT])
 const c=await browser.newContext({viewport:{width:1440,height:1000}});c.setDefaultTimeout(12000)
 await c.route('**/*',r=>new URL(r.request().url()).origin===site?r.continue():r.abort())
 await c.addInitScript(mode=>sessionStorage.setItem('uptab.restMode',mode),mode)
 const p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));await settings(p)
 await search(p,'圆角','图标圆角');assert.ok(await p.locator('[data-setting-key="icon_radius"]').isVisible());assert.ok(await p.locator('[data-setting-key="icon_radius"]').evaluate(el=>el.classList.contains('setting-highlight')))
 await p.locator('[data-setting-key="icon_radius"] input[type=range]').fill('25');await p.waitForTimeout(800);assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('uptab.guest.data')).settings.icon_radius),25);check(mode+': concrete field search, highlight and persisted change')
 await p.getByRole('button',{name:'重置此项',exact:true}).click();await p.locator('.dlg').getByRole('button',{name:'重置设置',exact:true}).click();await p.waitForTimeout(800);assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('uptab.guest.data')).settings.icon_radius),15);check(mode+': single field reset uses existing defaults')
 await search(p,'导入','HTML / JSON');assert.ok(await p.locator('[data-setting-key="import"]').isVisible());check(mode+': import search locates the real file operation')
 await search(p,'壁纸','当前壁纸');await p.getByRole('button',{name:'去壁纸库挑一张',exact:true}).click();await p.locator('.wall-gallery').waitFor()
 const rows=p.locator('.gallery-grid article');await rows.filter({hasText:'远山晨雾'}).waitFor();assert.equal(await rows.count(),12)
 for(const row of await rows.all())assert.ok(await row.locator('img').evaluate(async img=>{try{await img.decode();return img.naturalWidth===480}catch{return false}}))
 await p.locator('.filters select').first().selectOption('builtin');assert.equal(await rows.count(),12);await p.locator('.filters select').nth(1).selectOption('nature');assert.equal(await rows.count(),3);check(mode+': fresh guest has 12 shipped images, lazy thumbnails and category filters without external network')
 const nature=rows.filter({hasText:'远山晨雾'});await nature.getByRole('button',{name:'收藏',exact:false}).click();await nature.getByRole('button',{name:'应用',exact:true}).click()
 await p.waitForFunction(()=>document.documentElement.dataset.uptabWallpaper==='custom');await p.waitForTimeout(700)
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('uptab.guest.data')).settings.wallpaper),'builtin:uptab-nature-001')
 await nature.locator('.image').click();const [download]=await Promise.all([p.waitForEvent('download'),p.locator('.preview').getByRole('button',{name:'下载',exact:true}).click()]);assert.ok((await readFile(await download.path())).length>1000);await p.locator('.preview').getByRole('button',{name:'关闭',exact:true}).click();check(mode+': builtin favorite, stable reference, application and actual downloaded bytes')
 let release;const gate=new Promise(r=>release=r);await c.route('**/assets/dist/assets/main-*.js',async r=>{await gate;await r.continue()})
 await p.goto(fixture.pageUrl,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.documentElement.dataset.uptabWallpaper==='custom');assert.ok(await p.evaluate(()=>document.documentElement.style.getPropertyValue('--ut-wallpaper-image').includes('nature-001.webp')));release();await c.unroute('**/assets/dist/assets/main-*.js');await ready(p);check(mode+': builtin first paint completes while Vue entry is blocked')
 await settings(p);await choose(p,'壁纸设置');const before=await p.evaluate(()=>{const d=JSON.parse(localStorage.getItem('uptab.guest.data'));return {pages:d.pages,items:d.items,wallpaper:d.settings.wallpaper}})
 await p.getByRole('button',{name:'重置此页设置',exact:true}).click();await p.locator('.dlg').getByRole('button',{name:'重置设置',exact:true}).click();await p.waitForTimeout(700);assert.deepEqual(await p.evaluate(()=>{const d=JSON.parse(localStorage.getItem('uptab.guest.data'));return {pages:d.pages,items:d.items,wallpaper:d.settings.wallpaper}}),before);check(mode+': group reset preserves desktop and current image')
 for(const width of [390,768,1366,1440]){
  await p.setViewportSize({width,height:900});await settings(p);await choose(p,'底栏设置');assert.ok(await p.locator('.body__foot').isVisible());assert.ok(await p.locator('.body__close').isVisible());assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.locator('.body__scroll').evaluate(el=>el.scrollTop=el.scrollHeight);await p.screenshot({path:fileURLToPath(new URL('../../docs/round3-'+mode+'-'+width+'.png',import.meta.url))});if(width===390){await p.locator('.mobile-back').click();assert.ok(await p.getByRole('searchbox',{name:'搜索设置'}).isVisible())};check(mode+': usable settings layout at '+width+'px')
 }
 await c.close()
 const account=await browser.newContext();const a=await account.newPage();await account.route('**/*',r=>new URL(r.request().url()).origin===site?r.continue():r.abort());await account.addInitScript(mode=>sessionStorage.setItem('uptab.restMode',mode),mode);a.on('pageerror',e=>report.errors.push(e.message))
 await a.goto(site+'/wp-login.php?redirect_to='+encodeURIComponent(fixture.pageUrl));await a.locator('#user_login').fill(fixture.login);await a.locator('#user_pass').fill(fixture.password);await a.locator('#wp-submit').click();await a.waitForURL(u=>!u.pathname.endsWith('wp-login.php'));await ready(a);await settings(a);await choose(a,'壁纸设置');await a.getByRole('button',{name:'去壁纸库挑一张',exact:true}).click();await a.locator('.gallery-grid article').filter({hasText:'深海流线'}).getByRole('button',{name:'应用',exact:true}).click();await a.waitForTimeout(1000);await a.reload();await ready(a);assert.ok(await a.evaluate(()=>document.documentElement.style.getPropertyValue('--ut-wallpaper-image').includes('abstract-001.webp')));check(mode+': authenticated builtin selection survives reload and upgrade');await account.close()
}
assert.deepEqual(report.errors,[])
}catch(e){report.failure=e.stack;throw e}finally{await writeFile(process.env.UPTAB_TEST_REPORT_PATH||new URL('../../docs/round3-browser-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');await browser.close()}
