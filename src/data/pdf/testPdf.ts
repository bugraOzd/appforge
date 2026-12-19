/**
 * Writes a minimal text-only PDF, for tests and for trying the converter
 * with synthetic data. Each page holds text drawn at chosen positions in
 * Helvetica. Not used by the app.
 */

export interface TestPdfText {
  /** 1-based page number. */
  page: number
  x: number
  /** Distance of the baseline from the top of the page, in points. */
  y: number
  text: string
  size?: number
}

const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842

function escape(text: string): string {
  return text.replace(/[\\()]/g, (char) => `\\${char}`)
}

/** A PDF with `pageCount` pages and the given text. Text must be Latin-1. */
export function buildTestPdf(texts: readonly TestPdfText[], pageCount?: number): Uint8Array {
  const pages = pageCount ?? Math.max(1, ...texts.map((text) => text.page))
  // Object numbers: 1 catalog, 2 page tree, 3 font, then a page and its content per page.
  const pageObject = (index: number) => 4 + index * 2
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, index) => `${pageObject(index)} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]
  for (let index = 0; index < pages; index += 1) {
    const stream = texts
      .filter((text) => text.page === index + 1)
      .map(
        (text) =>
          `BT /F1 ${text.size ?? 10} Tf ${text.x} ${PAGE_HEIGHT - text.y} Td (${escape(text.text)}) Tj ET`,
      )
      .join('\n')
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageObject(index) + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    )
  }

  let body = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((object, index) => {
    offsets.push(body.length)
    body += `${index + 1} 0 obj\n${object}\nendobj\n`
  })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  body += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Uint8Array.from(body, (char) => char.charCodeAt(0))
}

/**
 * A synthetic two-page bank statement: a preamble, day-first dates, decimal
 * commas, a wrapped description, the header repeated on page 2 and a page
 * footer on each page. No real person or account.
 */
export function syntheticStatementPdf(): Uint8Array {
  const header = (page: number, y: number): TestPdfText[] => [
    { page, x: 50, y, text: 'Date' },
    { page, x: 130, y, text: 'Description' },
    { page, x: 400, y, text: 'Amount' },
  ]
  const row = (page: number, y: number, date: string, text: string, amount: string) => [
    { page, x: 50, y, text: date },
    { page, x: 130, y, text },
    { page, x: 400, y, text: amount },
  ]
  return buildTestPdf([
    { page: 1, x: 50, y: 60, text: 'Example Bank', size: 14 },
    { page: 1, x: 50, y: 80, text: 'Statement for account 0000 0000 0000' },
    ...header(1, 120),
    ...row(1, 140, '01.12.2026', 'Opening balance', '1.000,00'),
    ...row(1, 155, '02.12.2026', 'Grocery store', '-42,10'),
    ...row(1, 170, '03.12.2026', 'Card payment', '-15,99'),
    { page: 1, x: 130, y: 185, text: 'Coffee shop, Main Street' },
    { page: 1, x: 250, y: 800, text: 'Page 1 of 2' },
    ...header(2, 60),
    ...row(2, 80, '15.12.2026', 'Salary', '2.500,00'),
    ...row(2, 95, '20.12.2026', 'Rent', '-900,00'),
    { page: 2, x: 250, y: 800, text: 'Page 2 of 2' },
  ])
}
