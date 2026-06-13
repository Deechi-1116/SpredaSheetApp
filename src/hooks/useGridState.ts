import { useCallback, useState } from 'react'
import type { Cell, CellPosition, SelectionRange, SheetData } from '../types/sheet'

/**
 * Excel風のセル移動・選択・編集モードを管理するフック。
 *
 * 対応ショートカット (Step1〜2スコープ):
 * - 矢印キー: セル移動
 * - Shift+矢印: 選択範囲拡張
 * - Ctrl+矢印: データ端へジャンプ
 * - Ctrl+Shift+矢印: データ端まで選択拡張
 * - Ctrl+Home/End: シート先頭/末尾移動
 * - F2: 編集モード切替
 * - Tab/Enter: 確定後の移動方向
 * - Ctrl+クリック: 複数範囲選択 (将来拡張用に型のみ用意)
 */

export type MoveDirection = 'up' | 'down' | 'left' | 'right'

interface UseGridStateOptions {
  sheet: SheetData | null
}

export interface UseGridStateResult {
  activeCell: CellPosition
  selection: SelectionRange
  /** Ctrl+クリックで追加された範囲 (アクティブな選択範囲は含まない) */
  additionalSelections: SelectionRange[]
  isEditing: boolean

  /** クリックでアクティブセルを設定し、選択範囲をリセットする */
  selectCell: (pos: CellPosition, options?: { ctrlKey?: boolean }) => void

  /** 矢印キーでの移動 (選択範囲はリセットされアクティブセルに一致) */
  moveActiveCell: (direction: MoveDirection) => void

  /** Shift+矢印での選択範囲拡張 (focus側を移動) */
  extendSelection: (direction: MoveDirection) => void

  /** Ctrl+矢印: データ端へジャンプ (アクティブセルを移動) */
  jumpToDataEdge: (direction: MoveDirection) => void

  /** Ctrl+Shift+矢印: データ端まで選択拡張 */
  extendSelectionToDataEdge: (direction: MoveDirection) => void

  /** Ctrl+Home: シート先頭(A1)へ移動 */
  moveToSheetStart: () => void

  /** Ctrl+End: データ末尾セルへ移動 */
  moveToSheetEnd: () => void

  /** F2: 編集モードに入る */
  startEditing: () => void

  /** 編集確定 (Tab/Enter) 後の移動 */
  confirmEditAndMove: (key: 'Enter' | 'Tab', shiftKey: boolean) => void

  /** 編集キャンセル (Esc) */
  cancelEditing: () => void
}

const ORIGIN: CellPosition = { row: 0, col: 0 }

