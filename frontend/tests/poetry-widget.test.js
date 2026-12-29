import { it, expect } from 'vitest'

const { poemOfDay, poemAt, POEMS } = await import('../src/widgets/poetry/poems.js')

it('同一天拿到的是同一句，换天换句', () => {
  const a = poemOfDay(new Date(2026, 2, 16, 1))
  const b = poemOfDay(new Date(2026, 2, 16, 23, 59))

  expect(a).toBe(b) // 同一天内恒定，不随机
  expect(poemOfDay(new Date(2026, 2, 17))).not.toBe(a)
})

it('连续 60 天不重复、不越界', () => {
  const seen = []

  for (let i = 0; i < 60; i += 1) {
    const one = poemOfDay(new Date(2026, 0, 1 + i))

    expect(one).toBeTruthy()
    expect(typeof one.text).toBe('string')
    expect(one.text.length).toBeGreaterThan(0)
    seen.push(one)
  }

  // 一轮里前 POEMS.length 条应当是互不相同的
  const head = seen.slice(0, POEMS.length)

  expect(new Set(head).size).toBe(POEMS.length)
})

it('poemAt 越界绕回，坏值落回第一条', () => {
  expect(poemAt(0)).toBe(POEMS[0])
  expect(poemAt(POEMS.length)).toBe(POEMS[0]) // 绕回
  expect(poemAt(-1)).toBe(POEMS[POEMS.length - 1]) // 负下标取最后一条
  expect(poemAt('abc')).toBe(POEMS[0])
  expect(poemAt(undefined)).toBe(POEMS[0])
})

it('每条都有出处信息，不出现空字段', () => {
  POEMS.forEach((one) => {
    expect(one.text.trim().length).toBeGreaterThan(0)
    expect(one.author.trim().length).toBeGreaterThan(0)
    expect(one.from.trim().length).toBeGreaterThan(0)
    expect(one.dynasty.trim().length).toBeGreaterThan(0)
  })
})

it('诗句条数够用且不重复', () => {
  expect(POEMS.length).toBeGreaterThanOrEqual(30)
  expect(new Set(POEMS.map((one) => one.text)).size).toBe(POEMS.length)
})
