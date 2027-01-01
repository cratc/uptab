<script setup>
defineProps({ name: String })
const paths = {
  icon: ['M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],
  wallpaper: ['M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z', 'm4 16 5-5 4 4 3-3 4 4', 'M15 8h.01'],
  dock: ['M5 14h14a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2Z', 'M7 17.5h.01M12 17.5h.01M17 17.5h.01M7 4h10M9 8h6'],
  clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M12 7v5l3 2'],
  other: ['M4 7h16M4 17h16M8 4v6M16 14v6'],
  search: ['M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z', 'm16 16 5 5'],
  engine: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18', 'M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z'],
  components: ['M4 4h7v7H4zM15 4h5v7h-5zM4 15h7v5H4zM15 15h5v5h-5z'],
  hot: ['M13 3c1 5-3 5-1 9 1-1 2-2 2-4 4 3 6 6 4 10a7 7 0 0 1-12-1c-2-5 3-7 2-11 2 1 2 3 2 4 2-2 3-4 3-7Z'],
  account: ['M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z', 'M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2'],
  data: ['M4 7V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2ZM5 7v14h14V7M9 11h6'],
  help: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M9.5 9a2.5 2.5 0 1 1 4.3 1.7c-1 .8-1.8 1.1-1.8 2.8M12 17h.01'],
}
</script>
<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path v-for="(path, i) in paths[name] || paths.other" :key="i" :d="path" />
  </svg>
</template>
