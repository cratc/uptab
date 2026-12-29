/**
 * 笔记正文的极简排版。
 *
 * 只做「够读」的几样：标题、粗体、斜体、行内代码、无序列表、链接。
 * 第一件事是转义，所以正文里写什么标签都不会被当成标签跑起来，
 * 也就没有把用户自己的内容变成注入点的机会。
 */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function escapeHtml(text) {
  return String(text === undefined || text === null ? '' : text).replace(
    /[&<>"']/g,
    (ch) => ESCAPES[ch]
  )
}

/** 行内标记。入参是原始文本，先转义再套标签。 */
function inline(raw) {
  let out = escapeHtml(raw)

  out = out.replace(/`([^`]+)`/g, '<code>$1</code>')
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  )

  return out
}

export function renderMarkdown(text) {
  const lines = String(text === undefined || text === null ? '' : text)
    .replace(/\r\n?/g, '\n')
    .split('\n')

  const html = []
  let inList = false

  const closeList = () => {
    if (inList) {
      html.push('</ul>')
      inList = false
    }
  }

  lines.forEach((line) => {
    const trimmed = line.trim()

    if (!trimmed) {
      closeList()

      return
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed)

    if (heading) {
      closeList()
      const level = Math.min(4, heading[1].length) + 1
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`)

      return
    }

    const item = /^[-*]\s+(.*)$/.exec(trimmed)

    if (item) {
      if (!inList) {
        html.push('<ul>')
        inList = true
      }
      html.push(`<li>${inline(item[1])}</li>`)

      return
    }

    closeList()
    html.push(`<p>${inline(trimmed)}</p>`)
  })

  closeList()

  return html.join('')
}

/** 磁贴列表里的一行：取第一行有字的，去掉标记，截断。 */
export function snippet(text, limit = 40) {
  const raw = String(text === undefined || text === null ? '' : text)
  const line = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((one) => one.replace(/[#*`>\-]/g, ' ').trim())
    .find((one) => one) || ''

  return line.length > limit ? `${line.slice(0, limit)}…` : line
}
