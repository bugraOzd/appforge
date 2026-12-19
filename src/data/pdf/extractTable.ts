/**
 * Rebuilds a table from the positioned text of a PDF. A text-based PDF has
 * no rows or columns, only pieces of text drawn at coordinates, so the
 * table is inferred: pieces at the same height form a line, pieces close
 * together on a line form a cell, and x-ranges that are empty on almost
 * every line separate the columns.
 *
 * Everything here is pure and free of pdf.js, so it is tested on plain arrays.
 */

/** One piece of text on a page. Coordinates are in PDF points, `y` measured down from the top. */
export interface PdfTextItem {
  /** 1-based page number. */
  page: number
  x: number
  y: number
  width: number
  /** The text height (about the font size). */
  height: number
  text: string
}

export interface ExtractOptions {
  /** First and last page to read, 1-based and inclusive. Missing: all pages. */
  pages?: { from: number; to: number }
  /** The smallest horizontal gap, in points, that separates two cells on a line. */
  minColumnGap?: number
  /** Append a line with an empty first column and no numbers to the row above. */
  joinWrappedLines?: boolean
}

export const DEFAULT_MIN_COLUMN_GAP = 8

/** A cell before it is placed in a column. */
interface Cell {
  x0: number
  x1: number
  text: string
}

interface Line {
  page: number
  y: number
  height: number
  cells: Cell[]
}

/** A line with its cells placed in columns. */
interface PlacedRow {
  page: number
  y: number
  height: number
  cells: string[]
}

/** A column as an x-range. */
interface Column {
  x0: number
  x1: number
}

/** The share of lines allowed to cross a gap between columns, such as a title above the table. */
const GAP_NOISE = 0.1

/** Groups items into lines: items whose baselines are closer than half the text height. */
export function groupLines(items: readonly PdfTextItem[], minColumnGap: number): Line[] {
  const sorted = items
    .filter((item) => item.text.trim() !== '')
    .sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x)
  const groups: PdfTextItem[][] = []
  for (const item of sorted) {
    const current = groups.at(-1)
    const first = current?.[0]
    const tolerance = Math.max(1, (first?.height ?? item.height) / 2)
    if (current && first && first.page === item.page && Math.abs(item.y - first.y) <= tolerance) {
      current.push(item)
    } else {
      groups.push([item])
    }
  }
  return groups.map((group) => ({
    page: group[0]?.page ?? 0,
    y: group[0]?.y ?? 0,
    height: Math.max(...group.map((item) => item.height)),
    cells: splitCells(group, minColumnGap),
  }))
}

/**
 * Joins the items of one line into cells. Items closer than `minColumnGap`
 * join; a gap wider than a fraction of the text height becomes a space, as
 * PDFs often draw each word as its own item.
 */
function splitCells(line: readonly PdfTextItem[], minColumnGap: number): Cell[] {
  const items = [...line].sort((a, b) => a.x - b.x)
  const cells: Cell[] = []
  for (const item of items) {
    const text = item.text.trim()
    const last = cells.at(-1)
    const gap = last ? item.x - last.x1 : Infinity
    if (last && gap < minColumnGap) {
      const space = gap > item.height * 0.15 && !last.text.endsWith(' ') ? ' ' : ''
      last.text += space + text
      last.x1 = Math.max(last.x1, item.x + item.width)
    } else {
      cells.push({ x0: item.x, x1: item.x + item.width, text })
    }
  }
  return cells
}

/**
 * Finds the columns: x-ranges covered by cells on more than a few lines.
 * Only lines with two or more cells count, as a one-cell line such as a
 * title says nothing about columns; ranges that only a few lines cross
 * still count as gaps.
 */
export function findColumns(allLines: readonly Line[], minColumnGap: number): Column[] {
  const multi = allLines.filter((line) => line.cells.length >= 2)
  const lines = multi.length > 0 ? multi : allLines
  const cells = lines.flatMap((line) => line.cells)
  if (cells.length === 0) return []
  const start = Math.floor(Math.min(...cells.map((cell) => cell.x0)))
  const end = Math.ceil(Math.max(...cells.map((cell) => cell.x1)))
  // How many lines have text over each 1-point slice of the page.
  const coverage = new Array<number>(end - start + 1).fill(0)
  for (const line of lines) {
    const covered = new Set<number>()
    for (const cell of line.cells) {
      for (let x = Math.floor(cell.x0); x < Math.ceil(cell.x1); x += 1) covered.add(x - start)
    }
    for (const index of covered) coverage[index] = (coverage[index] ?? 0) + 1
  }
  const noise = Math.floor(lines.length * GAP_NOISE)

  const columns: Column[] = []
  let open: number | null = null
  coverage.forEach((count, index) => {
    if (count > noise && open === null) open = index
    if (count <= noise && open !== null) {
      columns.push({ x0: open + start, x1: index + start })
      open = null
    }
  })
  if (open !== null) columns.push({ x0: open + start, x1: coverage.length + start })

  // A gap narrower than the column gap is a space between words, not between columns.
  const merged: Column[] = []
  for (const column of columns) {
    const last = merged.at(-1)
    if (last && column.x0 - last.x1 < minColumnGap) last.x1 = column.x1
    else merged.push({ ...column })
  }
  return merged
}

/** How far `x` is from a column; 0 inside it. */
function distance(x: number, column: Column): number {
  return x < column.x0 ? column.x0 - x : x > column.x1 ? x - column.x1 : 0
}

/**
 * Places each cell in the column where it starts (or the nearest one), so a
 * title that runs across several columns stays in the first.
 */
