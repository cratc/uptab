let convert=null,pending=null
export async function preparePinyin(query){if(!/[a-z]/i.test(query))return;if(!pending)pending=import('pinyin-pro').then(m=>{convert=m.pinyin});await pending}
export function pinyinText(text){if(!convert)return '';return convert(String(text),{toneType:'none',type:'array'}).join('')+' '+convert(String(text),{pattern:'first',toneType:'none',type:'array'}).join('')}
