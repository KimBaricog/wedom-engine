// The editor needs a keyboard and a mouse (or trackpad), so phones and tablets get a notice instead of the app.
// Games exported from the editor are not affected: they have their own player (src/player.js) and work on touch.

/** True on phones and tablets: a mobile browser, or a screen that has only touch and no mouse or trackpad. */
export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false
  if (navigator.userAgentData?.mobile) return true
  const ua = navigator.userAgent || ''
  if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|BlackBerry|Opera Mini|IEMobile/i.test(ua)) return true
  // iPadOS says it is a Mac; a real Mac has no touch screen.
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true
  // Anything else with touch only (no pointer that can point precisely).
  const media = (q) => typeof window !== 'undefined' && window.matchMedia?.(q).matches
  return media('(pointer: coarse)') && !media('(any-pointer: fine)')
}
