export function createBookmarksStore({ runtime, state, say }) {
  let sequence = 0
  const identity = () => `${runtime.dataEpoch}:${state.user?.id || 0}`
  async function bookmarkCall(method, ...args) {
    const scope = identity(), source = runtime.api
    const result = await source[method](...args)
    if (scope !== identity() || source !== runtime.api) throw new Error('账号已变化，请重新打开操作')
    if (result.revision !== undefined) state.revision = result.revision
    return result
  }
  async function loadBookmarks(args = {}) {
    const seq = ++sequence, scope = identity()
    state.bookmarksLoading = true
    try {
      const res = await bookmarkCall('userlib', args)
      if (seq === sequence && scope === identity()) state.bookmarks = res
      return res
    } catch (err) { if (scope === identity()) say(err.message); return null }
    finally { if (seq === sequence) state.bookmarksLoading = false }
  }
  async function saveBookmark(id, data) {
    try { return await bookmarkCall(id ? 'updateUserlib' : 'submitUserlib', ...(id ? [id, data] : [data])) }
    catch (err) { say(err.message); return null }
  }
  async function removeBookmark(id, category = false) {
    try { return await bookmarkCall(category ? 'deleteUserlibCategory' : 'deleteUserlib', id) }
    catch (err) { say(err.message); return null }
  }
  async function saveBookmarkCategory(id, data) {
    try { return await bookmarkCall('saveUserlibCategory', id, data) }
    catch (err) { say(err.message); return null }
  }
  async function placeBookmark(item, target) {
    if (state.busy) return false
    state.busy = true
    try {
      const res = await bookmarkCall('createItem', { title: item.title, url: item.url, icon: item.icon, payload: { desc: item.description }, source: 'private', kind: 'bookmark', ...target })
      if (res.item.zone === 'dock') state.dock.push(res.item); else state.items.push(res.item)
      say(`已添加「${item.title}」`); return true
    } catch (err) { say(err.message); return false }
    finally { state.busy = false }
  }
  return { bookmarkCall, loadBookmarks, saveBookmark, removeBookmark, saveBookmarkCategory, placeBookmark }
}
