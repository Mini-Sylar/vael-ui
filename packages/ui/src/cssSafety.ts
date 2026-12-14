// A theme may be someone else's text: a value can't end its rule, start another or load anything.
const UNSAFE = /[{};<>\\]|\/\*|url\(|image-set\(|\bsrc\(|expression\(|@import/i

// A bracket or quote left open swallows every rule after it.
function unbalanced(value: string): boolean {
  const open: string[] = []
  for (const c of value.replace(/"[^"]*"|'[^']*'/g, '')) {
    if (c === '"' || c === "'") return true
    if (c === '(' || c === '[') open.push(c === '(' ? ')' : ']')
    else if ((c === ')' || c === ']') && open.pop() !== c) return true
  }
  return open.length > 0
}

/** Whether a string can't go into a stylesheet as a value. */
export const unsafeCss = (value: unknown): boolean =>
  typeof value === 'string' && (UNSAFE.test(value) || unbalanced(value))
