<script setup>
import { computed,ref,watch,nextTick,onUpdated } from 'vue'
import { state,closeSettings,resetSettingKeys,askConfirm } from '../store.js'
import { SETTINGS_GROUPS,SECTIONS,FIELDS,ACTIONS,resolveSection,sectionResetKeys } from './definitions.js'
import { widgets } from '../widgets/index.js'
import SettingsSearch from './SettingsSearch.vue'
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
const entries=[...FIELDS,...ACTIONS,...widgets.flatMap(w=>[{key:'widget:'+w.type,label:w.label+'组件',section:'components',aliases:[w.desc,w.type]},...w.fields.map(f=>({key:'widget:'+w.type+':'+f.key,label:w.label+' · '+f.label,section:'components',aliases:[w.label,w.type,f.key]}))])]
const installGuide = (window.uptabConfig?.pluginUrl || '') + 'docs/extension-install.md'
const statusText=computed(()=>state.saveError||({pending:'更改已预览，等待保存',saving:'正在保存…',success:state.user?'已保存到账号':'已保存在此浏览器',unknown:'保存结果未知，请先核对',failed:'保存失败，请查看提示',auth_required:'登录已失效，请重新登录',forbidden:'没有保存权限'}[state.settingsStatus]||'请查看保存与恢复提示'))
watch(()=>state.settingsOpen,open=>{mobileDetail.value=false;selected.value=null;if(open)state.settingsSection=resolveSection(state.settingsSection)})
async function goto(id,field=null){state.settingsSection=resolveSection(id);mobileDetail.value=true;selected.value=field;await nextTick();await nextTick();decorate();const anchor=field?.key.startsWith('widget:')?field.key.split(':').slice(0,2).join(':'):field?.key;const node=anchor && body.value?.querySelector(`[data-setting-key="${anchor}"]`);if(node){node.classList.add('setting-highlight');node.scrollIntoView({block:'center',behavior:'smooth'});(node.querySelector('input,button,select')||node).focus({preventScroll:true})}else (field?body.value?.querySelector('.setting-focus'):heading.value)?.focus({preventScroll:true})}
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
<div v-if="state.settingsOpen" class="mask" @click.self="closeSettings"><div class="panel" v-dialog-focus="closeSettings" role="dialog" aria-modal="true" aria-label="设置" :data-mobile-detail="mobileDetail">
  <aside class="side"><header class="mobile-side-head"><strong>设置</strong><button aria-label="关闭设置" @click="closeSettings">✕</button></header>
    <SettingsSearch :entries="entries" @select="f=>goto(f.section,f)" />
    <nav class="side__nav ut-scroll" aria-label="设置分类"><section v-for="g in SETTINGS_GROUPS" :key="g.label"><h3>{{ g.label }}</h3><button v-for="item in g.sections" :key="item.id" type="button" class="side__item" :class="{'is-on':item.id===current.id}" :aria-current="item.id===current.id?'page':undefined" @click="goto(item.id)">{{ item.label }}</button></section></nav>
  </aside>
  <section class="body"><header class="body__head"><button class="mobile-back" type="button" @click="back">‹ 分类</button><h2 ref="heading" tabindex="-1">{{ current.label }}</h2><button class="body__close" type="button" aria-label="关闭设置" @click="closeSettings">✕</button></header>
    <div ref="body" class="body__scroll ut-scroll">
      <SettingField v-if="selected" :field="selected" :can-reset="selected.resettable" @reset="reset([selected.key])" />
      <component v-if="components[current.id]" :is="components[current.id]" />
      <div v-else class="help-settings"><h3 data-setting-key="help">熟悉你的导航</h3><p>收藏与合并导入、跨刷新草稿、备份恢复、拼音搜索、日历与番茄钟。</p><button @click="state.helpOpen=true">重新打开使用帮助</button><h3 data-setting-key="extension">Chrome / Edge 扩展</h3><p>安装独立扩展后，新标签页打开导航，工具栏收藏当前网页。收藏需要在导航页确认。</p><a :href="installGuide" target="_blank" rel="noopener">扩展安装说明</a></div>
    </div>
    <footer class="body__foot"><span role="status" :class="{'is-error':state.saveError}">{{ statusText }}</span><button v-if="sectionResetKeys(current.id).length" :disabled="state.saving" @click="reset(sectionResetKeys(current.id))">重置此页设置</button></footer>
  </section>
