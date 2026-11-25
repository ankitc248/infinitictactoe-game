export function codeFromText(text: string): string {
  const linked = text.match(/(?:[?&#]join=|join\/)(\d{6})\b/)
  if (linked) return linked[1]
  const trimmed = text.trim()
  return /^\d{6}$/.test(trimmed) ? trimmed : ""
}

export function joinLink(code: string): string {
  const url = new URL(location.origin + location.pathname)
  url.searchParams.set("join", code)
  url.hash = `/join/${code}`
  return url.toString()
}
