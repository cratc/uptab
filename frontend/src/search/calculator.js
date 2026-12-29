export function calculate(input) {
  if(!/^[\d\s.+\-*/%()]+$/.test(input)||!/[+*/%()-]/.test(input)||input.length>100)return null
  const tokens=input.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+*/%\-]/g)||[];let at=0,depth=0
  const atom=()=>{if(++depth>30)throw Error();let v,t=tokens[at++];if(t==='+'||t==='-')v=(t==='-'?-1:1)*atom();else if(t==='('){v=expr();if(tokens[at++]!==')')throw Error()}else{if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(t||''))throw Error();v=Number(t)}depth--;return v}
  const term=()=>{let v=atom();while(['*','/','%'].includes(tokens[at])){const op=tokens[at++],b=atom();v=op==='*'?v*b:op==='/'?v/b:v%b}return v}
  const expr=()=>{let v=term();while(['+','-'].includes(tokens[at])){const op=tokens[at++],b=term();v=op==='+'?v+b:v-b}return v}
  try{const result=expr();return at===tokens.length&&Number.isFinite(result)?Number(result.toPrecision(12)):null}catch(e){return null}
}