</div></div>
</template>
<style scoped>
.mask{position:fixed;inset:0;display:grid;place-items:center;padding:32px;background:var(--ut-scrim);backdrop-filter:blur(var(--ut-scrim-blur));z-index:60}.panel{display:grid;grid-template-columns:248px minmax(0,1fr);width:min(1040px,100%);height:min(780px,calc(100dvh - 64px));overflow:hidden;border:1px solid var(--ut-line);border-radius:24px;background:var(--ut-panel-solid);box-shadow:var(--ut-shadow-lg);color:var(--ut-ink)}.side{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--ut-line);background:var(--ut-bg-0)}.side__nav{flex:1;min-height:0;padding:0 12px 18px}.side__nav h3{margin:18px 12px 8px;font-size:11px;font-weight:600;letter-spacing:.1em;color:var(--ut-ink-dim)}.side__item{display:block;width:100%;padding:10px 12px;min-height:42px;border-radius:9px;text-align:left;color:var(--ut-ink-dim);font-size:13px;margin:2px 0}.side__item:hover{background:var(--ut-fill-3);color:var(--ut-ink)}.side__item.is-on{background:var(--ut-primary);color:#fff}.body{display:flex;flex-direction:column;min-width:0;min-height:0}.body__head{display:flex;align-items:center;gap:12px;justify-content:space-between;padding:20px 28px;border-bottom:1px solid var(--ut-line)}.body__head h2{flex:1;margin:0;font-size:19px;font-weight:600}.body__close{display:grid;place-items:center;width:40px;height:40px;border-radius:10px;color:var(--ut-ink-dim);background:var(--ut-fill)}.body__scroll{flex:1;min-height:0;padding:10px 28px 24px}.body__foot{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:14px 28px;border-top:1px solid var(--ut-line);font-size:12px;color:var(--ut-ink-dim)}.body__foot button,.help-settings button{padding:9px 12px;border-radius:9px;color:var(--ut-ink);background:var(--ut-fill);min-height:40px}.is-error{color:var(--ut-danger)}.help-settings h3{margin-top:24px;font-size:17px}.help-settings p{line-height:1.8;font-size:13px;color:var(--ut-ink-dim)}.help-settings a{display:inline-block;margin:14px 0;color:var(--ut-accent)}.mobile-side-head,.mobile-back{display:none}
:deep(.field){gap:16px;padding-block:15px}:deep(.field__label){line-height:1.6}:deep(input[type=range]){min-height:20px}:deep(.switch){flex-shrink:0}:deep(.setting-highlight){outline:2px solid var(--ut-accent);outline-offset:4px;border-radius:8px;background:var(--ut-accent-weak)}:deep(input:focus-visible),:deep(select:focus-visible),:deep(button:focus-visible){outline:2px solid var(--ut-accent);outline-offset:3px}
@media(max-width:700px){.mask{padding:12px}.panel{grid-template-columns:minmax(0,1fr);height:calc(100dvh - 24px);border-radius:16px}.panel[data-mobile-detail=true] .side{display:none}.panel[data-mobile-detail=false] .body{display:none}.side{border:0}.mobile-side-head{display:flex;align-items:center;justify-content:space-between;padding:18px}.mobile-side-head button,.mobile-back{padding:8px;min-height:44px;color:var(--ut-ink)}.mobile-back{display:block}.body__head{padding:12px 16px}.body__scroll{padding:8px 16px 24px}.body__foot{padding:12px 16px}.side__item{min-height:44px}.body__close{width:44px;height:44px}:deep(.field__label){flex-basis:110px}:deep(.field__ctl){flex-wrap:wrap}:deep(.field input[type=number]){max-width:70px}}
</style>
