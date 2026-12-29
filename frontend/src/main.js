import { dialogFocus } from './dialog/focus.js'
import { createApp } from 'vue'
import App from './App.vue'
import './styles.css'

/*
 * 兜一道防线：任何 <img> 都不许参与浏览器原生拖拽。
 *
 * CSS 的 -webkit-user-drag 只覆盖 Chrome / Edge，Firefox 不吃，
 * 所以这里再统一拦一次 dragstart。拖拽只由磁贴自己发起。
 */
document.addEventListener('dragstart', (event) => {
  const target = event.target

  if (target && target.tagName === 'IMG') {
    event.preventDefault()
  }
})

const mount = document.getElementById('uptab-app')

if (mount) {
  createApp(App).directive('dialog-focus', dialogFocus).mount(mount)
}
