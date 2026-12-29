import { expect, test, vi } from 'vitest'
test('touch scrolling cancels a hold without reordering, long hold opens editing', async () => {
  const { dragStart, drag, setDropHandler, setTouchHoldHandler, consumeClick } = await import('../src/drag/useDrag.js')
  const drop = vi.fn(), hold = vi.fn()
  setDropHandler(drop); setTouchHoldHandler(hold)
  const tile = { id: -1, kind: 'bookmark' }
  dragStart(tile, 'grid', { button: 0, pointerType: 'touch', clientX: 10, clientY: 10 })
  window.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 10, clientY: 80, pointerType: 'touch' }))
  vi.advanceTimersByTime(600)
  expect(drag.active).toBe(false); expect(drop).not.toHaveBeenCalled(); expect(hold).not.toHaveBeenCalled()
  dragStart(tile, 'grid', { button: 0, pointerType: 'touch', clientX: 10, clientY: 10 })
  vi.advanceTimersByTime(600)
  expect(hold).toHaveBeenCalledWith(tile, 'grid', 10, 10)
  expect(consumeClick()).toBe(true)
  expect(drag.active).toBe(false)
})
