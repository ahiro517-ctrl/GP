/**
 * 案件発注台帳 MVP - セットアップ
 *
 * スプレッドシートを開いたときに「📒 発注台帳」メニューを追加する。
 * 「初期化」を実行すると全タブを作成し、ヘッダ行とサンプル案件を投入する。
 */

const SHEET_NAMES = {
  PROJECTS: '案件マスタ',
  ORDERS:   '発注台帳',
  RECON:    '突合ログ',
  MEMBERS:  '担当者マスタ',
  CONFIG:   '通知設定',
  FORM_IN:  'Form受信',
};

const PROJECT_HEADERS = [
  'project_id', 'project_name', 'client', 'event_date', 'invoice_cutoff',
  'main_owner_email', 'sub_owners', 'revenue_estimate', 'revenue_confirmed',
  'status', 'closed_at', 'confirmed_at', 'gross_profit',
];

const ORDER_HEADERS = [
  'order_id', 'project_id', 'created_at', 'created_via', 'owner_email',
  'vendor_name', 'vendor_type', 'description', 'amount_estimate',
  'amount_confirmed', 'payment_method', 'invoice_required', 'invoice_due_date',
  'invoice_status', 'invoice_url', 'paid_status', 'accounting_ref',
  'matched', 'notes',
];

const RECON_HEADERS = [
  'recon_id', 'imported_at', 'csv_source', 'amount', 'paid_date',
  'description', 'matched_order_id', 'status', 'note',
];

const MEMBER_HEADERS = [
  'email', 'name', 'slack_user_id', 'grade', 'role',
];

const CONFIG_HEADERS = ['key', 'value', 'note'];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('📒 発注台帳')
    .addItem('初期化（全シート作成）', 'setupAll')
    .addItem('サンプル案件を追加', 'addSampleProject')
    .addSeparator()
    .addItem('月曜リマインドを今すぐ送信', 'sendWeeklyReminderNow')
    .addItem('期限チェックを今すぐ実行', 'checkDueDatesNow')
    .addToUi();
}

function setupAll() {
  const ss = SpreadsheetApp.getActive();
  ensureSheet_(ss, SHEET_NAMES.PROJECTS, PROJECT_HEADERS);
  ensureSheet_(ss, SHEET_NAMES.ORDERS,   ORDER_HEADERS);
  ensureSheet_(ss, SHEET_NAMES.RECON,    RECON_HEADERS);
  ensureSheet_(ss, SHEET_NAMES.MEMBERS,  MEMBER_HEADERS);
  ensureSheet_(ss, SHEET_NAMES.CONFIG,   CONFIG_HEADERS);

  seedConfig_(ss);
  seedMembers_(ss);
  addSampleProject();

  // スクリプトプロパティに SHEET_ID を保存（Webhook 側で使う）
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());

  SpreadsheetApp.getUi().alert(
    '初期化完了',
    'シートを作成しました。\n\n次のステップ:\n' +
    '1. 担当者マスタにあなた自身を追加\n' +
    '2. 公開ウェブアプリとしてデプロイ → URL を Slack Slash Command に登録\n' +
    '3. トリガー設定（毎週月曜 09:00 → sendWeeklyReminder）',
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#e8eaf6');
    sh.setFrozenRows(1);
  }
  return sh;
}

function seedConfig_(ss) {
  const sh = ss.getSheetByName(SHEET_NAMES.CONFIG);
  if (sh.getLastRow() > 1) return;
  const rows = [
    ['REMIND_DAYS_BEFORE', '7,3', '請求書期限の何日前にDM通知するか'],
    ['ESCALATE_DAYS_BEFORE', '3', 'メイン担当もCCする閾値'],
    ['NOTIFICATION_CHANNEL', '#keiri-alert', '期限超過の公開警告チャネル'],
    ['SLACK_BOT_TOKEN', '', 'xoxb- で始まるBotトークン（未設定なら通知ログのみ）'],
    ['SLACK_SIGNING_SECRET', '', '署名検証用（MVPでは空でも可）'],
    ['LEDGER_EMAIL_ALIAS', 'ledger@example.com', 'Gmail BCC 用エイリアス'],
  ];
  sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
}

function seedMembers_(ss) {
  const sh = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  if (sh.getLastRow() > 1) return;
  const me = Session.getActiveUser().getEmail() || 'me@example.com';
  sh.appendRow([me, 'あなた', '', 'M2', 'main_owner']);
}

function addSampleProject() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET_NAMES.PROJECTS);
  const me = Session.getActiveUser().getEmail() || 'me@example.com';
  const today = new Date();
  const eventDate = new Date(today.getFullYear(), today.getMonth() + 1, 15);
  const cutoff = invoiceCutoffFromEventDate_(eventDate);
  const id = generateProjectId_(today);
  sh.appendRow([
    id,
    'サンプル案件（デモ用）',
    'デモクライアント株式会社',
    eventDate,
    cutoff,
    me,
    '',
    1500000,
    '',
    '進行中',
    '', '', '',
  ]);
}
