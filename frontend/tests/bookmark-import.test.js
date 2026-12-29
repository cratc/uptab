import { setImmediate as realImmediate } from 'node:timers'
import { expect, test, vi } from 'vitest'
import { parseBookmarkHtml, htmlToData } from '../src/transfer/bookmarkHtml.js'
const html = '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><H3>工作</H3><DL><DT><H3>研究 &amp; 学习</H3><DL><DT><A HREF="HTTPS://Example.COM:443/a?x=1#part">文章</A><DT><A HREF="https://example.com/a?x=2">参数不同</A><DT><A HREF="javascript:alert(1)">非法</A><IMG SRC="https://never-fetch.test"><script>alert(1)</script></DL></DL></DL>'
test('malformed character decoding is rejected with UTF-8 export guidance', () => {
  expect(() => parseBookmarkHtml(html.replace('文章', '\uFFFD'))).toThrow('UTF-8')
})
test('HTML tokens retain nested directories and parameters without a DOM or resource loads', () => {
  const parsed = parseBookmarkHtml(html)
  expect(parsed.categories).toEqual([{ title: '工作', parent_index: -1 }, { title: '研究 & 学习', parent_index: 0 }])
  expect(parsed.items).toHaveLength(2)
  expect(parsed.items[0].url).toBe('https://example.com/a?x=1#part')
  expect(parsed.ignored).toBe(1)
  expect(htmlToData(parsed).items[0].title).toBe('工作 / 研究 & 学习')
  expect(fetch).not.toHaveBeenCalled()
})
test('guest merge receipts preserve existing IDs and reject stale preview or changed digest', async () => {
  vi.useRealTimers()
  vi.stubGlobal('setImmediate', realImmediate)
  const { localApi } = await import('../src/data/localSource.js')
  const original = await localApi.bootstrap(); const request = { data: htmlToData(parseBookmarkHtml(html)), mode: 'merge', duplicate_policy: 'skip', operation_id: 'local-merge-operation-0001' }
  request.expected_revision = (await localApi.previewData(request)).revision
  const result = await localApi.commitData(request); expect((await localApi.bootstrap()).pages[0].id).toBe(original.pages[0].id)
  expect(await localApi.commitData(request)).toEqual(result); await expect(localApi.commitData({ ...request, mode: 'replace' })).rejects.toMatchObject({ code: 'uptab_operation_conflict' })
  await expect(localApi.commitData({ ...request, operation_id: 'local-merge-operation-0002' })).rejects.toMatchObject({ code: 'uptab_revision_conflict' })
  const duplicate = { ...request, operation_id: 'local-merge-operation-0003', expected_revision: result.revision }
  const skipped = await localApi.commitData(duplicate); expect(skipped.result.counts.items).toBe(0)
  expect(skipped.revision).toBe(result.revision)
  expect((await localApi.userlib()).total).toBe(2)
})
test('300 nested bookmarks survive complete private-tree and folder mapping', () => {
  const sample = '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><H3>一级</H3><DL><DT><H3>二级</H3><DL>' + Array.from({ length: 300 }, (_, i) => `<DT><A HREF="https://example.com/${i}">书签 ${i}</A>`).join('') + '</DL></DL></DL>'
  const data = htmlToData(parseBookmarkHtml(sample))
  expect(data.userlib.items).toHaveLength(300)
  expect(data.userlib.categories).toHaveLength(2)
  expect(data.items.filter((one) => one.kind === 'bookmark')).toHaveLength(300)
  expect(() => parseBookmarkHtml(sample, { maxItems: 100 })).toThrow('最多')
  expect(() => parseBookmarkHtml(sample, { maxDepth: 1 })).toThrow('最多')
})

test('shared round1 contract matches local preview, normalized data and receipt mapping', async () => {
  vi.useRealTimers(); vi.stubGlobal('setImmediate', realImmediate)
  const fixture = (await import('../../tests/fixtures/round1-contract.json')).default
  const { localApi } = await import('../src/data/localSource.js')
  await localApi.bootstrap()
  const request = structuredClone(fixture.bulk_request)
  const preview = await localApi.previewData(request)
  expect(preview.counts).toEqual(fixture.expected_counts)
  request.expected_revision = preview.revision
  const result = await localApi.commitData(request)
  expect(result.status).toBe(fixture.receipt_status)
  expect(Object.keys(result.result.mapping)).toEqual(fixture.mapping_keys)
  expect((await localApi.userlib()).items[0].url).toBe(fixture.normalized_url)
})
