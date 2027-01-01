<script setup>
import GuestMigration from '../transfer/GuestMigration.vue'
import { computed } from 'vue'
import { config as cfg } from '../api.js'
import { state } from '../store.js'

/**
 * 个人中心。
 *
 * 三件事：没登录时给「登录 / 注册」入口，登录了给「退出登录」，顺带把
 * 「本地这份数据」和「账号那份数据」的关系说清楚（免得登录后找不到东西）。
 *
 * 跳回哪一页：登录与登出都带上 `redirect_to=点按钮那一刻的地址`。
 * 后端注入的 `cfg.login` / `cfg.logout` 本来就带了 `get_permalink()`，这里再按
 * `location.href` 覆盖一次 —— 当前 URL 上的查询串之类的当前态也能一起带过去，
 * 回来还是这一页，不会掉到站点首页。
 *
 * 注册：WordPress 的注册开关（设置 → 常规）关着时 `wp_registration_url()` 仍然
 * 有地址，但点进去会被挡。所以按钮照用户要求显示，只是置灰 + 写明怎么开。
 */
const guest = computed(() => !!cfg.guest)
const user = computed(() => state.user || cfg.user || {})
const canRegister = computed(() => !!cfg.canRegister)

const pages = computed(() => state.pages.length)
const items = computed(() => state.items.length + state.dock.length)

/** 把 redirect_to 换成「此刻这一页」的地址。 */
function withRedirect(base) {
  if (!base) {
    return ''
  }

  try {
    const url = new URL(base, window.location.origin)
    url.searchParams.set('redirect_to', window.location.href)

    return url.toString()
  } catch (err) {
    return base
  }
}

const loginHref = computed(() => withRedirect(cfg.login))
const logoutHref = computed(() => withRedirect(cfg.logout))
const registerHref = computed(() => withRedirect(cfg.register))
</script>

<template>
  <div class="account">
    <template v-if="guest">
      <h3 class="group">游客模式</h3>

      <p class="tip">
        当前 {{ pages }} 个页签、{{ items }} 个书签保存在此浏览器。清除浏览器数据前，请先导出备份。
      </p>

      <p class="tip">
        登录后可跨设备使用账号数据。游客数据会保留在本机，你可以在个人中心预览并选择迁移。
      </p>

      <div class="acts">
        <a class="primary" :href="loginHref">登录</a>

        <a v-if="canRegister" class="ghost" :href="registerHref">注册</a>
        <span v-else aria-disabled="true" class="ghost is-off" title="本站暂未开放注册">注册</span>
      </div>

      <p v-if="!canRegister" class="tip is-far">
        本站暂未开放注册。如需账号，请联系管理员。
      </p>
    </template>

    <template v-else>
      <h3 class="group">已登录</h3>

      <p class="who">
        <span class="who__name">{{ user.name || '当前用户' }}</span>
        <span class="who__id">#{{ user.id }}</span>
      </p>

      <p class="tip">
        页签、书签、文件夹与外观设置都跟着这个账号走，换台设备登录也是同一份。
      </p>

      <div class="acts">
        <a class="ghost is-danger" :href="logoutHref">退出登录</a>
      </div>
      <GuestMigration />
    </template>
  </div>
</template>

<style scoped>
.account {
    padding: 4px 2px 24px;
  }

  .acts {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }



  .who {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0 0 14px;
  }

  .who__name {
    color: var(--ut-ink);
    font-size: 15px;
    font-weight: 600;
  }

  .who__id {
    color: var(--ut-ink-dim);
    font-size: 12px;
  }
</style>
