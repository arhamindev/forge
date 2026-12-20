export function sanitizePriceInput(value, maxDecimals = 2) {
  const cleaned = String(value ?? '').replace(/[^\d.]/g, '')
  if (!cleaned) return ''
  const [wholeRaw, ...rest] = cleaned.split('.')
  const whole = wholeRaw.replace(/^0+(?=\d)/, '').slice(0, 6)
  const hasDot = cleaned.includes('.')
  const fraction = rest.join('').slice(0, maxDecimals)
  if (hasDot) return `${whole || '0'}.${fraction}`
  return whole
}
