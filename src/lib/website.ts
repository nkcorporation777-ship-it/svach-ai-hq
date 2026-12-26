/** Turns what someone typed ("abcdental.com", "https://abcdental.com/contact")
 * into a safe link, or null if it isn't a web address. Only http and https are
 * ever linked, so a pasted "javascript:…" stays plain text. */
export function websiteHref(value: string | null | undefined): string | null {
  const text = value?.trim()
  if (!text || /\s/.test(text)) return null
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    // A real host has a dot; "user@host" is an email address, not a website.
    return url.hostname.includes(".") && !url.username ? url.href : null
  } catch {
    return null
  }
}