function placeCells(line: Line, columns: readonly Column[]): string[] {
  const row = columns.map(() => '')
  for (const cell of line.cells) {
    let best = 0
    columns.forEach((column, index) => {
      const current = columns[best]
      if (current && distance(cell.x0, column) < distance(cell.x0, current)) best = index
    })
    row[best] = row[best] ? `${row[best]} ${cell.text}` : cell.text
  }
  return row
}

const NUMBER = /^[-−+(]?\s*[€$£¥₺]?\s*\d[\d.,'\s]*\s*[€$£¥₺]?\)?\s*(-|CR|DR)?$/i

/** Whether a cell looks like an amount, a count or a date, rather than words. */
export function looksNumeric(text: string): boolean {
  return NUMBER.test(text.trim()) || /^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(text.trim())
}

/** A line that continues the row above: nothing in the first column and only words. */
function isContinuation(row: readonly string[]): boolean {
  const [first, ...rest] = row
  return (
    first === '' &&
    rest.some((cell) => cell !== '') &&
    rest.every((cell) => cell === '' || !looksNumeric(cell))
  )
}

/**
 * Appends continuation lines to the row above. Only a line right below it
 * counts, so a page footer far down the page stays a row of its own.
 */
function joinWrapped(rows: readonly PlacedRow[]): PlacedRow[] {
  const result: PlacedRow[] = []
  for (const row of rows) {
    const previous = result.at(-1)
    const adjacent =
      previous !== undefined &&
      previous.page === row.page &&
      row.y - previous.y <= 2 * Math.max(previous.height, row.height)
    if (previous && adjacent && isContinuation(row.cells)) {
      row.cells.forEach((cell, index) => {
        if (cell !== '') {
          previous.cells[index] = previous.cells[index] ? `${previous.cells[index]} ${cell}` : cell
        }
      })
      previous.y = row.y
    } else {
      result.push({ ...row, cells: [...row.cells] })
    }
  }
  return result
}

/**
 * Lines above the table, such as a bank's name or account details, become
 * one-cell rows. The CSV reader then sees them as lines to skip rather than
 * as the header. The table starts at the first row that fills as many
 * cells as the fullest row, which is usually the header.
 */
function collapsePreamble(rows: readonly string[][]): string[][] {
  const filled = (row: readonly string[]) => row.filter((cell) => cell !== '')
  const widest = Math.max(0, ...rows.map((row) => filled(row).length))
  const start = rows.findIndex((row) => filled(row).length === widest)
  if (start <= 0) return rows.map((row) => [...row])
  return [
    ...rows.slice(0, start).map((row) => [filled(row).join(' ')]),
    ...rows.slice(start).map((row) => [...row]),
  ]
}

/**
 * The header repeated at the top of every page: the first row with two or
 * more filled cells that also appears on each other page. Later copies are
 * dropped. A table on one page has nothing to drop.
 */
function dropRepeatedHeaders(rows: readonly PlacedRow[]): PlacedRow[] {
  const pages = new Set(rows.map((row) => row.page))
  const key = (cells: readonly string[]) => JSON.stringify(cells)
  const header =
    pages.size < 2
      ? undefined
      : rows.find((row) => {
          if (row.cells.filter((cell) => cell !== '').length < 2) return false
          const onPages = new Set(
            rows.filter((other) => key(other.cells) === key(row.cells)).map((other) => other.page),
          )
          return onPages.size === pages.size
        })
  if (header === undefined) return [...rows]
  const headerKey = key(header.cells)
  return rows.filter((row) => row === header || key(row.cells) !== headerKey)
}

/**
 * Drops page furniture: one-cell lines that appear on every page once digits
 * are ignored, such as "Page 1 of 3" or a running title. Lines with two or
 * more filled cells are never dropped here, so a transaction stays.
 */
function dropPageFurniture(rows: readonly PlacedRow[]): PlacedRow[] {
  const pages = new Set(rows.map((row) => row.page))
  if (pages.size < 2) return [...rows]
  const pattern = (row: PlacedRow) => row.cells.join('\u0000').replace(/\d+/g, '#')
  const single = (row: PlacedRow) => row.cells.filter((cell) => cell !== '').length === 1
  const pagesOf = new Map<string, Set<number>>()
  for (const row of rows.filter(single)) {
    const seen = pagesOf.get(pattern(row)) ?? new Set<number>()
    seen.add(row.page)
    pagesOf.set(pattern(row), seen)
  }
  return rows.filter((row) => !single(row) || pagesOf.get(pattern(row))?.size !== pages.size)
}

/** The page numbers present in the items, in order. */
export function pageNumbers(items: readonly PdfTextItem[]): number[] {
  return [...new Set(items.map((item) => item.page))].sort((a, b) => a - b)
}

/**
 * Rebuilds a table from positioned PDF text. Returns rows of cell text, one
 * entry per column, except lines above the table (a title, account
 * details), which come first as one-cell rows for the CSV reader to skip.
 */
export function extractTable(
  items: readonly PdfTextItem[],
  options: ExtractOptions = {},
): string[][] {
  const minColumnGap = options.minColumnGap ?? DEFAULT_MIN_COLUMN_GAP
  const { pages } = options
  const selected = pages
    ? items.filter((item) => item.page >= pages.from && item.page <= pages.to)
    : items
  const lines = groupLines(selected, minColumnGap)
  const columns = findColumns(lines, minColumnGap)
  if (columns.length === 0) return []
  const placed = lines.map((line) => ({ ...line, cells: placeCells(line, columns) }))
  const rows = dropPageFurniture(dropRepeatedHeaders(placed))
  const joined = (options.joinWrappedLines ?? true) ? joinWrapped(rows) : rows
  return collapsePreamble(joined.map((row) => row.cells))
}
