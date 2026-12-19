import type * as PdfJs from 'pdfjs-dist'
import type { PdfTextItem } from './extractTable.ts'

/** The positioned text of a whole PDF. */
export interface PdfText {
  pageCount: number
  items: PdfTextItem[]
}

/** Reads the text of a PDF file. Injected into the editor, so tests do not need pdf.js. */
export type PdfReader = (bytes: Uint8Array) => Promise<PdfText>

/** The parts of pdf.js this file uses; the browser and the legacy Node build both provide them. */
type PdfLib = Pick<typeof PdfJs, 'getDocument'>

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : ''
}

/**
 * Reads every page's text with its position. pdf.js gets only the bytes:
 * no URL, no font or character-map URLs and no fetching in the worker, so
 * nothing about the file leaves the browser. Rejects with a readable error
 * for an encrypted or broken file and for a PDF without text (a scan).
 */
export async function readPdfWith(pdfjs: PdfLib, bytes: Uint8Array): Promise<PdfText> {
  const task = pdfjs.getDocument({
    // pdf.js moves the buffer to its worker; give it a copy so the caller's bytes stay usable.
    data: bytes.slice(),
    useWorkerFetch: false,
    disableFontFace: true,
    useSystemFonts: false,
    enableXfa: false,
    verbosity: 0,
  })
  try {
    let document: PdfJs.PDFDocumentProxy
    try {
      document = await task.promise
    } catch (error) {
      if (errorName(error) === 'PasswordException') {
        throw new Error(
          'This PDF is protected with a password. Remove the password and try again.',
          { cause: error },
        )
      }
      throw new Error('This file could not be read as a PDF.', { cause: error })
    }
    const items: PdfTextItem[] = []
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number)
      const top = page.view[3] ?? 0
      const content = await page.getTextContent()
      for (const item of content.items) {
        if (!('str' in item) || item.str.trim() === '') continue
        const [, , c = 0, d = 0, e = 0, f = 0] = item.transform as number[]
        items.push({
          page: number,
          x: e,
          y: top - f,
          width: item.width,
          height: item.height || Math.hypot(c, d),
          text: item.str,
        })
      }
    }
    if (items.length === 0) {
      throw new Error(
        'This PDF has no text layer; it is probably scanned. Only PDFs with selectable text can be converted.',
      )
    }
    return { pageCount: document.numPages, items }
  } finally {
    await task.destroy()
  }
}

/**
 * Reads a PDF with pdf.js, loaded only when first needed so the editor's
 * main bundle stays small. The worker script is bundled and served from the
 * app's own origin.
 */
export const readPdf: PdfReader = async (bytes) => {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return readPdfWith(pdfjs, bytes)
}
