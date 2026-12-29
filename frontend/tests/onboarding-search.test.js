import {it,expect} from 'vitest'
it('pinyin and initials find Chinese bookmark titles and history remains identity isolated',async()=>{
  const {preparePinyin}=await import('../src/search/pinyin.js'),{matches}=await import('../src/search/index.js')
  await preparePinyin('bilibili');expect(matches('哔哩哔哩','bilibili')).toBe(true);expect(matches('腾讯文档','txwd')).toBe(true)
  const {addHistory,readHistory,clearHistory}=await import('../src/search/history.js')
  addHistory('guest','私人词');expect(readHistory('user:1')).toEqual([]);addHistory('user:1','关闭',false);expect(readHistory('user:1')).toEqual([]);clearHistory('guest');expect(readHistory('guest')).toEqual([])
})
it('calculator evaluates arithmetic locally and rejects executable expressions',async()=>{
 const {calculate}=await import('../src/search/calculator.js')
 expect(calculate('2*(3+4)-1')).toBe(13);expect(calculate('-2+4/2')).toBe(0);expect(calculate('alert(1)')).toBe(null);expect(calculate('1/0')).toBe(null)
})
