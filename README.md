# Sheets Excel風エディタ (Step1〜2)

Google スプレッドシートを Excel に近いキーボード操作で扱うための Electron デスクトップアプリ。
本リポジトリは **Step1〜2(基盤 + セル移動・選択)** の実装。

## 実装済みの機能 (Step1〜2スコープ)

### 基盤
- Electron + React + TypeScript
- Google OAuth2.0 デスクトップアプリフロー (loopback redirect)
- `spreadsheets.get` によるセル値・書式の取得 → 2次元配列としてReact stateに保持
- 行・列ヘッダー付きグリッド表示(罫線色・背景色・フォント・文字色等の書式反映)

### セル移動・選択 (Excel互換キーボード操作)
| キー | 動作 |
| --- | --- |
| 矢印キー | アクティブセル移動 |
| Shift+矢印 | 選択範囲拡張 |
| Ctrl+矢印 | データ端へジャンプ |
| Ctrl+Shift+矢印 | データ端まで選択拡張 |
| Ctrl+Home | シート先頭 (A1) へ |
| Ctrl+End | データ末尾セルへ |
| F2 | 編集モード切替 |
| Tab / Enter | 確定後の移動方向 (Shift併用で逆方向) |
| Ctrl+クリック | 複数範囲選択 |

> 注: 書き込み(API更新)・書式編集・編集確定のAPI反映は **Step3以降** の対象。
> 現状は読み取り専用 + ナビゲーションのみ。

## セットアップ

### 1. 依存インストール
```bash
npm install
```

> **keytar について**: 本番ではリフレッシュトークンをOSのcredential storeに保存するため
> keytar を使う。ネイティブビルドが必要なので、ビルドツール (Python, C++コンパイラ) が
> 必要。インストール後 `electron/main/tokenStore.ts` の `KeytarTokenStore` を有効化し、
> `index.ts` で `FileTokenStore` から差し替えること。
> 開発中は FileTokenStore (平文ファイル保存) のままでも動作する。

```bash
npm install keytar   # 本番用
```

### 2. GCPでOAuthクライアントID発行
1. https://console.cloud.google.com でプロジェクト作成
2. 「APIとサービス」→「ライブラリ」→ **Google Sheets API** を有効化
3. 「認証情報」→「認証情報を作成」→「OAuthクライアントID」
4. アプリケーションの種類: **デスクトップアプリ**
5. 発行された クライアントID / クライアントシークレット を控える

### 3. 環境変数設定
プロジェクトルートに `.env` を作成 (または起動時に環境変数で渡す):
```
GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=xxxxxxxx
```

> 注: 現状の `index.ts` は `process.env` から直接読む。`.env` を使う場合は
> `dotenv` を導入するか、シェルで `export` してから起動する。

### 4. 起動
```bash
npm run dev
```
Electronアプリが起動 → 「Googleでログイン」→ ブラウザで認証 →
スプレッドシートIDを入力して「読み込む」。

> スプレッドシートIDは URL の `/d/` と `/edit` の間の文字列:
> `https://docs.google.com/spreadsheets/d/【ここがID】/edit`

## ディレクトリ構成
```
electron/
  main/
    index.ts        … メインプロセス・IPCハンドラ
    googleAuth.ts   … OAuth2.0 loopback認証
    sheetsApi.ts    … Sheets API取得・型変換
    tokenStore.ts   … トークン保存の抽象化
  preload/
    index.ts        … contextBridgeでAPI公開
src/
  types/sheet.ts        … 共有型定義
  hooks/
    useGridState.ts     … セル移動・選択・編集状態の中核ロジック
    useGridKeyboard.ts   … キーボードイベントのマッピング
  components/
    Grid.tsx / Grid.css … グリッド描画
  lib/gridUtils.ts      … 列名変換・色変換
  App.tsx               … 認証・読込・グリッド統合
```

## Step3以降の拡張ポイント (設計上の布石)
- **Undo/Redo**: `useGridState` の編集確定ロジックで操作を記録できる構造にしてある
- **Canvas移行**: 状態管理 (state) と描画 (Grid.tsx) を分離済みのため、描画層のみ差し替え可能
- **データ端ジャンプ**: Excel仕様の4パターン分岐を `findDataEdge` に実装済み
