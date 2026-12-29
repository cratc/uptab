<script setup>
defineProps({ field: Object, value: [String,Number,Boolean], canReset: Boolean })
defineEmits(['reset'])
</script>
<template><div v-if="field" class="setting-focus" :data-setting-focus="field.key" tabindex="-1"><div><small>已定位</small><strong>{{ field.label }}</strong><p>{{ field.help || '请在下方完成此操作。' }}</p></div><button v-if="canReset" type="button" @click="$emit('reset')">重置此项</button></div></template>
<style scoped>.setting-focus{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid var(--ut-accent);background:var(--ut-accent-weak);padding:16px;border-radius:14px;margin:14px 0}.setting-focus strong{display:block;margin:4px 0;font-size:15px}.setting-focus small,.setting-focus p{font-size:12px;color:var(--ut-ink-dim);margin:0}.setting-focus button{flex-shrink:0;padding:10px;border-radius:8px;color:var(--ut-ink);background:var(--ut-fill);min-height:44px}</style>
