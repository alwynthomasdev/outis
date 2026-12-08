import { burn, type Entry } from '@kenjiuno/msgreader/lib/Burner'
import { describe, expect, it } from 'vitest'
import { defaultLibrary, detectRules, knownNameSpans, mergeSpans } from './index'
import { emailToText, formatEmail, htmlToText, isOleFile } from './email'

/** Encodes lines as a raw email (CRLF line endings). */
const raw = (lines: string[]): Uint8Array => new TextEncoder().encode(lines.join('\r\n'))

/** Builds a minimal Outlook .msg: a compound file of MAPI property streams (UTF-16LE). */
function makeMsg(): Uint8Array {
  const utf16 = (s: string): number[] => {
    const out: number[] = []
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff, s.charCodeAt(i) >> 8)
    return out
  }
  const doc = (tag: string, value: string): Entry => {
    const data = utf16(value)
    return { name: `__substg1.0_${tag}`, type: 2, length: data.length, binaryProvider: () => data }
  }
  return burn([
    { name: 'Root Entry', type: 5, length: 0, children: [1, 2, 3, 4, 5, 6] },
    doc('0037001F', 'Visit from Jane Smith'),
    doc('0C1A001F', 'Jane Smith'),
    doc('5D01001F', 'jane.smith@acme.co.uk'),
    doc('1000001F', 'Hi Bob,\r\nCall me on 07700 900123.\r\nJane'),
    { name: '__recip_version1.0_#00000000', type: 1, length: 0, children: [7, 8] },
    { name: '__attach_version1.0_#00000000', type: 1, length: 0, children: [9] },
    doc('3001001F', 'Bob Jones'),
    doc('39FE001F', 'bob.jones@acme.co.uk'),
    doc('3707001F', 'cv-jane-smith.pdf')
  ])
}

