<script setup>
import { computed,ref,watch,nextTick,onUpdated } from 'vue'
import { state,closeSettings,resetSettingKeys,askConfirm } from '../store.js'
import { SETTINGS_GROUPS,SECTIONS,SECTION_DESCRIPTIONS,FIELDS,ACTIONS,resolveSection,sectionResetKeys } from './definitions.js'
import { widgets } from '../widgets/index.js'
import SettingsSearch from './SettingsSearch.vue'
import SettingsIcon from './SettingsIcon.vue'
import './settings-controls.css'
import SettingField from './SettingField.vue'
import SearchSettings from './SearchSettings.vue'
import EngineSettings from './EngineSettings.vue'
import HotSettings from './HotSettings.vue'
import ClockSettings from './ClockSettings.vue'
import IconSettings from './IconSettings.vue'
import DockSettings from './DockSettings.vue'
import OtherSettings from './OtherSettings.vue'
import WallpaperSettings from './WallpaperSettings.vue'
import DataSettings from './DataSettings.vue'
import AccountSettings from './AccountSettings.vue'
import ComponentSettings from './ComponentSettings.vue'
const components={account:AccountSettings,data:DataSettings,icon:IconSettings,wallpaper:WallpaperSettings,dock:DockSettings,clock:ClockSettings,other:OtherSettings,search:SearchSettings,engine:EngineSettings,hot:HotSettings,components:ComponentSettings}
const mobileDetail=ref(false),selected=ref(null),body=ref(null),heading=ref(null)
const current=computed(()=>SECTIONS.find(s=>s.id===resolveSection(state.settingsSection)))
const currentGroup=computed(()=>SETTINGS_GROUPS.find(g=>g.sections.some(s=>s.id===current.value.id))?.label)
const entries=[...FIELDS,...ACTIONS,...widgets.flatMap(w=>[{key:'widget:'+w.type,label:w.label+'组件',section:'components',aliases:[w.desc,w.type]},...w.fields.map(f=>({key:'widget:'+w.type+':'+f.key,label:w.label+' · '+f.label,section:'components',aliases:[w.label,w.type,f.key]}))])]
const installGuide = (window.uptabConfig?.pluginUrl || '') + 'docs/extension-install.md'
const statusText=computed(()=>state.saveError||({pending:'更改已预览，等待保存',saving:'正在保存…',success:state.user?'已保存到账号':'已保存在此浏览器',unknown:'保存结果未知，请先核对',failed:'保存失败，请查看提示',auth_required:'登录已失效，请重新登录',forbidden:'没有保存权限'}[state.settingsStatus]||'请查看保存与恢复提示'))
watch(()=>state.settingsOpen,open=>{mobileDetail.value=false;selected.value=null;if(open)state.settingsSection=resolveSection(state.settingsSection)})
async function goto(id,field=null){state.settingsSection=resolveSection(id);mobileDetail.value=true;selected.value=field;await nextTick();await nextTick();decorate();const anchor=field?.key.startsWith('widget:')?field.key.split(':').slice(0,2).join(':'):field?.key;const node=anchor && body.value?.querySelector(`[data-setting-key="${anchor}"]`);if(node){node.classList.add('setting-highlight');node.scrollIntoView({block:'center',behavior:'smooth'});(node.querySelector('input,button,select')||node).focus({preventScroll:true})}else {if(body.value)body.value.scrollTop=0;(field?body.value?.querySelector('.setting-focus'):heading.value)?.focus({preventScroll:true})}}
function reset(keys){askConfirm({title:keys.length===1?'重置此项设置':'重置当前设置页',text:'恢复这些设置的默认值。书签、页签、笔记、个人图片及当前壁纸不会删除。',detail:'自定义引擎、壁纸分类和收藏保持原样。',okText:'重置设置',onOk:()=>resetSettingKeys(keys)})}
async function back(){mobileDetail.value=false;await nextTick();document.querySelector('.side__item.is-on')?.focus()}
function decorate(){
 if(!body.value)return
 for(const row of body.value.querySelectorAll('.field,.smooth')){
  const label=row.querySelector('.field__label,.smooth__text strong')?.textContent.trim()
  for(const control of row.querySelectorAll('input,select,button.switch'))if(label&&!control.getAttribute('aria-label'))control.setAttribute('aria-label',label)
  if(selected.value && row.dataset.settingKey===selected.value.key)row.classList.add('setting-highlight');else row.classList.remove('setting-highlight')
 }
}
onUpdated(decorate)
</script>
<template>
  <div v-if="state.settingsOpen" class="mask" @click.self="closeSettings">
    <div class="panel settings-panel" v-dialog-focus="closeSettings" role="dialog" aria-modal="true" aria-labelledby="settings-title" :data-mobile-detail="mobileDetail">
      <aside class="side">
        <header class="side__head">
          <div><span class="side__eyebrow">你的专属桌面</span><h1 id="settings-title">设置</h1></div>
          <button class="side__close" type="button" aria-label="关闭设置" @click="closeSettings">✕</button>
        </header>
        <SettingsSearch :entries="entries" @select="f=>goto(f.section,f)" />
        <nav class="side__nav ut-scroll" aria-label="设置分类">
          <section v-for="(g, index) in SETTINGS_GROUPS" :key="g.label" :aria-labelledby="'settings-group-'+index">
            <h3 :id="'settings-group-'+index">{{ g.label }}</h3>
            <button v-for="item in g.sections" :key="item.id" type="button" class="side__item" :class="{'is-on':item.id===current.id}" :aria-current="item.id===current.id?'page':undefined" @click="goto(item.id)">
              <SettingsIcon class="side__icon" :name="item.id" /><span>{{ item.label }}</span><span class="side__chevron" aria-hidden="true">›</span>
            </button>
          </section>
        </nav>
        <div class="side__note"><span aria-hidden="true">✧</span> 按你的习惯，慢慢调整</div>
      </aside>
      <section class="body" aria-labelledby="settings-section-title">
        <header class="body__head">
          <button class="mobile-back" type="button" @click="back">‹ 分类</button>
          <div class="body__heading"><span class="body__eyebrow">{{ currentGroup }}</span><h2 id="settings-section-title" ref="heading" tabindex="-1">{{ current.label }}</h2><p>{{ SECTION_DESCRIPTIONS[current.id] }}</p></div>
          <button class="body__close" type="button" aria-label="关闭设置" @click="closeSettings">✕</button>
        </header>
        <div ref="body" class="body__scroll ut-scroll">
          <SettingField v-if="selected" :field="selected" :can-reset="selected.resettable" @reset="reset([selected.key])" />
          <component v-if="components[current.id]" :is="components[current.id]" />
          <div v-else class="help-settings">
            <section class="help-card"><SettingsIcon name="help" /><div><h3 data-setting-key="help">熟悉你的导航</h3><p>了解书签导入、数据备份、拼音搜索，以及日历与番茄钟的使用方式。</p><button class="settings-button primary" type="button" @click="state.helpOpen=true">重新打开使用帮助</button></div></section>
            <section class="help-card"><SettingsIcon name="engine" /><div><h3 data-setting-key="extension">浏览器扩展</h3><p>为 Chrome 或 Edge 安装扩展，在新标签页打开导航，也能从工具栏收藏当前网页。</p><a class="settings-button" :href="installGuide" target="_blank" rel="noopener">查看安装说明 <span aria-hidden="true">↗</span></a></div></section>
          </div>
        </div>
        <footer class="body__foot">
          <span class="save-status" role="status" :data-status="state.settingsStatus" :class="{'is-error':state.saveError}"><span class="save-status__dot" aria-hidden="true" />{{ statusText }}</span>
          <button v-if="sectionResetKeys(current.id).length" class="settings-button reset-page" type="button" :disabled="state.saving" @click="reset(sectionResetKeys(current.id))">重置此页设置</button>
        </footer>
      </section>
    </div>
  </div>
