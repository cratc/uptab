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
      <h3 class="group">还没登录</h3>

      <p class="tip">
        现在是游客模式：这 {{ pages }} 个页签、{{ items }} 个书签只存在这个浏览器里，
        清掉浏览器数据就没了，也不会同步到别的设备。
      </p>

      <p class="tip">
        登录后看到的是账号自己的数据 —— 现在这份会原样留着，不会被带走。
        登录后可在个人中心主动预览迁移，选择合并或替换。
      </p>

      <div class="acts">
        <a class="primary" :href="loginHref">登录</a>

        <a v-if="canRegister" class="ghost" :href="registerHref">注册</a>
        <span v-else class="ghost is-off" title="本站暂未开放注册">注册</span>
      </div>

      <p v-if="!canRegister" class="tip is-far">
        本站还没开放注册。管理员在 WordPress 后台「设置 → 常规」里勾上
        「任何人都可以注册」，这里就会变成可点的按钮。
      </p>
    </template>

    <template v-else>
      <h3 class="group">已登录</h3>

      <p class="who">
        <span class="who__name">{{ user.name || '（没读到名字）' }}</span>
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

  .group {
    margin: 8px 0 10px;
    color: var(--ut-ink-dim);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.16em;
  }

  .tip {
    margin: 0 0 14px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1.7;
  }

  .tip.is-far {
    margin-top: 24px;
    padding-top: 18px;
    border-top: 1px solid var(--ut-line);
  }

  .acts {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .primary,
  .ghost {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 96px;
    padding: 9px 22px;
    border-radius: 999px;
    font-size: 13px;
    text-decoration: none;
    transition: background var(--ut-dur) var(--ut-ease), border-color var(--ut-dur) var(--ut-ease),
      color var(--ut-dur) var(--ut-ease);
  }

  .primary {
    background: var(--ut-primary);
    color: #fff;
  }

  .primary:hover {
    background: var(--ut-accent-press);
  }

  .ghost {
    border: 1px solid var(--ut-line);
    color: var(--ut-ink);
  }

  .ghost:hover {
    border-color: rgba(0, 132, 255, 0.5);
  }

  .ghost.is-off {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .ghost.is-danger {
    color: var(--ut-danger);
  }

  .ghost.is-danger:hover {
    border-color: var(--ut-danger);
    background: rgba(255, 59, 48, 0.06);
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
