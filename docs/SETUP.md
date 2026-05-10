# セットアップ手順（詳細版）

このドキュメントは「個人テスト〜経営陣デモまで」を最短で動かすための手順です。

所要時間: **約30分**（うち Slack App 作成が15分）

---

## 0. 前提

- Google アカウント（個人 or 会社）
- Slack ワークスペースの管理者権限（または Slack App をインストールできる権限）

---

## 1. スプレッドシート作成

1. <https://sheets.google.com> で新規スプレッドシート作成。名前は「案件発注台帳 MVP」など。
2. メニューから 拡張機能 → Apps Script を開く。
3. デフォルトの `Code.gs` を削除して、`apps-script/` 配下の以下を **個別ファイルとして** 追加:

   | ファイル名 | 中身 |
   |---|---|
   | `00_Setup.gs` | `apps-script/00_Setup.gs` の内容 |
   | `01_Hatchu.gs` | `apps-script/01_Hatchu.gs` の内容 |
   | `02_Form.gs` | `apps-script/02_Form.gs` の内容 |
   | `03_Reminder.gs` | `apps-script/03_Reminder.gs` の内容 |
   | `04_Status.gs` | `apps-script/04_Status.gs` の内容 |
   | `05_Close.gs` | `apps-script/05_Close.gs` の内容 |
   | `06_Utils.gs` | `apps-script/06_Utils.gs` の内容 |

4. プロジェクトの設定 → 「`appsscript.json` マニフェストファイルをエディタで表示する」をオン → エディタに表示された `appsscript.json` を `apps-script/appsscript.json` の内容に置き換える。
5. 保存して、スプレッドシートを再読み込み。
6. メニューに **「📒 発注台帳」** が出る → 「初期化（全シート作成）」をクリック。
7. 権限承認ダイアログを「許可」。

---

## 2. ウェブアプリとしてデプロイ

1. Apps Script エディタ右上「デプロイ」→「新しいデプロイ」。
2. 種類: **ウェブアプリ**
3. 説明: `案件発注台帳 MVP v1`
4. 次のユーザーとして実行: **自分**
5. アクセスできるユーザー: **全員**（MVPデモ用。本番では制限する）
6. デプロイ → 表示された **ウェブアプリの URL** を控える（例: `https://script.google.com/macros/s/AKfy.../exec`）

---

## 3. Slack App 作成

1. <https://api.slack.com/apps> → **Create New App** → From scratch。
2. アプリ名: `案件発注台帳ボット`、ワークスペースを選択。
3. 左メニュー **OAuth & Permissions** → Bot Token Scopes に以下を追加:
   - `chat:write`
   - `commands`
   - `im:write`（DM送信用）
4. **Install to Workspace** → インストール。表示された `xoxb-...` をコピー。
5. スプレッドシートの「通知設定」タブの `SLACK_BOT_TOKEN` 行に貼り付け。
6. 左メニュー **Slash Commands** → 以下4つを Create:

   | Command | Request URL | Short Description |
   |---|---|---|
   | `/hatchu` | (デプロイURL) | 発注を登録 |
   | `/hatchu-fix` | (デプロイURL) | 発注を訂正 |
   | `/hatchu-status` | (デプロイURL) | 自分の状況 |
   | `/hatchu-close` | (デプロイURL) | 案件クローズ宣言 |

   ※ `/status` や `/close` はワークスペースで既に他のアプリが使っている可能性が高いので、`hatchu-` プレフィックスで統一しています。

7. （任意）**Basic Information** → Signing Secret をコピーして「通知設定」タブの `SLACK_SIGNING_SECRET` に貼り付け。

---

## 4. 担当者マスタ登録

「担当者マスタ」タブに自分を追加（または `setupAll` で自動追加されたデフォルト行を編集）:

| email | name | slack_user_id | grade | role |
|---|---|---|---|---|
| あなたのメール | あなたの名前 | U01... | M2 | main_owner |

`slack_user_id` は Slack のプロフィール → その他 → メンバーIDをコピー で取得（`U` で始まる11桁）。

---

## 5. Google Form 作成（任意）

1. <https://forms.google.com> で新規フォーム作成。
2. 質問を以下のタイトルで作成（順不同OK）:
   - `project_id`（短文・必須）※プルダウンにする場合は案件マスタからコピペ
   - `vendor_name`（短文・必須）
   - `amount_estimate`（短文・数値推奨）
   - `payment_method`（プルダウン: `請求書後払い` / `事前振込` / `カード決済` / `立替精算`）
   - `description`（段落）
   - `vendor_type`（プルダウン: `法人` / `個人事業主` / `カード決済` / `立替`）
   - `notes`（段落）
   - `請求書ファイル`（ファイルアップロード・任意）
3. 「回答」タブ → スプレッドシートにリンク → 既存の発注台帳スプレッドシートを選択。
4. Apps Script に戻って、トリガー（時計アイコン）→「トリガーを追加」:
   - 関数: `onFormSubmit`
   - イベントのソース: スプレッドシートから
   - イベントの種類: フォーム送信時

---

## 6. 定期トリガー設定

Apps Script のトリガー画面で以下を追加:

| 関数 | イベント | 詳細 |
|---|---|---|
| `sendWeeklyReminder` | 時間主導型 → 週ベース | 月曜・午前9〜10時 |
| `checkDueDatesDaily` | 時間主導型 → 日ベース | 午前9〜10時 |

---

## 7. 動作確認

1. Slack で `/hatchu PJ-YYYYMMDD-001 テスト発注先 50000 後払い 動作確認` を実行 → ✅ レスポンスが返る
2. スプレッドシートの「発注台帳」タブに行が追加される
3. `/status` で自分の状況が返る
4. `/hatchu-fix OD-... invoice_status=アップロード済` で更新できる
5. メニュー「月曜リマインドを今すぐ送信」で DM が来る（Slack Bot Token 設定済みなら）

---

## トラブルシューティング

| 症状 | 対処 |
|---|---|
| Slack で `dispatch_failed` | デプロイURLが古い。新しいデプロイを作って Slash Command の URL を更新 |
| `❌ 署名検証に失敗しました` | Signing Secret が間違っている。MVP中は通知設定の `SLACK_SIGNING_SECRET` を空にすると検証スキップ |
| `[Slack DM (mock)]` がログに出るだけで通知が来ない | `SLACK_BOT_TOKEN` が空 or `担当者マスタ.slack_user_id` が空 |
| `project_id が見つかりません` | 案件マスタにその ID の行がない。サンプル案件を追加するか手動で1行入れる |