export function useGridState({ sheet }: UseGridStateOptions): UseGridStateResult {
  const [activeCell, setActiveCell] = useState<CellPosition>(ORIGIN)
  const [selection, setSelection] = useState<SelectionRange>({
    anchor: ORIGIN,
    focus: ORIGIN,
  })
  const [additionalSelections, setAdditionalSelections] = useState<SelectionRange[]>([])
  const [isEditing, setIsEditing] = useState(false)

  const maxRow = sheet ? sheet.rowCount - 1 : 0
  const maxCol = sheet ? sheet.columnCount - 1 : 0

  /** 範囲外に出ないようclamp */
  const clamp = useCallback(
    (pos: CellPosition): CellPosition => ({
      row: Math.min(Math.max(pos.row, 0), maxRow),
      col: Math.min(Math.max(pos.col, 0), maxCol),
    }),
    [maxRow, maxCol],
  )

  const directionDelta = (direction: MoveDirection): CellPosition => {
    switch (direction) {
      case 'up':
        return { row: -1, col: 0 }
      case 'down':
        return { row: 1, col: 0 }
      case 'left':
        return { row: 0, col: -1 }
      case 'right':
        return { row: 0, col: 1 }
    }
  }

  const isCellEmpty = useCallback(
    (pos: CellPosition): boolean => {
      if (!sheet) return true
      if (pos.row < 0 || pos.row > maxRow || pos.col < 0 || pos.col > maxCol) return true
      const cell: Cell | undefined = sheet.grid[pos.row]?.[pos.col]
      if (!cell) return true
      return cell.rawValue === null || cell.rawValue === ''
    },
    [sheet, maxRow, maxCol],
  )

  /**
   * Excelの「データ端へジャンプ (Ctrl+矢印)」の挙動を再現する。
   *
   * 仕様 (Excelの実際の挙動に基づく4パターン):
   * 1. 現在セルが空、かつ次のセルも空 -> シート端まで移動
   * 2. 現在セルが空、かつ次のセルにデータあり -> 最初にデータがあるセルへ移動
   * 3. 現在セルにデータあり、かつ次のセルが空 -> 空セルが続く間移動し、
   *    次にデータがあるセルの直前(=最後の空セル)で止まる。
   *    データが見つからない場合はシート端まで移動。
   * 4. 現在セルにデータあり、かつ次のセルにもデータあり -> データが続く間移動し、
   *    データの切れ目(最後のデータセル)で止まる。
   */
  const findDataEdge = useCallback(
    (from: CellPosition, direction: MoveDirection): CellPosition => {
      const delta = directionDelta(direction)
      const sheetEdge: CellPosition = {
        row: delta.row === -1 ? 0 : delta.row === 1 ? maxRow : from.row,
        col: delta.col === -1 ? 0 : delta.col === 1 ? maxCol : from.col,
      }

      const next = clamp({ row: from.row + delta.row, col: from.col + delta.col })
      // すでに端にいる場合
      if (next.row === from.row && next.col === from.col) {
        return from
      }

      const currentEmpty = isCellEmpty(from)
      const nextEmpty = isCellEmpty(next)

      if (currentEmpty && nextEmpty) {
        // パターン1: シート端まで移動
        return sheetEdge
      }

      if (currentEmpty && !nextEmpty) {
        // パターン2: 最初にデータがあるセルまで移動
        return next
      }

      // パターン3・4: 隣接セルを走査
      let cursor = next
      let cursorEmpty = isCellEmpty(cursor)

      if (!currentEmpty && cursorEmpty) {
        // パターン3: 空セルが続く間進み、データが見つかればその直前で止まる
        let last = from
        while (!(cursor.row === last.row && cursor.col === last.col)) {
          if (!cursorEmpty) {
            return last
          }
          last = cursor
          cursor = clamp({ row: cursor.row + delta.row, col: cursor.col + delta.col })
          cursorEmpty = isCellEmpty(cursor)
        }
        // データが見つからずシート端まで到達
        return sheetEdge
      }

      // パターン4: データが続く間進み、最後にデータがあったセルで止まる
      let last = from
      while (!(cursor.row === last.row && cursor.col === last.col)) {
        cursorEmpty = isCellEmpty(cursor)
        if (cursorEmpty) {
          return last
        }
        last = cursor
        cursor = clamp({ row: cursor.row + delta.row, col: cursor.col + delta.col })
      }
      return sheetEdge
    },
    [clamp, isCellEmpty, maxRow, maxCol],
  )

  const selectCell = useCallback(
    (pos: CellPosition, options?: { ctrlKey?: boolean }) => {
      const clamped = clamp(pos)

      if (options?.ctrlKey) {
        // 現在の選択範囲を確定し、新しい範囲を開始する
        setAdditionalSelections((prev) => [...prev, selection])
      } else {
        setAdditionalSelections([])
      }

      setActiveCell(clamped)
      setSelection({ anchor: clamped, focus: clamped })
      setIsEditing(false)
    },
    [clamp, selection],
  )

  const moveActiveCell = useCallback(
    (direction: MoveDirection) => {
      const delta = directionDelta(direction)
      const next = clamp({ row: activeCell.row + delta.row, col: activeCell.col + delta.col })
      setActiveCell(next)
      setSelection({ anchor: next, focus: next })
      setAdditionalSelections([])
      setIsEditing(false)
    },
    [activeCell, clamp],
  )

  const extendSelection = useCallback(
    (direction: MoveDirection) => {
      const delta = directionDelta(direction)
      setSelection((prev) => ({
        anchor: prev.anchor,
        focus: clamp({ row: prev.focus.row + delta.row, col: prev.focus.col + delta.col }),
      }))
    },
    [clamp],
  )

  const jumpToDataEdge = useCallback(
    (direction: MoveDirection) => {
      const target = findDataEdge(activeCell, direction)
      setActiveCell(target)
      setSelection({ anchor: target, focus: target })
      setAdditionalSelections([])
      setIsEditing(false)
    },
    [activeCell, findDataEdge],
  )

  const extendSelectionToDataEdge = useCallback(
    (direction: MoveDirection) => {
      setSelection((prev) => {
        const target = findDataEdge(prev.focus, direction)
        return { anchor: prev.anchor, focus: target }
      })
    },
    [findDataEdge],
  )

  const moveToSheetStart = useCallback(() => {
    selectCell(ORIGIN)
  }, [selectCell])

  const moveToSheetEnd = useCallback(() => {
    if (!sheet) {
      selectCell(ORIGIN)
      return
    }
    // データが存在する最終行・最終列を探索する
    let lastRow = 0
    let lastCol = 0
    for (let r = 0; r < sheet.rowCount; r++) {
      for (let c = 0; c < sheet.columnCount; c++) {
        const cell = sheet.grid[r]?.[c]
        if (cell && cell.rawValue !== null && cell.rawValue !== '') {
          if (r > lastRow) lastRow = r
          if (c > lastCol) lastCol = c
        }
      }
    }
    selectCell({ row: lastRow, col: lastCol })
  }, [sheet, selectCell])

  const startEditing = useCallback(() => {
    setIsEditing(true)
  }, [])

  const cancelEditing = useCallback(() => {
    setIsEditing(false)
  }, [])

  /**
   * Tab/Enterでの編集確定後の移動方向。
   * - Enter: 下へ移動 (Shift+Enter: 上へ)
   * - Tab: 右へ移動 (Shift+Tab: 左へ)
   */
  const confirmEditAndMove = useCallback(
    (key: 'Enter' | 'Tab', shiftKey: boolean) => {
      setIsEditing(false)

      let direction: MoveDirection
      if (key === 'Enter') {
        direction = shiftKey ? 'up' : 'down'
      } else {
        direction = shiftKey ? 'left' : 'right'
      }

      const delta = directionDelta(direction)
      const next = clamp({ row: activeCell.row + delta.row, col: activeCell.col + delta.col })
      setActiveCell(next)
      setSelection({ anchor: next, focus: next })
    },
    [activeCell, clamp],
  )

  return {
    activeCell,
    selection,
    additionalSelections,
    isEditing,
    selectCell,
    moveActiveCell,
    extendSelection,
    jumpToDataEdge,
    extendSelectionToDataEdge,
    moveToSheetStart,
    moveToSheetEnd,
    startEditing,
    confirmEditAndMove,
    cancelEditing,
  }
}
