import { useCallback, useEffect } from 'react'
import type { MoveDirection } from './useGridState'
import type { UseGridStateResult } from './useGridState'

const ARROW_KEY_TO_DIRECTION: Record<string, MoveDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

/**
 * グリッドコンテナにバインドするキーボードショートカットハンドラ。
 *
 * 対応キー (Step1〜2スコープ):
 * - 矢印キー / Shift+矢印 / Ctrl+矢印 / Ctrl+Shift+矢印
 * - Ctrl+Home / Ctrl+End
 * - F2 / Escape
 * - Tab / Enter (Shift併用含む)
 */
export function useGridKeyboard(grid: UseGridStateResult) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const direction = ARROW_KEY_TO_DIRECTION[e.key]

      // --- 編集モード中 ---
      if (grid.isEditing) {
        if (e.key === 'Escape') {
          e.preventDefault()
          grid.cancelEditing()
          return
        }
        if (e.key === 'Enter') {
          e.preventDefault()
          grid.confirmEditAndMove('Enter', e.shiftKey)
          return
        }
        if (e.key === 'Tab') {
          e.preventDefault()
          grid.confirmEditAndMove('Tab', e.shiftKey)
          return
        }
        // 編集中の矢印キー等はテキスト編集に委ねるため何もしない
        return
      }

      // --- 矢印キー系 ---
      if (direction) {
        e.preventDefault()

        if (e.ctrlKey && e.shiftKey) {
          grid.extendSelectionToDataEdge(direction)
        } else if (e.ctrlKey) {
          grid.jumpToDataEdge(direction)
        } else if (e.shiftKey) {
          grid.extendSelection(direction)
        } else {
          grid.moveActiveCell(direction)
        }
        return
      }

      // --- Ctrl+Home / Ctrl+End ---
      if (e.ctrlKey && e.key === 'Home') {
        e.preventDefault()
        grid.moveToSheetStart()
        return
      }
      if (e.ctrlKey && e.key === 'End') {
        e.preventDefault()
        grid.moveToSheetEnd()
        return
      }

      // --- F2: 編集モード開始 ---
      if (e.key === 'F2') {
        e.preventDefault()
        grid.startEditing()
        return
      }

      // --- Enter/Tab (非編集中): セル確定移動と同じ方向に移動 ---
      if (e.key === 'Enter') {
        e.preventDefault()
        grid.confirmEditAndMove('Enter', e.shiftKey)
        return
      }
      if (e.key === 'Tab') {
        e.preventDefault()
        grid.confirmEditAndMove('Tab', e.shiftKey)
        return
      }

      // --- 文字入力で編集モードへ (Excel互換: 直接入力で上書き編集開始) ---
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        grid.startEditing()
        return
      }
    },
    [grid],
  )

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])
}
