/** 仅依赖共享状态的磁贴查询，避免笔记和磁贴模块互相依赖。 */

export function createSelectorsStore({ state }) {
  function itemById(id) {
    const wanted = Number(id)

    return (
      state.items.find((one) => Number(one.id) === wanted) ||
      state.dock.find((one) => Number(one.id) === wanted) ||
      null
    )
  }

  return { itemById }
}
