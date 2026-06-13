import { google } from 'googleapis'
import http from 'node:http'
import { URL } from 'node:url'
import { shell } from 'electron'
import type { TokenStore } from './tokenStore'

/** googleapis経由のOAuth2クライアント型 (google-auth-libraryの重複バージョン問題を避ける) */
export type OAuth2Client = InstanceType<typeof google.auth.OAuth2>

/**
 * Google OAuth2.0 デスクトップアプリフロー (loopback redirect)。
 *
 * 1. ローカルに一時的なHTTPサーバーを立てる (例: http://127.0.0.1:PORT)
 * 2. このURLをredirect_uriとして認可URLをブラウザで開く
 * 3. ユーザーがGoogleでログイン・許可すると、ブラウザがloopbackへリダイレクトされ
 *    認可コードがクエリパラメータとして渡る
 * 4. 認可コードをアクセストークン/リフレッシュトークンに交換
 * 5. リフレッシュトークンをTokenStoreに保存
 *
 * GCPでOAuthクライアントID(種類: デスクトップアプリ)を作成し、
 * CLIENT_ID / CLIENT_SECRET を環境変数または設定ファイルから読み込むこと。
 */

const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/userinfo.email',
]

const ACCOUNT_KEY = 'default-user'

export interface AuthConfig {
  clientId: string
  clientSecret: string
}

export class GoogleAuthService {
  private oauth2Client: OAuth2Client | null = null
  private config: AuthConfig
  private tokenStore: TokenStore

  constructor(config: AuthConfig, tokenStore: TokenStore) {
    this.config = config
    this.tokenStore = tokenStore
  }

  /**
   * 起動時に呼び出す。保存済みのリフレッシュトークンがあれば復元する。
   * 認証済みであればtrueを返す。
   */
  async tryRestoreSession(): Promise<boolean> {
    const refreshToken = await this.tokenStore.getToken(ACCOUNT_KEY)
    if (!refreshToken) return false

    const client = this.createClient()
    client.setCredentials({ refresh_token: refreshToken })

    try {
      // トークンが有効かどうかを確認するため軽量なリフレッシュを試みる
      await client.getAccessToken()
      this.oauth2Client = client
      return true
    } catch (err) {
      console.error('保存済みトークンの復元に失敗しました', err)
      await this.tokenStore.deleteToken(ACCOUNT_KEY)
      return false
    }
  }

  /**
   * ブラウザでGoogle認証フローを開始し、完了まで待機する。
   */
  async authenticate(): Promise<void> {
    const { server, port, codePromise } = await this.startLoopbackServer()

    const client = this.createClient(`http://127.0.0.1:${port}`)

    const authUrl = client.generateAuthUrl({
      access_type: 'offline', // リフレッシュトークンを取得するために必須
      scope: SCOPES,
      prompt: 'consent', // 毎回リフレッシュトークンを発行させる
    })

    await shell.openExternal(authUrl)

    const code = await codePromise
    server.close()

    const { tokens } = await client.getToken(code)
    client.setCredentials(tokens)

    if (tokens.refresh_token) {
      await this.tokenStore.setToken(ACCOUNT_KEY, tokens.refresh_token)
    }

    this.oauth2Client = client
  }

  async signOut(): Promise<void> {
    await this.tokenStore.deleteToken(ACCOUNT_KEY)
    this.oauth2Client = null
  }

  isAuthenticated(): boolean {
    return this.oauth2Client !== null
  }

  getClient(): OAuth2Client {
    if (!this.oauth2Client) {
      throw new Error('未認証です。先にauthenticate()を呼んでください。')
    }
    return this.oauth2Client
  }

  private createClient(redirectUri?: string): OAuth2Client {
    return new google.auth.OAuth2(
      this.config.clientId,
      this.config.clientSecret,
      redirectUri,
    )
  }

  /**
   * 127.0.0.1上の空きポートでHTTPサーバーを起動し、
   * 認可コードを受け取るPromiseを返す。
   */
  private startLoopbackServer(): Promise<{
    server: http.Server
    port: number
    codePromise: Promise<string>
  }> {
    return new Promise((resolveOuter, rejectOuter) => {
      let resolveCode: (code: string) => void
      let rejectCode: (err: Error) => void

      const codePromise = new Promise<string>((res, rej) => {
        resolveCode = res
        rejectCode = rej
      })

      const server = http.createServer((req, res) => {
        if (!req.url) return

        const url = new URL(req.url, `http://127.0.0.1`)
        const code = url.searchParams.get('code')
        const error = url.searchParams.get('error')

        if (error) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end('<h1>認証に失敗しました</h1><p>このウィンドウを閉じてください。</p>')
          rejectCode(new Error(`OAuth error: ${error}`))
          return
        }

        if (code) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end('<h1>認証が完了しました</h1><p>このウィンドウを閉じてアプリに戻ってください。</p>')
          resolveCode(code)
          return
        }

        res.writeHead(404)
        res.end()
      })

      server.on('error', rejectOuter)

      // ポート0で空きポートを自動割り当て
      server.listen(0, '127.0.0.1', () => {
        const address = server.address()
        if (address && typeof address === 'object') {
          resolveOuter({ server, port: address.port, codePromise })
        } else {
          rejectOuter(new Error('Loopbackサーバーのポート取得に失敗しました'))
        }
      })
    })
  }
}
