<script setup>
import { openMenu } from '../store.js'
const props = defineProps({ type: String, id: Number })
function open(event) { const rect = event.currentTarget.getBoundingClientRect(); openMenu(props.type, props.id, rect.left, rect.bottom) }
</script>
<template><button class="touch-more" type="button" aria-label="更多操作" @pointerdown.stop @click.stop="open">⋯</button></template>
