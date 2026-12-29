import { expect, test } from 'vitest'
test('guest library persists categories and independent copies without uploading', async () => {
  const { localApi } = await import('../src/data/localSource.js')
  await localApi.bootstrap()
  const data = await localApi.bootstrap(), page = data.pages[0].id
  const tile = await localApi.createItem({ page_id: page, title: '原书签', url: 'https://example.com?a=1' })
  const cat = (await localApi.saveUserlibCategory(0, { title: '父分类' })).item
  const child = (await localApi.saveUserlibCategory(0, { title: '子分类', parent_id: cat.id })).item
  const saved = (await localApi.submitUserlib({ item_id: tile.item.id, category_id: child.id })).item
  await localApi.deleteItem(tile.item.id)
  await localApi.bootstrap()
  expect((await localApi.userlib()).total).toBe(1)
  expect((await localApi.userlib()).categories).toHaveLength(2)
  await expect(localApi.saveUserlibCategory(cat.id, { parent_id: child.id })).rejects.toMatchObject({ code: 'uptab_category_cycle' })
  await expect(localApi.submitUserlib({ title: '重复', url: 'HTTPS://EXAMPLE.COM:443?a=1' })).rejects.toMatchObject({ code: 'uptab_userlib_added' })
  await localApi.updateUserlib(saved.id, { title: '新的' })
  expect((await localApi.userlib({ search: '新的' })).total).toBe(1)
  await localApi.deleteUserlib(saved.id)
  expect((await localApi.userlib()).total).toBe(0)
})
