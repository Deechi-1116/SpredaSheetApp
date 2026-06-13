/**
 * リフレッシュトークン等の安全な保存を抽象化するインターフェース。
 *
 * 本番環境では keytar (OSのcredential store: macOS Keychain /
 * Windows Credential Vault / libsecret) を使った実装に差し替える。
 *
 * このサンドボックス環境ではネイティブモジュールのビルドができないため、
 * 開発用にファイルベースの簡易実装を用意している。
 * ローカル開発環境では `npm install keytar` 後に KeytarTokenStore に
 * 切り替えること。
 */

export interface TokenStore {
  getToken(account: string): Promise<string | null>
  setToken(account: string, token: string): Promise<void>
  deleteToken(account: string): Promise<void>
}

const SERVICE_NAME = 'sheets-excel-app'

/**
 * 開発用: ファイルベースのトークン保存実装。
 * 本番では絶対に使用しないこと(平文保存のため)。
 */
export class FileTokenStore implements TokenStore {
  private filePath: string

  constructor(filePath: string) {
    this.filePath = filePath
  }

  private async readAll(): Promise<Record<string, string>> {
    const fs = await import('node:fs/promises')
    try {
      const data = await fs.readFile(this.filePath, 'utf-8')
      return JSON.parse(data)
    } catch {
      return {}
    }
  }

  private async writeAll(data: Record<string, string>): Promise<void> {
    const fs = await import('node:fs/promises')
    await fs.writeFile(this.filePath, JSON.stringify(data, null, 2), 'utf-8')
  }

  async getToken(account: string): Promise<string | null> {
    const all = await this.readAll()
    return all[account] ?? null
  }

  async setToken(account: string, token: string): Promise<void> {
    const all = await this.readAll()
    all[account] = token
    await this.writeAll(all)
  }

  async deleteToken(account: string): Promise<void> {
    const all = await this.readAll()
    delete all[account]
    await this.writeAll(all)
  }
}

/**
 * 本番用: keytar (OS credential store) を使った実装。
 *
 * 使用するには package.json に keytar を追加し、
 * 下記のコメントを解除する。
 *
 * ```ts
 * import keytar from 'keytar'
 *
 * export class KeytarTokenStore implements TokenStore {
 *   async getToken(account: string): Promise<string | null> {
 *     return keytar.getPassword(SERVICE_NAME, account)
 *   }
 *
 *   async setToken(account: string, token: string): Promise<void> {
 *     await keytar.setPassword(SERVICE_NAME, account, token)
 *   }
 *
 *   async deleteToken(account: string): Promise<void> {
 *     await keytar.deletePassword(SERVICE_NAME, account)
 *   }
 * }
 * ```
 */
export { SERVICE_NAME }
