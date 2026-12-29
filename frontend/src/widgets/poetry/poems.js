/**
 * 今日诗词的内置诗句。
 *
 * 只在本地挑，不请求任何接口 —— 外部诗词 API 随时会挂，而这个组件的主要价值
 * 是「打开就有」，不稳就不如不做。想换自己的句子，改这个数组即可。
 *
 * 全部是公有领域的古典诗词（唐宋及以前），不含任何近现代作品。
 */

export const POEMS = [
  { text: '人生自古谁无死，留取丹心照汗青。', author: '文天祥', from: '《过零丁洋》', dynasty: '宋' },
  { text: '会当凌绝顶，一览众山小。', author: '杜甫', from: '《望岳》', dynasty: '唐' },
  { text: '长风破浪会有时，直挂云帆济沧海。', author: '李白', from: '《行路难》', dynasty: '唐' },
  { text: '沉舟侧畔千帆过，病树前头万木春。', author: '刘禹锡', from: '《酬乐天扬州初逢席上见赠》', dynasty: '唐' },
  { text: '不畏浮云遮望眼，自缘身在最高层。', author: '王安石', from: '《登飞来峰》', dynasty: '宋' },
  { text: '山重水复疑无路，柳暗花明又一村。', author: '陆游', from: '《游山西村》', dynasty: '宋' },
  { text: '千磨万击还坚劲，任尔东西南北风。', author: '郑燮', from: '《竹石》', dynasty: '清' },
  { text: '海内存知己，天涯若比邻。', author: '王勃', from: '《送杜少府之任蜀州》', dynasty: '唐' },
  { text: '采菊东篱下，悠然见南山。', author: '陶渊明', from: '《饮酒·其五》', dynasty: '晋' },
  { text: '明月松间照，清泉石上流。', author: '王维', from: '《山居秋暝》', dynasty: '唐' },
  { text: '大漠孤烟直，长河落日圆。', author: '王维', from: '《使至塞上》', dynasty: '唐' },
  { text: '欲穷千里目，更上一层楼。', author: '王之涣', from: '《登鹳雀楼》', dynasty: '唐' },
  { text: '随风潜入夜，润物细无声。', author: '杜甫', from: '《春夜喜雨》', dynasty: '唐' },
  { text: '谁知盘中餐，粒粒皆辛苦。', author: '李绅', from: '《悯农》', dynasty: '唐' },
  { text: '春眠不觉晓，处处闻啼鸟。', author: '孟浩然', from: '《春晓》', dynasty: '唐' },
  { text: '落红不是无情物，化作春泥更护花。', author: '龚自珍', from: '《己亥杂诗》', dynasty: '清' },
  { text: '问渠那得清如许？为有源头活水来。', author: '朱熹', from: '《观书有感》', dynasty: '宋' },
  { text: '纸上得来终觉浅，绝知此事要躬行。', author: '陆游', from: '《冬夜读书示子聿》', dynasty: '宋' },
  { text: '江山代有才人出，各领风骚数百年。', author: '赵翼', from: '《论诗》', dynasty: '清' },
  { text: '天生我材必有用，千金散尽还复来。', author: '李白', from: '《将进酒》', dynasty: '唐' },
  { text: '莫愁前路无知己，天下谁人不识君。', author: '高适', from: '《别董大》', dynasty: '唐' },
  { text: '但愿人长久，千里共婵娟。', author: '苏轼', from: '《水调歌头》', dynasty: '宋' },
  { text: '十年生死两茫茫，不思量，自难忘。', author: '苏轼', from: '《江城子》', dynasty: '宋' },
  { text: '众里寻他千百度。蓦然回首，那人却在，灯火阑珊处。', author: '辛弃疾', from: '《青玉案·元夕》', dynasty: '宋' },
  { text: '世事洞明皆学问，人情练达即文章。', author: '曹雪芹', from: '《红楼梦》', dynasty: '清' },
  { text: '古人学问无遗力，少壮工夫老始成。', author: '陆游', from: '《冬夜读书示子聿》', dynasty: '宋' },
  { text: '业精于勤，荒于嬉；行成于思，毁于随。', author: '韩愈', from: '《进学解》', dynasty: '唐' },
  { text: '不积跬步，无以至千里；不积小流，无以成江海。', author: '荀子', from: '《劝学》', dynasty: '先秦' },
  { text: '路漫漫其修远兮，吾将上下而求索。', author: '屈原', from: '《离骚》', dynasty: '先秦' },
  { text: '知之为知之，不知为不知，是知也。', author: '孔子', from: '《论语》', dynasty: '先秦' },
  { text: '天行健，君子以自强不息。', author: '佚名', from: '《周易》', dynasty: '先秦' },
  { text: '穷则独善其身，达则兼善天下。', author: '孟子', from: '《孟子·尽心上》', dynasty: '先秦' },
]

/**
 * 按「当天」挑一条。
 *
 * 用日期算一个稳定的下标 —— 同一天刷新多少次都是同一句，
 * 换一天才换；不用随机数，免得每次刷新都跳。
 */
export function poemOfDay(now = new Date()) {
  const days = Math.floor(
    new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 86400000
  )

  return POEMS[((days % POEMS.length) + POEMS.length) % POEMS.length]
}

/** 按数组下标取，越界绕回。设置里手动选句时用。 */
export function poemAt(index) {
  if (!POEMS.length) {
    return null
  }

  const at = ((Number(index) || 0) % POEMS.length + POEMS.length) % POEMS.length

  return POEMS[at]
}
