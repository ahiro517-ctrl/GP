/**
 * Slack 定期通知。
 *
 * トリガー設定（手動）:
 *   - sendWeeklyReminder       … 毎週月曜 09:00
 *   - checkDueDatesDaily       … 毎日 09:00
 */

function sendWeeklyReminderNow() { sendWeeklyReminder(); }
function checkDueDatesNow() { checkDueDatesDaily(); }

/**
 * 各担当者へ「自分の未回収請求書一覧（期限が近いもの上位5件）」を DM 送信。
 */
function sendWeeklyReminder() {
  const orders = readOrders_();
  const open = orders.filter(o =>
    o.invoice_status !== 'アップロード済' && o.invoice_status !== '不要'
  );
  const byOwner = groupBy_(open, o => o.owner_email);
  const today = new Date();

  Object.keys(byOwner).forEach(email => {
    const items = byOwner[email]
      .filter(o => o.invoice_due_date)
      .sort((a, b) => new Date(a.invoice_due_date) - new Date(b.invoice_due_date))
      .slice(0, 5);

    if (items.length === 0) return;

    const lines = items.map(o => {
      const due = new Date(o.invoice_due_date);
      const daysLeft = Math.ceil((due - today) / 86400000);
      const tag = daysLeft < 0 ? '🔴超過' : daysLeft <= 3 ? '🟠' + daysLeft + '日' : '🟡' + daysLeft + '日';
      return '- ' + tag + ' ' + o.vendor_name + ' ' + fmtYen_(o.amount_estimate) +
             ' / ' + o.invoice_status + ' / 期限 ' + fmtDate_(o.invoice_due_date);
    });

    const member = findMemberByEmail_(email);
    const slackId = member ? member.slack_user_id : '';
    const text = '📅 *今週の未回収請求書（上位5件）*\n' + lines.join('\n') +
                 '\n\nアップロード済になったら `/hatchu-fix <order_id> invoice_status=アップロード済` で更新してください。';
    postSlackDm_(slackId, text);
  });
}

/**
 * 毎日チェック。期限7日前/3日前の DM、超過の経理チャネル警告。
 */
function checkDueDatesDaily() {
  const orders = readOrders_();
  const today = startOfDay_(new Date());
  const channel = getConfig_('NOTIFICATION_CHANNEL') || '#keiri-alert';

  const remindDays = String(getConfig_('REMIND_DAYS_BEFORE') || '7,3')
    .split(',').map(s => Number(s.trim())).filter(n => !isNaN(n));

  orders.forEach(o => {
    if (!o.invoice_due_date) return;
    if (o.invoice_status === 'アップロード済' || o.invoice_status === '不要') return;

    const due = startOfDay_(new Date(o.invoice_due_date));
    const daysLeft = Math.round((due - today) / 86400000);
    const member = findMemberByEmail_(o.owner_email);
    const slackId = member ? member.slack_user_id : '';

    if (remindDays.indexOf(daysLeft) >= 0) {
      postSlackDm_(slackId,
        '⏰ *請求書期限が近づいています*（残り' + daysLeft + '日）\n' +
        o.vendor_name + ' / ' + fmtYen_(o.amount_estimate) + ' / `' + o.order_id + '`\n' +
        '期限: ' + fmtDate_(o.invoice_due_date)
      );
    }
    if (daysLeft < 0) {
      postSlackChannel_(channel,
        '🔴 *請求書期限超過*: ' + o.vendor_name + ' ' + fmtYen_(o.amount_estimate) +
        ' / 担当: ' + o.owner_email + ' / `' + o.order_id + '`'
      );
    }
  });
}

function readOrders_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.ORDERS);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, ORDER_HEADERS.length).getValues();
  return values.map(row => rowToObject_(ORDER_HEADERS, row));
}

function groupBy_(arr, fn) {
  return arr.reduce((acc, x) => {
    const k = fn(x);
    (acc[k] = acc[k] || []).push(x);
    return acc;
  }, {});
}

function startOfDay_(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
