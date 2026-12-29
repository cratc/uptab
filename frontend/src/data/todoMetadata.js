export function todoMetadata(raw={}) {
  const due=String(raw.due_date || '')
  if (due) { const [y,m,d]=due.split('-').map(Number), date=new Date(y,m-1,d,12); if(!/^\d{4}-\d{2}-\d{2}$/.test(due)||date.getFullYear()!==y||date.getMonth()!==m-1||date.getDate()!==d) throw new Error('截止日期无效') }
  return { category:String(raw.category || '').slice(0,80), due_date:due, archived:!!raw.archived }
}
