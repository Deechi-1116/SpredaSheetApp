/**
 * Google Sheets API (spreadsheets.get) のレスポンスから
 * アプリ内部で扱いやすい形式に変換した型定義。
 *
 * 参考: https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets/cells#CellFormat
 */

export interface RgbColor {
  red: number
  green: number
  blue: number
  alpha?: number
}

export interface Border {
  style: 'NONE' | 'SOLID' | 'SOLID_MEDIUM' | 'SOLID_THICK' | 'DASHED' | 'DOTTED' | 'DOUBLE'
  color?: RgbColor
}

export interface CellBorders {
  top?: Border
  bottom?: Border
  left?: Border
  right?: Border
}

export interface TextFormat {
  fontFamily?: string
  fontSize?: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strikethrough?: boolean
  foregroundColor?: RgbColor
}

export type HorizontalAlign = 'LEFT' | 'CENTER' | 'RIGHT'
export type VerticalAlign = 'TOP' | 'MIDDLE' | 'BOTTOM'
export type WrapStrategy = 'OVERFLOW_CELL' | 'CLIP' | 'WRAP'

export interface NumberFormat {
  type: string
  pattern?: string
}

export interface CellFormat {
  backgroundColor?: RgbColor
  borders?: CellBorders
  textFormat?: TextFormat
  horizontalAlignment?: HorizontalAlign
  verticalAlignment?: VerticalAlign
  wrapStrategy?: WrapStrategy
  numberFormat?: NumberFormat
}

/**
 * 1セルを表す内部表現。
 * Step1〜2では value と format のみ使用し、
 * 数式は formattedValue をそのまま表示する(Sheets APIの計算結果に依存)。
 */
export interface Cell {
  /** ユーザーが入力した生の値・数式 (例: "=SUM(A1:A10)") */
  rawValue: string | number | boolean | null
  /** 表示用にフォーマットされた値 (例: "1,234円") */
  formattedValue: string
  /** セルの書式情報 */
  format: CellFormat | null
}

/**
 * シート1枚分のデータ。
 * grid[row][col] でアクセスする2次元配列。
 */
export interface SheetData {
  sheetId: number
  title: string
  rowCount: number
  columnCount: number
  /** 行の高さ(px)。インデックスは0始まり */
  rowHeights: number[]
  /** 列の幅(px)。インデックスは0始まり */
  columnWidths: number[]
  /** 固定行数 */
  frozenRowCount: number
  /** 固定列数 */
  frozenColumnCount: number
  /** grid[row][col] のセルデータ */
  grid: Cell[][]
}

export interface SpreadsheetData {
  spreadsheetId: string
  title: string
  sheets: SheetData[]
}

/** セル位置 (0始まり) */
export interface CellPosition {
  row: number
  col: number
}

/** 選択範囲。anchorは選択開始点、focusはShift操作で動く側 */
export interface SelectionRange {
  anchor: CellPosition
  focus: CellPosition
}
