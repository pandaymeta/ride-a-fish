// Display names are cosmetic; the transport still supplies every player's identity.
export function cleanDisplayName(value: unknown): string {
  if (typeof value !== 'string') return ''
  return Array.from(value.replace(/[\x00-\x1f\x7f<>]/g, '').trim().replace(/^@+/, '')).slice(0, 64).join('')
}

export function playerDefeatMessage(displayName?: string): string {
  const name = cleanDisplayName(displayName)
  return (name ? '@' + name : 'Another player') + " ate you! Stay away on Danger Zone or you'll get eaten!"
}
