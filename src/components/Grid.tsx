import { useMemo, useRef, useEffect } from 'react'
import type { SheetData, CellPosition, SelectionRange, Cell } from '../types/sheet'
import { columnIndexToLabel, rgbColorToCss } from '../lib/gridUtils'
import type { UseGridStateResult } from '../hooks/useGridState'
import './Grid.css'

interface GridProps {
  sheet: SheetData
  grid: UseGridStateResult
}

/** 選択範囲を正規化し、min/maxの行・列を返す */
function normalizeRange(range: SelectionRange) {
  return {
    minRow: Math.min(range.anchor.row, range.focus.row),
    maxRow: Math.max(range.anchor.row, range.focus.row),
    minCol: Math.min(range.anchor.col, range.focus.col),
    maxCol: Math.max(range.anchor.col, range.focus.col),
  }
}

function isInRange(pos: CellPosition, range: SelectionRange): boolean {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range)
  return pos.row >= minRow && pos.row <= maxRow && pos.col >= minCol && pos.col <= maxCol
}

/** セル書式から表示用のインラインstyleを構築する */
function cellStyle(cell: Cell): React.CSSProperties {
  const style: React.CSSProperties = {}
  const fmt = cell.format
  if (!fmt) return style

  if (fmt.backgroundColor) {
    const bg = rgbColorToCss(fmt.backgroundColor)
    if (bg) style.backgroundColor = bg
  }

  if (fmt.textFormat) {
    const tf = fmt.textFormat
    if (tf.bold) style.fontWeight = 'bold'
    if (tf.italic) style.fontStyle = 'italic'
    const decorations: string[] = []
    if (tf.underline) decorations.push('underline')
    if (tf.strikethrough) decorations.push('line-through')
    if (decorations.length) style.textDecoration = decorations.join(' ')
    if (tf.fontSize) style.fontSize = `${tf.fontSize}px`
    if (tf.fontFamily) style.fontFamily = tf.fontFamily
    const color = rgbColorToCss(tf.foregroundColor)
    if (color) style.color = color
  }

  if (fmt.horizontalAlignment) {
    style.textAlign = fmt.horizontalAlignment.toLowerCase() as React.CSSProperties['textAlign']
  }

  return style
}

export function Grid({ sheet, grid }: GridProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const editInputRef = useRef<HTMLInputElement>(null)

  const { activeCell, selection, isEditing, selectCell } = grid

  // 編集モードに入ったらinputへフォーカス
  useEffect(() => {
    if (isEditing && editInputRef.current) {
      editInputRef.current.focus()
      editInputRef.current.select()
    } else {
      containerRef.current?.focus()
    }
  }, [isEditing])

  const columnLabels = useMemo(
    () => Array.from({ length: sheet.columnCount }, (_, i) => columnIndexToLabel(i)),
    [sheet.columnCount],
  )

  const activeCellValue = sheet.grid[activeCell.row]?.[activeCell.col]?.formattedValue ?? ''

  return (
    <div className="grid-container" ref={containerRef} tabIndex={0}>
      <table className="grid-table">
        <thead>
          <tr>
            <th className="grid-corner" />
            {columnLabels.map((label, colIndex) => (
              <th
                key={label}
                className="grid-col-header"
                style={{ width: sheet.columnWidths[colIndex], minWidth: sheet.columnWidths[colIndex] }}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.grid.map((row, rowIndex) => (
            <tr key={rowIndex} style={{ height: sheet.rowHeights[rowIndex] }}>
              <th className="grid-row-header">{rowIndex + 1}</th>
              {row.map((cell, colIndex) => {
                const pos: CellPosition = { row: rowIndex, col: colIndex }
                const isActive = activeCell.row === rowIndex && activeCell.col === colIndex
                const isSelected = !isActive && isInRange(pos, selection)

                const classNames = ['grid-cell']
                if (isActive) classNames.push('is-active')
                if (isSelected) classNames.push('is-selected')

                return (
                  <td
                    key={colIndex}
                    className={classNames.join(' ')}
                    style={cellStyle(cell)}
                    onClick={(e) => selectCell(pos, { ctrlKey: e.ctrlKey })}
                    onDoubleClick={() => grid.startEditing()}
                  >
                    {isActive && isEditing ? (
                      <input
                        ref={editInputRef}
                        className="grid-cell-input"
                        defaultValue={String(cell.rawValue ?? '')}
                        // Step1〜2は読み取り専用のため、入力結果のAPI反映は未実装。
                        // Tab/Enterでの確定移動ロジックのみ確認できる。
                        readOnly
                      />
                    ) : (
                      cell.formattedValue
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid-status-bar">
        <span>{`${columnIndexToLabel(activeCell.col)}${activeCell.row + 1}`}</span>
        <span>{activeCellValue}</span>
        {isEditing && <span>(編集モード)</span>}
      </div>
    </div>
  )
}
