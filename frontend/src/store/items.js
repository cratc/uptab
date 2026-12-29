/** 磁贴与文件夹、拖拽、删除快照和撤销；笔记关联通过显式接口维护。 */
import { computed } from 'vue'
import { reorderFree } from '../grid/freelayout.js'

export function createItemsStore({ runtime, state, clearFailure, say, queueRetry, touchNotes, forgetNoteJob, closeNoteWindow, closeMenu, itemById }) {
  /* ---------- 极光市场：添加与删除 ---------- */

  async function addLibrarySite(site) {
    return createItem(
      {
        source: 'library',
        kind: 'bookmark',
        site_id: Number(site.site_id),
        page_id: targetPageId(),

        /*
         * 把仓库那一条的内容一并带上。
         *
         * 登录态：后端拿到 site_id 后会自己再查一遍主题数据，并用查到的覆盖这里
         *        （见 Store::add_item 的 library 分支），所以传了不影响，只是省一次回读。
         * 游客态：本地没有主题数据可查，这几个字段就是全部内容 —— 不传的话
         *        加出来的就是一条空白磁贴（标题、链接、图标全空）。
         */
        title: site.title,
        url: site.url,
        icon: site.icon,
        payload: { desc: site.desc },
      },
      site.title
    )
  }

  async function addPrivateSite(form) {
    return createItem(
      {
        source: 'private',
        kind: 'bookmark',
        title: form.title,
        url: form.url,
        icon: form.icon,
        page_id: targetPageId(),
        payload: {
          mode: form.mode,
          glyph: form.glyph,
          color: form.color,
          margin: form.margin,
          desc: form.desc,
        },
      },
      form.title
    )
  }

  async function createItem(payload, label) {
    if (state.busy) {
      return false
    }

    state.busy = true

    try {
      const res = await runtime.api.createItem(payload)
      if (res && res.item) {
        state.items.push(res.item)
      }
      clearFailure('createItem:' + JSON.stringify(payload))
      say(`已添加「${(res && res.item && res.item.title) || label || '书签'}」`)

      return true
    } catch (err) {
      say(err.message || '没加上，请再试一次')
      queueRetry('添加书签', () => createItem(payload, label), err, { replay: 'create', key: 'createItem:' + JSON.stringify(payload) })

      return false
    } finally {
      state.busy = false
    }
  }

  /**
   * 删一枚。删之前把整行留在 lastRemoved 里，撤销时发给后端复原。
   */
  async function removeItem(item) {
    return deleteItems(item ? [item] : [])
  }

  /**
   * 批量删。一个批次只留一条撤销记录，删文件夹带出来的子书签也在里面。
   */
  async function deleteItems(list) {
    const unique = new Map((list || []).filter(Boolean).map((item) => [Number(item.id), item]))
    const target = [...unique.values()].filter((item) => !unique.has(Number(item.parent_id)))

    if (!target.length || state.busy) {
      return false
    }

    const batch = {
      id: `${Date.now()}-${Math.random()}`,
      pending: target.map((item) => Number(item.id)),
      snapshots: {}, rows: [], notes: [],
      source: runtime.api, userId: Number(state.user && state.user.id) || 0,
      label: target.length > 1 ? `${target.length} 项` : (target[0].title || '书签'),
    }
    batch.run = () => continueDelete(batch)
    batch.undoRun = () => restoreBatch(batch)
    return batch.run()
  }

  function publishUndo(batch) {
    if (!batch.rows.length) return
    const ids = new Set(batch.rows.map((row) => Number(row.id)))
    const roots = batch.rows.filter((row) => !ids.has(Number(row.parent_id)))
    batch.label = roots.length > 1 ? `${roots.length} 项` : (roots[0]?.title || '书签')
    state.lastRemoved = { ...batch }
  }

  function batchBelongsHere(batch) {
    return batch.source === runtime.api && batch.userId === (Number(state.user && state.user.id) || 0)
  }

  async function continueDelete(batch) {
    if (state.busy || !batchBelongsHere(batch)) return false
    // 恢复响应未确认时保留原请求与快照，先核对结果再把后续删除加入批次。
    if (batch.restoreKey && batch.rows.length) {
      if (!(await restoreBatch(batch)) || state.busy || !batchBelongsHere(batch)) return false
    }
    state.busy = true

    try {
      // 全批删除前取快照，避免先删一项后的重新排序污染后续快照。
      for (const id of batch.pending) {
        if (!batch.snapshots[id]) {
          const snapshot = await batch.source.itemSnapshot(id)
          if (!snapshot || !Array.isArray(snapshot.items) || !snapshot.items.some((one) => Number(one.id) === id) || !Array.isArray(snapshot.notes)) {
            throw new Error('没能完整读取删除快照，尚未删除')
          }
          batch.snapshots[id] = JSON.parse(JSON.stringify(snapshot))
        }
      }
      while (batch.pending.length) {
        const id = batch.pending[0]
        let res
        try {
          res = await batch.source.deleteItem(id)
        } catch (err) {
          // 已有可靠快照时，这个明确的业务 404 证明上次删除已落地。
          // 普通网络错误或 nginx 的 404 不能当作删除成功。
          if (err.code !== 'uptab_item_missing') throw err
          res = { removed: batch.snapshots[id].items.map((one) => one.id) }
        }
        const snapshot = res?.snapshot || batch.snapshots[id]
        const ids = new Set((res?.removed || snapshot.items.map((one) => one.id)).map(Number))
        if (!ids.has(id)) throw new Error('删除结果未确认，请重试')
        snapshot.items.forEach((row) => {
          if (ids.has(Number(row.id)) && !batch.rows.some((one) => Number(one.id) === Number(row.id))) {
            const original = batch.snapshots[id].items.find((one) => Number(one.id) === Number(row.id))
            batch.rows.push(JSON.parse(JSON.stringify({ ...row, sort_order: original?.sort_order ?? row.sort_order })))
          }
        })
        snapshot.notes.forEach((note) => {
          if (ids.has(Number(note.item_id)) && !batch.notes.some((one) => Number(one.id) === Number(note.id))) {
            batch.notes.push({ ...note })
          }
        })

        ;(res?.items || []).forEach(upsertItem)
        state.items = state.items.filter((one) => !ids.has(Number(one.id)))
        state.dock = state.dock.filter((one) => !ids.has(Number(one.id)))
        ids.forEach((removedId) => {
          touchNotes(removedId)
          for (const note of state.notesByItem[removedId] || []) {
            forgetNoteJob(note.id)
            delete state.noteDrafts[note.id]
            delete state.noteSaves[note.id]
            clearFailure('note:' + note.id)
          }
          delete state.notesByItem[removedId]
        })
        if (ids.has(Number(state.noteWindow.itemId))) closeNoteWindow()
        batch.pending = batch.pending.filter((pendingId) => !ids.has(pendingId))
        batch.restoreKey = ''
        publishUndo(batch)
        closeIfGone()
      }

      state.failures = state.failures.filter((one) => one.run !== batch.run)
      say(`已删除「${batch.label}」`)
      return true
    } catch (err) {
      say(err.message || '没删掉，请再试一次')
      queueRetry('删除书签', batch.run, err, { outcome: batch.rows.length && batch.pending.length ? 'partial' : undefined })
      return false
    } finally {
      state.busy = false
    }
  }

  /** 撤销最近一次删除。Ctrl+Z 与撤销条都走这里。 */
  async function undoLast() {
    if (!state.lastRemoved || state.busy) {
      return false
    }

    return state.lastRemoved.undoRun()
  }

  async function restoreBatch(batch) {
    if (state.busy || !batchBelongsHere(batch)) return false
    if (!batch.rows.length) return true
    state.busy = true

    try {
      batch.restoreKey ||= `restore-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
      const res = await batch.source.restoreItems({ items: batch.rows, notes: batch.notes, request_id: batch.restoreKey })
      const items = Array.isArray(res?.items) ? res.items : []
      const notes = Array.isArray(res?.notes) ? res.notes : []
      const map = res?.restored || {}
      const completed = new Set(batch.rows.filter((row) => {
        const newId = Number(map[row.id])
        const expected = batch.notes.filter((note) => Number(note.item_id) === Number(row.id)).length
        return newId && items.some((item) => Number(item.id) === newId) &&
          notes.filter((note) => Number(note.item_id) === newId).length >= expected
      }).map((row) => Number(row.id)))
      items.forEach(upsertItem)
      completed.forEach((oldId) => {
        const newId = Number(map[oldId])
        state.notesByItem[newId] = notes.filter((note) => Number(note.item_id) === newId)
      })
      batch.rows = batch.rows.filter((row) => !completed.has(Number(row.id)))
        .map((row) => ({ ...row, parent_id: map[row.parent_id] || row.parent_id }))
      batch.notes = batch.notes.filter((note) => !completed.has(Number(note.item_id)))
      if (batch.rows.length) {
        if (completed.size) batch.restoreKey = ''
        publishUndo(batch)
        throw new Error(completed.size ? '部分内容已恢复，其余仍可重试' : '恢复未完成，撤销记录已保留')
      }
      batch.restoreKey = ''
      if (state.lastRemoved?.id === batch.id) state.lastRemoved = null
      state.failures = state.failures.filter((one) => one.run !== batch.undoRun)
      say(`已恢复「${batch.label}」`)

      return true
    } catch (err) {
      say(err.message || '没能恢复')
      queueRetry('恢复删除', batch.undoRun, err)

      return false
    } finally {
      state.busy = false
    }
  }

  function dismissUndo() {
    state.lastRemoved = null
  }

  /* ---------- 勾选态（批量删除） ---------- */

  function enterSelection() {
    state.selecting = true
    state.selected = []
    closeMenu()
  }

  function exitSelection() {
    state.selecting = false
    state.selected = []
  }

  function toggleSelect(id) {
    const wanted = Number(id)

    state.selected = state.selected.includes(wanted)
      ? state.selected.filter((one) => one !== wanted)
      : state.selected.concat(wanted)
  }

  async function commitSelection() {
    const list = selectedItems.value

    if (!list.length) {
      say('还没有选中')

      return false
    }

    const done = await deleteItems(list)

    if (done) {
      exitSelection()
    }

    return done
  }

  const selectedItems = computed(() => {
    const wanted = new Set(state.selected.map(Number))

    return state.items.filter((one) => wanted.has(Number(one.id)))
  })

  /* ---------- 磁贴：尺寸与编辑 ---------- */

  async function updateItemSize(item, w, h) {
    if (!item || state.busy) {
      return false
    }

    const snapshot = { items: state.items.slice(), dock: state.dock.slice() }
    const patch = { w: Number(w) || 1, h: Number(h) || 1 }

    patchLocal(item.id, patch)
    state.busy = true

    try {
      const res = await runtime.api.updateItem(item.id, patch)
      applyPatch(res)
      clearFailure('itemSize:' + item.id)

      return true
    } catch (err) {
      state.items = snapshot.items
      state.dock = snapshot.dock
      say(err.message || '没能改大小，已退回')
      queueRetry('修改大小', () => updateItemSize(item, w, h), err, { key: 'itemSize:' + item.id })

      return false
    } finally {
      state.busy = false
    }
  }

  function openEditor(id) {
    state.editingId = Number(id) || 0
  }

  function closeEditor() {
    state.editingId = 0
  }

  /**
   * 保存编辑。
   *
   * 不论来源都存同一套字段：从共享库加来的那条在添加时就复制了一份自己的副本，
   * 跟主题两不相干，改它不碰主题。
   */
  async function saveItemEdit(item, form) {
    if (!item || state.busy) {
      return false
    }

    const payload = {
      w: Number(form.w) || Number(item.w) || 1,
      h: Number(form.h) || Number(item.h) || 1,
      title: String(form.title || '').trim(),
      url: String(form.url || '').trim(),
      icon: form.icon || '',
      payload: {
        mode: form.mode,
        glyph: form.glyph,
        color: form.color,
        margin: form.margin,
        desc: form.desc,
      },
    }

    state.busy = true

    try {
      const res = await runtime.api.updateItem(item.id, payload)
      applyPatch(res)
      clearFailure('itemEdit:' + item.id)
      state.editingId = 0
      say('已保存')

      return true
    } catch (err) {
      say(err.message || '没能保存')
      const retryForm = { ...form }
      queueRetry('保存书签', () => saveItemEdit(item, retryForm), err, { key: 'itemEdit:' + item.id })

      return false
    } finally {
      state.busy = false
    }
  }

  function patchLocal(id, patch) {
    const wanted = Number(id)

    state.items = state.items.map((one) => (Number(one.id) === wanted ? { ...one, ...patch } : one))
    state.dock = state.dock.map((one) => (Number(one.id) === wanted ? { ...one, ...patch } : one))
  }

  /** 编辑弹窗对应的那一枚。 */
  const editTarget = computed(() => (state.editingId ? itemById(state.editingId) : null))

  /* ---------- 文件夹动作 ---------- */

  /**
   * 一键打开文件夹里的全部书签。
   *
   * 逐个 window.open，浏览器通常只放行第一个；返回 null 就是被拦下。
   * 这里如实数出来，不假装都打开了。
   */
  function oneClickOpen(folder) {
    const kids = (childrenByParent.value.get(Number(folder.id)) || []).filter(
      (one) => !one.dead && one.url
    )

    if (!kids.length) {
      say('这个文件夹里没有能打开的网址')

      return
    }

    let opened = 0
    let blocked = 0

    kids.forEach((one) => {
      const win = window.open(one.url, '_blank')
      if (win) {
        try {
          win.opener = null
        } catch (err) {
          // 跨域时赋值会抛，忽略即可，窗口已经开了。
        }
        opened += 1
      } else {
        blocked += 1
      }
    })

    if (blocked > 0) {
      say(`已打开 ${opened} 个，${blocked} 个被浏览器拦下，请允许本站弹出窗口`)
    } else {
      say(`已打开 ${opened} 个`)
    }
  }

  async function dissolveFolder(folder) {
    if (!folder || state.busy) {
      return false
    }

    state.busy = true

    try {
      const res = await runtime.api.dissolveFolder(folder.id)
      applyPatch(res)
      say('已解散，里面的书签回到页面')

      return true
    } catch (err) {
      say(err.message || '没能解散')
      queueRetry('解散文件夹', () => dissolveFolder(folder), err)

      return false
    } finally {
      state.busy = false
    }
  }

  /** 加入底栏。菜单和拖拽走同一段逻辑。 */
  async function addToDock(item) {
    return copyToDock(item)
  }

  /* ---------- 拖拽落点 ---------- */

  /**
   * 一个落点该干什么，全在这里判。
   * useDrag 只回答「压在什么上面」，剩下的语义（建文件夹、进文件夹、换页……）归这边。
   */
  async function handleDrop(item, target) {
    if (!item || !target) {
      return false
    }

    if (target.kind === 'dock') {
      if (item.kind !== 'bookmark') {
        say('底栏只能放书签')

        return false
      }

      return copyToDock(item)
    }

    if (target.kind === 'grid') {
      const samePage = Number(item.page_id) === Number(target.pageId)

      // 自由布局：拖拽落点是「第几格」，交给 place 去顺移。
      if (
        layoutFree.value &&
        Number.isFinite(Number(target.k)) &&
        item.zone !== 'dock' &&
        !Number(item.parent_id) &&
        samePage
      ) {
        return placeFreeItem(item, Number(target.k))
      }

      if (item.zone !== 'dock' && samePage && !Number(item.parent_id)) {
        return false
      }

      return moveItem(item, { pageId: Number(target.pageId), zone: 'grid', parentId: 0, beforeId: 0 })
    }

    if (target.kind === 'page') {
      if (item.zone !== 'dock' && Number(item.page_id) === Number(target.pageId) && !Number(item.parent_id)) {
        return false
      }

      return moveItem(item, { pageId: Number(target.pageId), zone: 'grid', parentId: 0, beforeId: 0 })
    }

    if (target.kind === 'folder') {
      if (item.kind !== 'bookmark' || Number(item.parent_id) === Number(target.id)) {
        return false
      }

      return moveItem(item, {
        pageId: Number(target.pageId),
        zone: 'grid',
        parentId: Number(target.id),
        beforeId: 0,
      })
    }

    // target.kind === 'tile'
    const other = itemById(target.id)

    if (!other) {
      return false
    }

    if (target.mode === 'merge') {
      if (item.kind !== 'bookmark' || other.kind !== 'bookmark') {
        return false
      }

      if (Number(item.parent_id) || Number(other.parent_id)) {
        return false
      }

      return mergeIntoFolder(item, other)
    }

    const parentId = Number(other.parent_id) || 0
    const siblings = groupList(target.pageId, parentId)

    if (siblings.some((one) => Number(one.id) === Number(item.id)) && isSameSpot(siblings, item, other, target.mode)) {
      return false
    }

    let beforeId = 0

    if (target.mode === 'before') {
      beforeId = Number(other.id)
    } else {
      const at = siblings.findIndex((one) => Number(one.id) === Number(other.id))
      if (at >= 0 && at + 1 < siblings.length) {
        beforeId = Number(siblings[at + 1].id)
      }
    }

    return moveItem(item, { pageId: Number(target.pageId), zone: 'grid', parentId, beforeId })
  }

  /** 松手等于原地不动，就别发请求。 */
  function isSameSpot(siblings, item, other, mode) {
    const ids = siblings.map((one) => Number(one.id))
    const current = ids.indexOf(Number(item.id))
    if (current < 0) {
      return false
    }

    const next = ids.slice()
    next.splice(current, 1)

    let at = next.length
    if (mode === 'before') {
      at = next.indexOf(Number(other.id))
      if (at < 0) {
        at = next.length
      }
    } else {
      const pos = next.indexOf(Number(other.id))
      at = pos < 0 ? next.length : pos + 1
    }

    next.splice(at, 0, Number(item.id))

    return next.every((id, index) => id === ids[index])
  }

  /** 一组磁贴：同页、同区域、同父级，按排序。跟后端 normalize_group 的口径一致。 */
  function groupList(pageId, parentId) {
    return state.items
      .filter(
        (one) =>
          Number(one.page_id) === Number(pageId) &&
          (one.zone || 'grid') === 'grid' &&
          Number(one.parent_id || 0) === Number(parentId)
      )
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  }

  /**
   * 移动。先更新画面再发请求，失败把整组退回去。
   *
   * 本地也照后端那套把目标组重排一遍（sort_order 重新编号），
   * 不然墙面按 sort_order 排，插进去的那一下会显示在别的位置。
   */
  async function moveItem(item, target) {
    if (!item || state.busy) {
      return false
    }

    const snapshot = { items: state.items.slice(), dock: state.dock.slice() }
    const id = Number(item.id)
    const zone = target.zone === 'dock' ? 'dock' : 'grid'
    const pageId = zone === 'dock' ? 0 : Number(target.pageId) || 0
    const parentId = zone === 'dock' ? 0 : Number(target.parentId) || 0
    const beforeId = Number(target.beforeId) || 0

    const moved = { ...item, page_id: pageId, zone, parent_id: parentId }

    state.items = state.items.filter((one) => Number(one.id) !== id).concat(zone === 'dock' ? [] : [moved])
    state.dock = state.dock.filter((one) => Number(one.id) !== id).concat(zone === 'dock' ? [moved] : [])

    renumber(zone, pageId, parentId, id, beforeId)

    // 文件夹换页时，里面的书签本地先跟着走（服务端返回会覆盖）。
    if (moved.kind === 'folder' && (pageId !== Number(item.page_id) || zone !== item.zone)) {
      state.items = state.items.map((one) =>
        Number(one.parent_id) === id ? { ...one, page_id: pageId, zone } : one
      )
    }

    state.busy = true

    try {
      const res = await runtime.api.moveItem(id, {
        page_id: pageId,
        zone,
        parent_id: parentId,
        before_id: beforeId,
      })

      applyPatch(res)
      clearFailure('itemMove:' + id)

      return true
    } catch (err) {
      state.items = snapshot.items
      state.dock = snapshot.dock
      say(err.message || '没能移动，已退回')
      queueRetry('移动书签', () => moveItem(item, target), err, { key: 'itemMove:' + item.id })

      return false
    } finally {
      state.busy = false
    }
  }

  /* ---------- 自由布局（页面布局模式＝自由） ---------- */

  /** 页面布局是不是「自由」：按格坐标摆，允许中间空着，删了不回流。 */
  const layoutFree = computed(() => state.settings.layout_mode === 'free')

  /**
   * 自由布局下落格：把一枚磁贴插到第 k 格（k = y × 列数 + x）。
   *
   * 后端按「槽位顺移」重排 —— 被拖的占目标位，其余依次后移一位，空档照旧留着。
   * 这里本地先照同一套算一遍，服务端返回再覆盖，拖完不用等回话。
   */
  async function placeFreeItem(item, k) {
    if (!item || state.busy) {
      return false
    }

    if (item.zone === 'dock' || Number(item.parent_id)) {
      return false
    }

    const pageId = Number(item.page_id)
    const cols = Math.max(1, Number(state.gridCols) || 1)
    const at = Math.max(0, Number(k) || 0)
    const list = state.items.filter(
      (one) => Number(one.page_id) === pageId && !Number(one.parent_id || 0)
    )

    if (!list.length) {
      return false
    }

    const snapshot = state.items.slice()
    const moved = reorderFree(list, Number(item.id), at, cols)
    const next = moved.get(Number(item.id))

    // 落回原处就别打接口了。
    if (next && Number(item.pos_x) === next.x && Number(item.pos_y) === next.y && Number(item.pos_x) >= 0) {
      return false
    }

    state.items = state.items.map((one) => {
      const spot = moved.get(Number(one.id))

      return spot ? { ...one, pos_x: spot.x, pos_y: spot.y } : one
    })

    state.busy = true

    try {
      const res = await runtime.api.placeItem(Number(item.id), {
        x: at % cols,
        y: Math.floor(at / cols),
        cols,
      })

      applyPatch(res)
      clearFailure('itemMove:' + item.id)

      return true
    } catch (err) {
      state.items = snapshot
      say(err.message || '没能移动，已退回')
      queueRetry('移动书签', () => placeFreeItem(item, k), err, { key: 'itemMove:' + item.id })

      return false
    } finally {
      state.busy = false
    }
  }

  /** 本地把一组的 sort_order 重新编成 0..n-1，口径与后端 normalize_group 一致。 */
  function renumber(zone, pageId, parentId, insertId, beforeId) {
    const list = zone === 'dock' ? state.dock : state.items
    const group = list
      .filter(
        (one) =>
          Number(one.id) !== Number(insertId) &&
          (zone === 'dock'
            ? one.zone === 'dock'
            : Number(one.page_id) === Number(pageId) &&
              (one.zone || 'grid') === 'grid' &&
              Number(one.parent_id || 0) === Number(parentId))
      )
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)

    const order = group.map((one) => Number(one.id))
    let at = order.length

    if (beforeId) {
      const pos = order.indexOf(beforeId)
      if (pos >= 0) {
        at = pos
      }
    }

    order.splice(at, 0, Number(insertId))

    const index = new Map(order.map((oneId, i) => [oneId, i]))

    if (zone === 'dock') {
      state.dock = state.dock.map((one) =>
        index.has(Number(one.id)) ? { ...one, sort_order: index.get(Number(one.id)) } : one
      )
    } else {
      state.items = state.items.map((one) =>
        index.has(Number(one.id)) ? { ...one, sort_order: index.get(Number(one.id)) } : one
      )
    }
  }

  /**
   * 两枚书签重合 → 建文件夹。固定 1×1。
   */
  async function mergeIntoFolder(a, b) {
    if (!a || !b || state.busy) {
      return false
    }

    const snapshot = { items: state.items.slice(), dock: state.dock.slice() }
    const tempId = -Date.now()

    const folder = {
      id: tempId,
      page_id: Number(a.page_id),
      parent_id: 0,
      zone: 'grid',
      kind: 'folder',
      source: 'private',
      site_id: 0,
      title: '文件夹',
      url: '',
      icon: '',
      w: 1,
      h: 1,
      sort_order: Number(a.sort_order) || 0,
      payload: {},
      dead: false,
    }

    state.items = state.items
      .filter((one) => Number(one.id) !== Number(a.id) && Number(one.id) !== Number(b.id))
      .concat([folder, { ...a, parent_id: tempId, sort_order: 0 }, { ...b, parent_id: tempId, sort_order: 1 }])

    state.busy = true

    try {
      const res = await runtime.api.createFolder({ a_id: Number(a.id), b_id: Number(b.id) })
      const drop = new Set([tempId, Number(a.id), Number(b.id)])

      state.items = state.items.filter((one) => !drop.has(Number(one.id)))
      state.dock = state.dock.filter((one) => !drop.has(Number(one.id)))
      applyPatch(res)
      clearFailure('createFolder:' + a.id + ':' + b.id)
      say('已建文件夹')

      return true
    } catch (err) {
      state.items = snapshot.items
      state.dock = snapshot.dock
      say(err.message || '没能建文件夹，已退回')
      queueRetry('建文件夹', () => mergeIntoFolder(a, b), err, { replay: 'create', key: 'createFolder:' + a.id + ':' + b.id })

      return false
    } finally {
      state.busy = false
    }
  }

  /**
   * 拖到底栏 = 加入底栏。复制一张只存在 Dock 的，墙上的原件不动。
   */
  async function copyToDock(item) {
    if (state.busy) {
      return false
    }

    // 不去重：底栏里想放几条同网址的都可以（早先这里挡「底栏里已经有了」）。
    const siteId = Number(item.site_id)

    state.busy = true

    try {
      const payload = { zone: 'dock', kind: 'bookmark', source: item.source }

      if (item.source === 'library') {
        payload.site_id = siteId
      }

      /*
       * 内容一律带上。
       *
       * 登录态：后端对 library 来源仍会按 site_id 回读覆盖，传了不影响；
       * 而且原件在墙上被改过标题/图标时，这条附加信息也不会丢。
       * 游客态：没有回读那一步，全靠这几个字段，否则底栏又是一条空白。
       */
      payload.title = item.title
      payload.url = item.url
      payload.icon = item.icon
      payload.payload = item.payload || {}

      const res = await runtime.api.createItem(payload)

      if (res && res.item) {
        state.dock.push(res.item)
      }

      say('已加入底栏')

      clearFailure('copyToDock:' + item.id)
      return true
    } catch (err) {
      say(err.message || '没能加入底栏')
      queueRetry('加入底栏', () => copyToDock(item), err, { replay: 'create', key: 'copyToDock:' + item.id })

      return false
    } finally {
      state.busy = false
    }
  }

  /** 服务端返回的补丁：upsert 改动过的，丢掉 removed 的。 */
  function applyPatch(res) {
    if (!res) {
      return
    }

    const removed = new Set((res.removed || []).map(Number))

    if (removed.size) {
      state.items = state.items.filter((one) => !removed.has(Number(one.id)))
      state.dock = state.dock.filter((one) => !removed.has(Number(one.id)))
    }

    const rows = []
    if (res.item) {
      rows.push(res.item)
    }
    if (res.folder) {
      rows.push(res.folder)
    }
    ;(res.items || []).forEach((one) => rows.push(one))
    rows.forEach(upsertItem)

    closeIfGone()
  }

  function upsertItem(row) {
    if (!row) {
      return
    }

    const id = Number(row.id)

    state.items = state.items.filter((one) => Number(one.id) !== id)
    state.dock = state.dock.filter((one) => Number(one.id) !== id)

    if (row.zone === 'dock') {
      state.dock.push(row)
    } else {
      state.items.push(row)
    }
  }

  /** 打开的文件夹被删掉/解散了就顺手关面板。 */
  function closeIfGone() {
    if (!state.openFolderId) {
      return
    }

    if (!state.items.some((one) => Number(one.id) === Number(state.openFolderId))) {
      state.openFolderId = 0
    }
  }

  /* ---------- 文件夹打开态 ---------- */

  function openFolder(id) {
    state.openFolderId = Number(id) || 0
  }

  function closeFolder() {
    state.openFolderId = 0
  }

  function targetPageId() {
    return state.marketPageId || state.currentPageId
  }

  /**
   * 当前页的磁贴。只取顶层的（文件夹里的归封面，不铺在墙上）。
   * 没有就是空墙，不再拿演示数据顶。
   */
  const gridTiles = computed(() =>
    state.items
      .filter(
        (item) => Number(item.page_id) === Number(state.currentPageId) && !Number(item.parent_id || 0)
      )
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  )

  const dockTiles = computed(() =>
    state.dock.slice().sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  )

  /** 文件夹内部的磁贴，按父级归堆。封面与打开态都读它。 */
  const childrenByParent = computed(() => {
    const map = new Map()

    state.items.forEach((one) => {
      const parent = Number(one.parent_id || 0)
      if (!parent) {
        return
      }

      if (!map.has(parent)) {
        map.set(parent, [])
      }
      map.get(parent).push(one)
    })

    map.forEach((list) => list.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id))

    return map
  })

  const openFolderItem = computed(() =>
    state.openFolderId ? itemById(state.openFolderId) : null
  )

  const openFolderChildren = computed(() =>
    state.openFolderId ? childrenByParent.value.get(Number(state.openFolderId)) || [] : []
  )

  return {
    addLibrarySite, addPrivateSite, removeItem, deleteItems, undoLast, dismissUndo, enterSelection,
    exitSelection, toggleSelect, commitSelection, selectedItems, updateItemSize, openEditor, closeEditor,
    saveItemEdit, editTarget, oneClickOpen, dissolveFolder, addToDock, handleDrop, moveItem, layoutFree,
    placeFreeItem, mergeIntoFolder, openFolder, closeFolder, gridTiles, dockTiles, childrenByParent,
    openFolderItem, openFolderChildren, createItem, targetPageId, applyPatch,

  }
}
