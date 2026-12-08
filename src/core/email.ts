// Turns an email (.eml or .msg) into plain text for the Text view: headers, attachment
// names and body. Both parsers are pure JavaScript and work on bytes in memory.
import MsgReader from '@kenjiuno/msgreader'
import PostalMime, { type Address } from 'postal-mime'

export interface ParsedEmail {
  from?: string
  to?: string
  cc?: string
  date?: string
  subject?: string
  text?: string
  html?: string
  attachments: string[]
}

export interface EmailText {
  text: string
  attachments: number
  notes: string[]
}

/** OLE compound files (Outlook .msg) start with D0 CF 11 E0 A1 B1 1A E1. */
export function isOleFile(bytes: Uint8Array): boolean {
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
  return bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b)
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code =
        e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

/** A small HTML to text conversion (there is no DOM in the worker). */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|head|title)\b[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<\/?(p|div|tr|table|h[1-6]|ul|ol|blockquote|pre)\b[^>]*>/gi, '\n')
      .replace(/<\/t[dh]\s*>/gi, '\t')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t\u00a0]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Formats headers, attachment names and body as plain text. */
export function formatEmail(e: ParsedEmail): EmailText {
  const notes: string[] = []
  const lines: string[] = []
  const header = (label: string, value?: string): void => {
    if (value && value.trim()) lines.push(`${label}: ${value.trim()}`)
  }
  header('From', e.from)
  header('To', e.to)
  header('Cc', e.cc)
  header('Date', e.date)
  header('Subject', e.subject)
  if (e.attachments.length) {
    header('Attachments', e.attachments.join(', '))
    notes.push('Attachments are listed by name only; their contents are not included.')
  }

  let body = e.text?.trim() ? e.text : e.html?.trim() ? htmlToText(e.html) : ''
  body = body.replace(/\r\n?/g, '\n').trim()
  if (!body) notes.push('The email body could not be read; only the headers are shown.')

  const text = [lines.join('\n'), body].filter(Boolean).join('\n\n') + '\n'
  return { text, attachments: e.attachments.length, notes }
}

function formatAddress(a: { name?: string; address?: string }): string {
  const name = a.name?.trim()
  const address = a.address?.trim()
  if (name && address && name !== address) return `${name} <${address}>`
  return address || name || ''
}

function formatAddresses(list: Address[] | undefined): string {
  return (list ?? [])
    .flatMap((a) => (a.group ? a.group : [a]))
    .map(formatAddress)
    .filter(Boolean)
    .join(', ')
}

export async function parseEml(bytes: Uint8Array): Promise<ParsedEmail> {
  const m = await PostalMime.parse(bytes, { attachmentEncoding: 'arraybuffer' })
  return {
    from: m.from ? formatAddresses([m.from]) : undefined,
    to: formatAddresses(m.to),
    cc: formatAddresses(m.cc),
    // The raw header ("Tue, 1 Dec 2026 09:30:00 +0000"): postal-mime's ISO form isn't found as a date.
    date: m.headers.find((h) => h.key === 'date')?.value ?? m.date,
    subject: m.subject,
    text: m.text,
    html: m.html,
    attachments: m.attachments
      .filter((a) => a.disposition !== 'inline' || a.filename)
      .map((a) => a.filename || `(unnamed ${a.mimeType})`)
  }
}

export function parseMsg(bytes: Uint8Array): ParsedEmail {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const d = new MsgReader(buf as ArrayBuffer).getFileData()
  if (d.error) throw new Error(`This .msg file could not be read: ${d.error}`)
  const recipients = (type: 'to' | 'cc'): string =>
    (d.recipients ?? [])
      .filter((r) => (r.recipType ?? 'to') === type)
      .map((r) => formatAddress({ name: r.name, address: r.smtpAddress || r.email }))
      .filter(Boolean)
      .join(', ')
  const html = d.bodyHtml || (d.html ? new TextDecoder().decode(d.html) : undefined)
  return {
    from: formatAddress({ name: d.senderName, address: d.senderSmtpAddress || d.senderEmail }),
    to: recipients('to'),
    cc: recipients('cc'),
    date: d.clientSubmitTime || d.messageDeliveryTime || d.creationTime,
    subject: d.subject,
    text: d.body,
    html,
    attachments: (d.attachments ?? [])
      .filter((a) => !a.attachmentHidden)
      .map((a) => a.fileName || a.fileNameShort || a.name || '(unnamed attachment)')
  }
}

export function isEmailFile(name: string): boolean {
  return /\.(eml|msg)$/i.test(name)
}

/** Reads an .eml or .msg file and returns it as plain text. */
export async function emailToText(name: string, bytes: Uint8Array): Promise<EmailText> {
  const msg = /\.msg$/i.test(name) || (!/\.eml$/i.test(name) && isOleFile(bytes))
  if (msg && !isOleFile(bytes)) throw new Error('This is not an Outlook .msg file.')
  return formatEmail(msg ? parseMsg(bytes) : await parseEml(bytes))
}
