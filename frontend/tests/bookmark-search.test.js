import { expect, test } from 'vitest'
import { createBookmarkIndex, matches } from '../src/search/index.js'
test('index includes hidden pages, folders and Dock and removes old identity content', () => {
  const index = createBookmarkIndex()
  const rows = [{ id: 1, kind: 'folder', title: '隐藏文件夹', page_id: 2 }, { id: 2, kind: 'bookmark', title: 'GitHub', url: 'https://GitHub.com/ABC', parent_id: 1, page_id: 2 }]
  index.update(rows, [{ id: 3, kind: 'bookmark', title: 'Dock', url: 'https://dock.test', zone: 'dock' }], [{ id: 2, title: '其他页签' }])
  expect(index.search('gthb')[0].location).toBe('其他页签 / 隐藏文件夹')
  expect(index.search('abc')).toHaveLength(1)
  expect(index.search('dock')[0].location).toBe('Dock')
  index.update([], [], [])
  expect(index.search('github')).toHaveLength(0)
  expect(matches('标题 HTTPS://EXAMPLE.COM', 'example')).toBe(true)
})
