/** Opens the phone's dialer, or null if there isn't a number to dial. */
export function telHref(value: string | null | undefined): string | null {
  const number = value?.replace(/[^\d+]/g, "") ?? ""
  return number.replace(/\+/g, "").length >= 5 ? `tel:${number}` : null
}

/** Opens a WhatsApp chat. wa.me needs the country code, so a bare 10-digit
 * number is read as an Indian one. */
export function whatsappHref(value: string | null | undefined): string | null {
  const text = value?.trim() ?? ""
  let digits = text.replace(/\D/g, "")
  if (text.startsWith("00")) digits = digits.slice(2)
  else if (!text.startsWith("+")) {
    const local = digits.replace(/^0/, "")
    if (local.length === 10) digits = `91${local}`
  }
  return digits.length >= 7 ? `https://wa.me/${digits}` : null
}
