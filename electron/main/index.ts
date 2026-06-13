import { app, BrowserWindow, ipcMain } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GoogleAuthService } from './googleAuth'
import { FileTokenStore } from './tokenStore'
import { SheetsApiClient } from './sheetsApi'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// .vite/build と dist の位置関係に依存するパス
process.env.APP_ROOT = path.join(__dirname, '../..')

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

let win: BrowserWindow | null = null

/**
 * OAuthクライアント情報。
 * 実際の値はGCPコンソールで発行したものを環境変数から読み込むこと。
 * 例: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 *
 * Step1〜2の動作確認時はダミー値でも起動するが、認証フローは
 * 実際のクライアントID/Secretが無いと完了しない。
 */
const authService = new GoogleAuthService(
  {
    clientId: process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  },
  new FileTokenStore(path.join(app.getPath('userData'), 'tokens.json')),
)

let sheetsClient: SheetsApiClient | null = null

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.mjs'),
    },
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
    win.webContents.openDevTools()
  } else {
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// --- IPC ハンドラ ---

/**
 * 起動時の認証状態確認。保存済みトークンがあれば自動ログインを試みる。
 */
ipcMain.handle('auth:restore', async () => {
  const restored = await authService.tryRestoreSession()
  if (restored) {
    sheetsClient = new SheetsApiClient(authService.getClient())
  }
  return { authenticated: restored }
})

/**
 * Google認証フローを開始する(ブラウザが開く)。
 */
ipcMain.handle('auth:login', async () => {
  try {
    await authService.authenticate()
    sheetsClient = new SheetsApiClient(authService.getClient())
    return { success: true }
  } catch (err) {
    console.error('認証に失敗しました', err)
    return { success: false, error: String(err) }
  }
})

ipcMain.handle('auth:logout', async () => {
  await authService.signOut()
  sheetsClient = null
  return { success: true }
})

ipcMain.handle('auth:status', () => {
  return { authenticated: authService.isAuthenticated() }
})

/**
 * 指定スプレッドシートのデータを取得する。
 */
ipcMain.handle('sheets:get', async (_event, spreadsheetId: string) => {
  if (!sheetsClient) {
    throw new Error('未認証です。先にログインしてください。')
  }
  return sheetsClient.getSpreadsheet(spreadsheetId)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.whenReady().then(createWindow)
