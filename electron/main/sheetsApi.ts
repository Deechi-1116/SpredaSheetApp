import { google, sheets_v4 } from 'googleapis'
import type { OAuth2Client } from './googleAuth'
import type {
  Cell,
  CellFormat,
  RgbColor,
  Border,
  CellBorders,
  TextFormat,
  SheetData,
  SpreadsheetData,
} from '../../src/types/sheet'

/**
 * デフォルトのセルサイズ (Google Sheets標準)
 * APIレスポンスに pixelSize が無い場合のフォールバック値。
 */
const DEFAULT_ROW_HEIGHT = 21
const DEFAULT_COLUMN_WIDTH = 100

export class SheetsApiClient {
  private api: sheets_v4.Sheets

  constructor(authClient: OAuth2Client) {
    this.api = google.sheets({ version: 'v4', auth: authClient })
  }

  /**
   * 指定スプレッドシートの全シートのセル値・書式・行列サイズを取得し、
   * アプリ内部形式 (SpreadsheetData) に変換する。
   *
   * Step1〜2では読み取り専用のため、fields指定で必要な情報のみ取得し
   * レスポンスサイズを抑える。
   */
  async getSpreadsheet(spreadsheetId: string): Promise<SpreadsheetData> {
    const res = await this.api.spreadsheets.get({
      spreadsheetId,
      fields:
        'properties.title,' +
        'sheets(properties,' +
        'data(rowData(values(userEnteredValue,formattedValue,effectiveFormat))))',
    })

    const data = res.data
    const sheets: SheetData[] = (data.sheets ?? []).map((sheet) =>
      this.convertSheet(sheet),
    )

    return {
      spreadsheetId,
      title: data.properties?.title ?? '(無題)',
      sheets,
    }
  }

  private convertSheet(sheet: sheets_v4.Schema$Sheet): SheetData {
    const props = sheet.properties
    const grid = sheet.data?.[0]

    const rowCount = props?.gridProperties?.rowCount ?? 0
    const columnCount = props?.gridProperties?.columnCount ?? 0
    const frozenRowCount = props?.gridProperties?.frozenRowCount ?? 0
    const frozenColumnCount = props?.gridProperties?.frozenColumnCount ?? 0

    const rowData = grid?.rowData ?? []

    // セルの2次元配列を構築。APIレスポンスは存在するセルのみ返すため、
    // rowCount/columnCount分の配列を初期化してから埋める。
    const cellGrid: Cell[][] = []
    for (let r = 0; r < rowCount; r++) {
      const rowValues = rowData[r]?.values ?? []
      const row: Cell[] = []
      for (let c = 0; c < columnCount; c++) {
        const cellData = rowValues[c]
        row.push(this.convertCell(cellData))
      }
      cellGrid.push(row)
    }

    // 行高・列幅 (Step1ではAPIから個別取得していないため、
    // 後続のupdateDimensionProperties取得は別メソッドで対応予定。
    // ここではデフォルト値で初期化)
    const rowHeights = new Array(rowCount).fill(DEFAULT_ROW_HEIGHT)
    const columnWidths = new Array(columnCount).fill(DEFAULT_COLUMN_WIDTH)

    return {
      sheetId: props?.sheetId ?? 0,
      title: props?.title ?? '',
      rowCount,
      columnCount,
      rowHeights,
      columnWidths,
      frozenRowCount,
      frozenColumnCount,
      grid: cellGrid,
    }
  }

  private convertCell(cellData: sheets_v4.Schema$CellData | undefined): Cell {
    if (!cellData) {
      return { rawValue: null, formattedValue: '', format: null }
    }

    const entered = cellData.userEnteredValue
    let rawValue: Cell['rawValue'] = null
    if (entered) {
      if (entered.stringValue !== undefined) rawValue = entered.stringValue ?? null
      else if (entered.numberValue !== undefined) rawValue = entered.numberValue ?? null
      else if (entered.boolValue !== undefined) rawValue = entered.boolValue ?? null
      else if (entered.formulaValue !== undefined) rawValue = entered.formulaValue ?? null
    }

    return {
      rawValue,
      formattedValue: cellData.formattedValue ?? '',
      format: this.convertFormat(cellData.effectiveFormat),
    }
  }

  private convertFormat(
    fmt: sheets_v4.Schema$CellFormat | undefined,
  ): CellFormat | null {
    if (!fmt) return null

    const result: CellFormat = {}

    if (fmt.backgroundColor) {
      result.backgroundColor = this.convertColor(fmt.backgroundColor)
    }

    if (fmt.borders) {
      const borders: CellBorders = {}
      if (fmt.borders.top) borders.top = this.convertBorder(fmt.borders.top)
      if (fmt.borders.bottom) borders.bottom = this.convertBorder(fmt.borders.bottom)
      if (fmt.borders.left) borders.left = this.convertBorder(fmt.borders.left)
      if (fmt.borders.right) borders.right = this.convertBorder(fmt.borders.right)
      result.borders = borders
    }

    if (fmt.textFormat) {
      const tf: TextFormat = {}
      if (fmt.textFormat.fontFamily) tf.fontFamily = fmt.textFormat.fontFamily
      if (fmt.textFormat.fontSize) tf.fontSize = fmt.textFormat.fontSize
      if (fmt.textFormat.bold !== undefined) tf.bold = fmt.textFormat.bold ?? undefined
      if (fmt.textFormat.italic !== undefined) tf.italic = fmt.textFormat.italic ?? undefined
      if (fmt.textFormat.underline !== undefined) tf.underline = fmt.textFormat.underline ?? undefined
      if (fmt.textFormat.strikethrough !== undefined)
        tf.strikethrough = fmt.textFormat.strikethrough ?? undefined
      if (fmt.textFormat.foregroundColor)
        tf.foregroundColor = this.convertColor(fmt.textFormat.foregroundColor)
      result.textFormat = tf
    }

    if (fmt.horizontalAlignment) {
      result.horizontalAlignment = fmt.horizontalAlignment as CellFormat['horizontalAlignment']
    }
    if (fmt.verticalAlignment) {
      result.verticalAlignment = fmt.verticalAlignment as CellFormat['verticalAlignment']
    }
    if (fmt.wrapStrategy) {
      result.wrapStrategy = fmt.wrapStrategy as CellFormat['wrapStrategy']
    }
    if (fmt.numberFormat) {
      result.numberFormat = {
        type: fmt.numberFormat.type ?? 'TEXT',
        pattern: fmt.numberFormat.pattern ?? undefined,
      }
    }

    return result
  }

  private convertBorder(border: sheets_v4.Schema$Border): Border {
    return {
      style: (border.style as Border['style']) ?? 'NONE',
      color: border.color ? this.convertColor(border.color) : undefined,
    }
  }

  private convertColor(color: sheets_v4.Schema$Color): RgbColor {
    return {
      red: color.red ?? 0,
      green: color.green ?? 0,
      blue: color.blue ?? 0,
      alpha: color.alpha ?? undefined,
    }
  }
}
