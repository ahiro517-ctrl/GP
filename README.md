# 案件発注台帳 MVP

案件担当者の発注情報をリアルタイムで台帳化し、請求書回収漏れを防ぎ、粗利を正確に把握する。

> このリポジトリは **動くものを最短で作る** ことを優先したMVPです。
> セキュリティ強化や TypeScript 化は経営陣デモ後の「本番版」で行います。

---

## 構成

```
/
├── apps-script/        … Google Apps Script に貼り付ける .gs ファイル群
│   ├── 00_Setup.gs     … スプレッドシート初期化＋カスタムメニュー
│   ├── 01_Hatchu.gs    … Slack Webhook (/hatchu, /hatchu-fix, /status, /close)
│   ├── 02_Form.gs      … Google Form onSubmit ハンドラ
│   ├── 03_Reminder.gs  … 月曜定期通知＋日次期限チェック
│   ├── 04_Status.gs    … /status コマンド本体
│   ├── 05_Close.gs     … /close コマンド本体
│   ├── 06_Utils.gs     … 採番・日付・Slack送信ユーティリティ
│   └── appsscript.json … GAS マニフェスト
├── docs/
│   ├── DEMO.md         … 経営陣向けデモ手順
│   └── SETUP.md        … セットアップ手順（詳細版）
└── 仕様書（Phase 0）  … 別添 .md
```

すべてのファイルは Apps Script エディタにコピペで動きます。

---

## 🚀 明日セットアップする方へ

非エンジニア向けの **超詳細・ステップバイステップ手順** を用意しました:

👉 **[`docs/明日やること.md`](docs/明日やること.md)** （所要2〜3時間）

クリック単位で書いてあり、つまずきポイント集付き。**これを読みながら順番に進めれば動きます**。

---

## クイックスタート（10分で動く）

1. [Google Sheets](https://sheets.google.com) で新規スプレッドシートを作成
2. 拡張機能 → Apps Script で開く
3. `apps-script/` 配下の `.gs` ファイルを **すべて新規ファイルとして貼り付け**
4. `appsscript.json` の内容を「プロジェクトの設定 → マニフェストファイル」で表示してコピペ
5. スプレッドシートに戻って再読み込み → メニュー「📒 発注台帳 → 初期化」を実行
6. メニュー「📒 発注台帳 → サンプル案件を追加」で `PJ-YYYYMMDD-001` ができる
7. デプロイ → ウェブアプリ：「アクセスできるユーザー＝全員」で発行 → URL を控える
8. Slack App を作成して Slash Command を `/hatchu` `/hatchu-fix` `/hatchu-status` `/hatchu-close` の4つ分作る。リクエストURL に上記 URL を入れる

詳しくは [`docs/SETUP.md`](docs/SETUP.md)。

---

## 使い方

### Slack で発注を登録
```
/hatchu PJ-20260510-001 ABC印刷 120000 後払い ポスター印刷100部
```

### 直前の発注を訂正
```
/hatchu-fix OD-20260510-0042 amount_estimate=130000
/hatchu-fix OD-20260510-0042 invoice_status=アップロード済
```

### 自分の状況確認
```
/hatchu-status
```

### 案件クローズ宣言
```
/hatchu-close PJ-20260510-001
```

### Google Form 経由で登録
質問項目を `project_id` / `vendor_name` / `amount_estimate` / `payment_method` / `description` で作成してフォームをスプレッドシートにリンク。`onFormSubmit` トリガーを `onFormSubmit` 関数に紐付ければ自動転記。

---

## トリガー設定（Apps Script「時計」アイコン）

| 関数 | 種類 | タイミング |
|---|---|---|
| `sendWeeklyReminder` | 時間主導型 | 週ベース・月曜・午前9-10時 |
| `checkDueDatesDaily` | 時間主導型 | 日ベース・午前9-10時 |
| `onFormSubmit` | スプレッドシート | フォーム送信時 |

---

## 経営陣デモの流れ

[`docs/DEMO.md`](docs/DEMO.md) 参照。3分で「Slackから登録 → スプレッドシートに即反映 → リマインド」まで見せられます。

---

## 既知の限界（MVP・本番版で直す）

- Slack 署名検証が任意（`SLACK_SIGNING_SECRET` 空ならスキップ）
- ウェブアプリが「全員アクセス可」で公開される（Slackの送信元IP制限なし）
- 認可チェックなし（誰でも他人の発注を `/hatchu-fix` できる）
- 楽楽精算CSV突合（Phase 2）未実装
- Gmail BCC連携（Phase 2）未実装
- ダッシュボード（Looker Studio）未実装

これらは「Phase 0: 動くMVP」の範囲では意図的にスキップしています。本番版では Cloud Functions + Firestore で再構築する想定。