</template>
<style scoped>
.mask { --settings-toolbar-height:0px; position:fixed; inset:0; top:var(--settings-toolbar-height); display:grid; place-items:center; padding:32px; background:var(--ut-scrim); backdrop-filter:blur(var(--ut-scrim-blur)); z-index:60; }
body.admin-bar .mask { --settings-toolbar-height:32px; }
.panel { display:grid; grid-template-columns:240px minmax(0,1fr); width:min(1080px,100%); height:min(840px,calc(100dvh - 64px - var(--settings-toolbar-height))); overflow:hidden; border:1px solid var(--ut-glass-line); border-radius:28px; background:var(--ut-glass-sheen),var(--ut-panel-glass); backdrop-filter:blur(36px) saturate(var(--ut-glass-saturate)); -webkit-backdrop-filter:blur(36px) saturate(var(--ut-glass-saturate)); box-shadow:var(--ut-glass-rim),var(--ut-shadow-lg); color:var(--ut-ink); font-size:14px; }
.side { display:flex; flex-direction:column; min-height:0; border-right:1px solid var(--ut-line); background:var(--ut-sidebar-glass); }
.side__head { display:flex; align-items:center; justify-content:space-between; padding:26px 24px 8px; }
.side__eyebrow,.body__eyebrow { display:block; color:var(--ut-ink-dim); font-size:11px; font-weight:500; letter-spacing:.06em; }
.side__head h1 { margin:6px 0 0; font-size:25px; line-height:1.25; font-weight:650; letter-spacing:-.04em; }
.side__nav { flex:1; min-height:0; padding:0 14px 16px; }
.side__nav section + section { margin-top:10px; padding-top:8px; border-top:1px solid var(--ut-line); }
.side__nav h3 { margin:12px 12px 6px; font-size:11px; font-weight:600; letter-spacing:.08em; color:var(--ut-ink-dim); }
.side__item { position:relative; display:flex; align-items:center; gap:11px; width:100%; padding:8px 12px; min-height:36px; border:1px solid transparent; border-radius:11px; text-align:left; color:var(--ut-ink-dim); font-size:13px; line-height:1.4; margin:1px 0; transition:background var(--ut-dur-fast),color var(--ut-dur-fast); }
.side__item:hover { background:var(--ut-fill-3); color:var(--ut-ink); }
.side__item.is-on { background:var(--ut-accent-weak); border-color:var(--ut-accent-line); color:var(--ut-accent); font-weight:600; }
.side__item.is-on::before { content:''; position:absolute; left:-7px; top:13px; bottom:13px; width:3px; border-radius:3px; background:var(--ut-accent); }
.side__icon { width:18px; height:18px; flex-shrink:0; }
.side__chevron { margin-left:auto; font-size:18px; line-height:1; }
.side__item:not(.is-on) .side__chevron { visibility:hidden; }
.side__note { display:flex; align-items:center; gap:8px; padding:16px 24px; border-top:1px solid var(--ut-line); color:var(--ut-ink-dim); font-size:11px; }
.side__note > span { font-size:18px; color:var(--ut-accent); }
.body { display:flex; flex-direction:column; min-width:0; min-height:0; }
.body__head { display:flex; align-items:flex-start; gap:16px; justify-content:space-between; padding:28px 34px 24px; border-bottom:1px solid var(--ut-line); }
.body__heading { flex:1; min-width:0; }
.body__head h2 { margin:7px 0 8px; font-size:24px; line-height:1.25; font-weight:650; letter-spacing:-.03em; }
.body__head h2:focus { outline:none; }
.body__heading p { margin:0; font-size:13px; color:var(--ut-ink-dim); line-height:1.65; }
.body__close,.side__close { display:grid; place-items:center; flex-shrink:0; width:34px; height:34px; border:1px solid var(--ut-line); border-radius:11px; color:var(--ut-ink-dim); background:var(--ut-glass); font-size:13px; }
.body__close:hover,.side__close:hover { background:var(--ut-fill); color:var(--ut-ink); }
.body__scroll { flex:1; min-height:0; padding:24px 34px 32px; overscroll-behavior:contain; }
.body__foot { display:flex; flex-wrap:wrap; gap:12px; align-items:center; justify-content:space-between; padding:14px 34px; border-top:1px solid var(--ut-line); background:var(--ut-glass-thin); font-size:12px; color:var(--ut-ink-dim); }
.save-status { display:flex; align-items:center; gap:8px; min-width:0; overflow-wrap:anywhere; }
.save-status__dot { flex-shrink:0; width:6px; height:6px; border-radius:50%; background:currentColor; opacity:.55; }
.save-status[data-status=success] .save-status__dot { background:var(--ut-accent); opacity:1; }
.save-status:is([data-status=pending],[data-status=saving]) .save-status__dot { animation:save-pulse 1.2s ease-in-out infinite; }
.is-error { color:var(--ut-danger); }
.body__foot .reset-page { min-height:34px; padding:6px 10px; font-size:12px; background:transparent; }
.help-settings { display:grid; gap:16px; }
.help-card { display:flex; gap:16px; padding:22px; border:1px solid var(--ut-line); border-radius:16px; background:var(--ut-glass-thin); }
.help-card > svg { width:24px; height:24px; flex-shrink:0; color:var(--ut-accent); }
.help-card h3 { margin:0; font-size:15px; }
.help-card p { margin:8px 0 16px; line-height:1.8; font-size:13px; color:var(--ut-ink-dim); }
.side__close,.mobile-back { display:none; }
:deep(.setting-highlight) { outline:2px solid var(--ut-accent); outline-offset:4px; border-radius:8px; background:var(--ut-accent-weak); }
:deep(:is(input,select,button,a,label.upload):focus-visible) { outline:2px solid var(--ut-accent); outline-offset:3px; }
@keyframes save-pulse { 50% { opacity:.25; } }
@media(max-width:900px) and (min-width:701px) { .panel { grid-template-columns:212px minmax(0,1fr); } .body__head { padding:24px; } .body__scroll { padding:20px 24px 28px; } .body__foot { padding:12px 24px; } }
@media(max-width:782px) { body.admin-bar .mask { --settings-toolbar-height:46px; } }
@media(max-width:700px) {
  .mask { padding:10px; }
  .panel { grid-template-columns:minmax(0,1fr); height:calc(100dvh - 20px - var(--settings-toolbar-height)); border-radius:22px; }
  .panel[data-mobile-detail=true] .side,.panel[data-mobile-detail=false] .body { display:none; }
  .side { border:0; }
  .side__head { padding:22px 24px 8px; }
  .side__close { display:grid; width:44px; height:44px; }
  .side__item { min-height:46px; }
  .side__item:not(.is-on) .side__chevron { visibility:visible; opacity:.45; }
  .side__note { padding:12px 24px; }
  .mobile-back { display:block; align-self:flex-start; padding:0 4px; min-height:44px; color:var(--ut-accent); font-size:13px; white-space:nowrap; }
  .body__head { padding:18px 16px; gap:10px; flex-wrap:wrap; }
  .body__heading { order:3; flex-basis:100%; padding:4px 4px 0; }
  .body__eyebrow { display:none; }
  .body__head h2 { font-size:23px; margin-top:0; }
  .body__close { width:44px; height:44px; }
  .body__scroll { padding:20px; }
  .body__foot { padding:12px 20px; }
  .save-status { flex:1 1 150px; font-size:11px; }
  .help-card { padding:16px; gap:12px; }
}
@media(prefers-reduced-motion:reduce) { .save-status__dot { animation:none!important; } .side__item { transition:none; } }
</style>
