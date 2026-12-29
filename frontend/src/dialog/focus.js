/** Dialog focus returns to its trigger. Visible controls remain reachable with Tab. */
export const dialogFocus = {
  mounted(el, binding) {
    const previous = document.activeElement
    const controls = () => [...el.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')].filter((one) => one.getClientRects().length)
    el.tabIndex = -1
    requestAnimationFrame(() => { if (el.isConnected) (controls()[0] || el).focus() })
    const handler = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); binding.value?.(); return }
      if (event.key !== 'Tab') return
      const items = controls(), first = items[0], last = items.at(-1)
      if (!first) { event.preventDefault(); el.focus() }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === el)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    el.addEventListener('keydown', handler)
    el._dialogCleanup = () => { el.removeEventListener('keydown', handler); if (previous?.isConnected) previous.focus() }
  },
  unmounted(el) { el._dialogCleanup?.() },
}
