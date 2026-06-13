import { useEffect, useState, useCallback } from 'react'
import { Grid } from './components/Grid'
import { useGridState } from './hooks/useGridState'
import { useGridKeyboard } from './hooks/useGridKeyboard'
import type { SpreadsheetData } from './types/sheet'
import './components/Grid.css'

/**
 * Step1〜2 マイルストーン:
 * Electronアプリ起動 -> Google認証 -> 指定スプレッドシートのデータをグリッド表示
 * 矢印キー・Shift・Ctrlを用いたExcel同様のセル移動・選択操作が可能
 * (書き込み・書式編集・編集確定のAPI反映は対象外)
 */

type AuthState = 'checking' | 'unauthenticated' | 'authenticated'

function App() {
  const [authState, setAuthState] = useState<AuthState>('checking')
  const [spreadsheetId, setSpreadsheetId] = useState('')
  const [spreadsheet, setSpreadsheet] = useState<SpreadsheetData | null>(null)
  const [activeSheetIndex, setActiveSheetIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const activeSheet = spreadsheet?.sheets[activeSheetIndex] ?? null
  const grid = useGridState({ sheet: activeSheet })

  useGridKeyboard(grid)

  // 起動時に保存済みトークンでの自動ログインを試みる
  useEffect(() => {
    window.electronAPI.auth.restore().then(({ authenticated }) => {
      setAuthState(authenticated ? 'authenticated' : 'unauthenticated')
    })
  }, [])

  const handleLogin = useCallback(async () => {
    setError(null)
    const result = await window.electronAPI.auth.login()
    if (result.success) {
      setAuthState('authenticated')
    } else {
      setError(result.error ?? '認証に失敗しました')
    }
  }, [])

  const handleLoadSheet = useCallback(async () => {
    if (!spreadsheetId.trim()) {
      setError('スプレッドシートIDを入力してください')
      return
    }
    setError(null)
    setLoading(true)
    try {
      const data = await window.electronAPI.sheets.get(spreadsheetId.trim())
      setSpreadsheet(data)
      setActiveSheetIndex(0)
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }, [spreadsheetId])

  if (authState === 'checking') {
    return <div className="app-message">認証状態を確認しています...</div>
  }

  if (authState === 'unauthenticated') {
    return (
      <div className="app-message">
        <h2>Googleアカウントでログイン</h2>
        <p>Google Sheetsへのアクセスを許可してください。</p>
        <button onClick={handleLogin}>Googleでログイン</button>
        {error && <p style={{ color: 'crimson' }}>{error}</p>}
      </div>
    )
  }

  return (
    <div className="app-shell">
      <div className="app-toolbar">
        <input
          type="text"
          placeholder="スプレッドシートIDを入力"
          value={spreadsheetId}
          onChange={(e) => setSpreadsheetId(e.target.value)}
          style={{ flex: 1, padding: '6px 8px', fontSize: 13 }}
        />
        <button onClick={handleLoadSheet} disabled={loading}>
          {loading ? '読込中...' : '読み込む'}
        </button>
        {spreadsheet && (
          <select
            value={activeSheetIndex}
            onChange={(e) => setActiveSheetIndex(Number(e.target.value))}
          >
            {spreadsheet.sheets.map((s, i) => (
              <option key={s.sheetId} value={i}>
                {s.title}
              </option>
            ))}
          </select>
        )}
        {error && <span style={{ color: 'crimson' }}>{error}</span>}
      </div>

      <div className="app-grid-area">
        {activeSheet ? (
          <Grid sheet={activeSheet} grid={grid} />
        ) : (
          <div className="app-message">
            スプレッドシートIDを入力して「読み込む」を押してください。
          </div>
        )}
      </div>
    </div>
  )
}

export default App