describe('email', () => {
  it('recognises OLE (.msg) files', () => {
    expect(isOleFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0]))).toBe(
      true
    )
    expect(isOleFile(new TextEncoder().encode('From: a@example.com'))).toBe(false)
  })

  it('converts HTML to text', () => {
    const html =
      '<html><head><style>p{}</style></head><body><p>Dear Jane&nbsp;Smith,</p>' +
      '<p>Line one<br>Line two &amp; more &#8212; end</p><ul><li>a</li><li>b</li></ul>' +
      '<script>alert(1)</script></body></html>'
    expect(htmlToText(html)).toBe('Dear Jane Smith,\n\nLine one\nLine two & more — end\n\n- a\n- b')
  })

  it('formats headers, attachment names and body', () => {
    const r = formatEmail({
      from: 'Jane Smith <jane@acme.co.uk>',
      to: 'Bob <bob@acme.co.uk>',
      subject: 'Hello',
      text: 'Hi Bob\r\n',
      attachments: ['cv-jane-smith.pdf']
    })
    expect(r.text).toBe(
      'From: Jane Smith <jane@acme.co.uk>\nTo: Bob <bob@acme.co.uk>\nSubject: Hello\n' +
        'Attachments: cv-jane-smith.pdf\n\nHi Bob\n'
    )
    expect(r.attachments).toBe(1)
    expect(r.notes).toHaveLength(1)
  })

  it('falls back to HTML, then notes a missing body', () => {
    expect(formatEmail({ html: '<p>Hi</p>', attachments: [] }).text).toBe('Hi\n')
    const r = formatEmail({ subject: 'x', attachments: [] })
    expect(r.text).toBe('Subject: x\n')
    expect(r.notes[0]).toMatch(/body could not be read/)
  })

  it('reads an .eml with encoded headers, quoted-printable body and an attachment', async () => {
    const eml = raw([
      'From: =?UTF-8?B?SsOpcsO0bWUgTWFydGlu?= <jerome@acme.co.uk>',
      'To: "Bob Jones" <bob@acme.co.uk>, Sam <sam@acme.co.uk>',
      'Subject: =?UTF-8?Q?Caf=C3=A9_meeting?=',
      'Date: Tue, 1 Dec 2026 09:00:00 +0000',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="b1"',
      '',
      '--b1',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Hi Bob, my email is j.martin@acme.co.uk and I live on Caf=C3=A9 Road.=',
      ' Thanks',
      '--b1',
      'Content-Type: application/pdf; name="cv-jerome.pdf"',
      'Content-Disposition: attachment; filename="cv-jerome.pdf"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from('SECRET ATTACHMENT TEXT').toString('base64'),
      '--b1--',
      ''
    ])
    const r = await emailToText('mail.eml', eml)
    expect(r.text).toContain('From: Jérôme Martin <jerome@acme.co.uk>')
    expect(r.text).toContain('To: Bob Jones <bob@acme.co.uk>, Sam <sam@acme.co.uk>')
    expect(r.text).toContain('Subject: Café meeting')
    expect(r.text).toContain('Attachments: cv-jerome.pdf')
    expect(r.text).toContain('I live on Café Road. Thanks')
    expect(r.text).not.toContain('SECRET')
    expect(r.attachments).toBe(1)
    const emails = detectRules(r.text, { library: defaultLibrary() })
      .filter((s) => s.type === 'EMAIL')
      .map((s) => s.text)
    expect(emails).toContain('j.martin@acme.co.uk')
  })

  it('reads a base64 HTML-only .eml', async () => {
    const eml = raw([
      'From: jane@acme.co.uk',
      'Subject: Hi',
      'Content-Type: text/html; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from('<p>Dear Jane,</p><p>Ring 07700&nbsp;900123</p>').toString('base64'),
      ''
    ])
    const r = await emailToText('x.eml', eml)
    expect(r.text).toBe('From: jane@acme.co.uk\nSubject: Hi\n\nDear Jane,\n\nRing 07700 900123\n')
    expect(r.notes).toEqual([])
  })

  it('reads an Outlook .msg', async () => {
    const r = await emailToText('mail.msg', makeMsg())
    expect(r.text).toContain('From: Jane Smith <jane.smith@acme.co.uk>')
    expect(r.text).toContain('To: Bob Jones <bob.jones@acme.co.uk>')
    expect(r.text).toContain('Subject: Visit from Jane Smith')
    expect(r.text).toContain('Attachments: cv-jane-smith.pdf')
    expect(r.text).toContain('Call me on 07700 900123.')
  })

  it('sniffs .msg content without the extension, and rejects a fake .msg', async () => {
    expect((await emailToText('mail', makeMsg())).text).toContain('Jane Smith')
    await expect(emailToText('mail.msg', raw(['From: a@b.com', '', 'hi']))).rejects.toThrow(
      /not an Outlook/
    )
  })
})

describe('knownNameSpans', () => {
  const names = (text: string): string[] => {
    const found = mergeSpans(detectRules(text, { library: defaultLibrary() }))
    return knownNameSpans(text, found).map((s) => `${s.type}:${s.text}`)
  }

  it('finds detected names inside file names and handles', () => {
    expect(names('From: Sarah Jenkins\nAttachments: proof-of-address-sarah-jenkins.txt')).toEqual([
      'FIRST_NAME:sarah',
      'LAST_NAME:jenkins'
    ])
    expect(names('Mrs Sarah Jenkins, see SARAH_JENKINS_cv.docx')).toEqual([
      'FIRST_NAME:SARAH',
      'LAST_NAME:JENKINS'
    ])
  })

  it('leaves plain words and sentence ends alone', () => {
    expect(names('Sarah Jenkins wrote. Sarah will call. Ask jenkins.')).toEqual([])
  })
})

describe('email dates', () => {
  it('keeps the raw Date header so the date detector finds it', async () => {
    const r = await emailToText(
      'd.eml',
      raw(['From: a@acme.co.uk', 'Date: Tue, 1 Dec 2026 09:30:00 +0000', '', 'Hi', ''])
    )
    expect(r.text).toContain('Date: Tue, 1 Dec 2026 09:30:00 +0000')
    expect(detectRules(r.text, { library: defaultLibrary() }).some((s) => s.type === 'DATE')).toBe(
      true
    )
  })
})
