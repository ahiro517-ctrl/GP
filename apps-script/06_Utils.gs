/**
 * 採番・日付・バリデーション・Slack通知のユーティリティ。
 */

function generateProjectId_(date) {
  const ymd = Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyyMMdd');
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET_NAMES.PROJECTS);
  const ids = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().flat();
  const sameDay = ids.filter(id => String(id).startsWith('PJ-' + ymd + '-'));
  const next = String(sameDay.length + 1).padStart(3, '0');
  return 'PJ-' + ymd + '-' + next;
}

function generateOrderId_(date) {
  const ymd = Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyyMMdd');
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET_NAMES.ORDERS);
  const ids = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().flat();
  const sameDay = ids.filter(id => String(id).startsWith('OD-' + ymd + '-'));
  const next = String(sameDay.length + 1).padStart(4, '0');
  return 'OD-' + ymd + '-' + next;
}

/** event_date 翌月15日 */
function invoiceCutoffFromEventDate_(eventDate) {
  const d = new Date(eventDate);
  return new Date(d.getFullYear(), d.getMonth() + 2, 15);
}

function findProjectById_(projectId) {
  const target = String(projectId).trim();
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.PROJECTS);
  const last = sh.getLastRow();
  if (last < 2) return null;
  const values = sh.getRange(2, 1, last - 1, PROJECT_HEADERS.length).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim() === target) {
      return { row: i + 2, values: values[i], obj: rowToObject_(PROJECT_HEADERS, values[i]) };
    }
  }
  return null;
}

function findOrderById_(orderId) {
  const target = String(orderId).trim();
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.ORDERS);
  const last = sh.getLastRow();
  if (last < 2) return null;
  const values = sh.getRange(2, 1, last - 1, ORDER_HEADERS.length).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim() === target) {
      return { row: i + 2, values: values[i], obj: rowToObject_(ORDER_HEADERS, values[i]) };
    }
  }
  return null;
}

function rowToObject_(headers, row) {
  const o = {};
  headers.forEach((h, i) => o[h] = row[i]);
  return o;
}

function getConfig_(key) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.CONFIG);
  const last = sh.getLastRow();
  if (last < 2) return '';
  const values = sh.getRange(2, 1, last - 1, 2).getValues();
  for (const [k, v] of values) {
    if (k === key) return v;
  }
  return '';
}

function findMemberByEmail_(email) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.MEMBERS);
  const last = sh.getLastRow();
  if (last < 2) return null;
  const values = sh.getRange(2, 1, last - 1, MEMBER_HEADERS.length).getValues();
  for (const row of values) {
    if (row[0] === email) return rowToObject_(MEMBER_HEADERS, row);
  }
  return null;
}

function findMemberBySlackId_(slackId) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.MEMBERS);
  const last = sh.getLastRow();
  if (last < 2) return null;
  const values = sh.getRange(2, 1, last - 1, MEMBER_HEADERS.length).getValues();
  for (const row of values) {
    if (row[2] === slackId) return rowToObject_(MEMBER_HEADERS, row);
  }
  return null;
}

function parseAmount_(s) {
  if (typeof s === 'number') return s;
  if (s == null) return null;
  const cleaned = String(s).replace(/[,\s¥円]/g, '');
  const n = Number(cleaned);
  return isFinite(n) ? n : null;
}

const PAYMENT_METHODS = ['請求書後払い', '事前振込', 'カード決済', '立替精算'];

function normalizePaymentMethod_(s) {
  if (!s) return '請求書後払い';
  const t = String(s).trim();
  if (PAYMENT_METHODS.indexOf(t) >= 0) return t;
  if (/後払/.test(t) || /invoice/i.test(t)) return '請求書後払い';
  if (/事前|前振/.test(t)) return '事前振込';
  if (/カード|card/i.test(t)) return 'カード決済';
  if (/立替/.test(t)) return '立替精算';
  return '請求書後払い';
}

const VENDOR_TYPES = ['法人', '個人事業主', 'カード決済', '立替'];

function normalizeVendorType_(s) {
  if (!s) return '法人';
  const t = String(s).trim();
  return VENDOR_TYPES.indexOf(t) >= 0 ? t : '法人';
}

/**
 * Slack に DM 送信。Bot トークンが未設定の場合は console.log のみ。
 */
function postSlackDm_(slackUserId, text) {
  const token = getConfig_('SLACK_BOT_TOKEN');
  if (!token || !slackUserId) {
    console.log('[Slack DM (mock)]', slackUserId || '(no slack_id)', text);
    return;
  }
  postSlack_(token, { channel: slackUserId, text: text });
}

function postSlackChannel_(channel, text) {
  const token = getConfig_('SLACK_BOT_TOKEN');
  if (!token) {
    console.log('[Slack channel (mock)]', channel, text);
    return;
  }
  postSlack_(token, { channel: channel, text: text });
}

function postSlack_(token, payload) {
  const res = UrlFetchApp.fetch('https://slack.com/api/chat.postMessage', {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const body = JSON.parse(res.getContentText());
  if (!body.ok) console.warn('Slack API error:', body);
  return body;
}

function fmtDate_(d) {
  if (!d) return '';
  return Utilities.formatDate(new Date(d), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function fmtYen_(n) {
  if (n == null || n === '') return '-';
  return '¥' + Number(n).toLocaleString('ja-JP');
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ephemeralResponse_(text) {
  return jsonResponse_({ response_type: 'ephemeral', text: text });
}
