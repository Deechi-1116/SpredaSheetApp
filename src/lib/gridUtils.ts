/**
 * 0始まりの列インデックスをExcel/Sheets形式の列名 (A, B, ..., Z, AA, AB, ...) に変換する。
 */
export function columnIndexToLabel(index: number): string {
  let label = ''
  let n = index
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label
    n = Math.floor(n / 26) - 1
  }
  return label
}

/** セル位置を "A1" 形式の参照文字列に変換する */
export function cellPositionToA1(row: number, col: number): string {
  return `${columnIndexToLabel(col)}${row + 1}`
}

/** CellFormatのRgbColorをCSSのrgba()文字列に変換する */
export function rgbColorToCss(color: { red: number; green: number; blue: number; alpha?: number } | undefined): string | undefined {
  if (!color) return undefined
  const r = Math.round((color.red ?? 0) * 255)
  const g = Math.round((color.green ?? 0) * 255)
  const b = Math.round((color.blue ?? 0) * 255)
  const a = color.alpha ?? 1
  return `rgba(${r}, ${g}, ${b}, ${a})`
}
