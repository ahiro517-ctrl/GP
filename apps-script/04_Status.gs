/**
 * /status コマンド: 自分の状況を表示
 *   - 未回収請求書: 数件
 *   - 期限超過: 数件
 *   - 進行中粗利見込み: ¥...
 */

function handleStatus_(slackUserId, slackUserName) {
  const member = findMemberBySlackId_(slackUserId);
  const myEmail = member ? member.email : (slackUserName + '@unknown');

  const orders = readOrders_();
  const myOrders = orders.filter(o => o.owner_email === myEmail);

  const open = myOrders.filter(o =>
    o.invoice_status !== 'アップロード済' && o.invoice_status !== '不要'
  );
  const today = startOfDay_(new Date());
  const overdue = open.filter(o =>
    o.invoice_due_date && startOfDay_(new Date(o.invoice_due_date)) < today
  );

  // 進行中の案件粗利見込み = revenue_estimate - 自分が登録した発注合計（簡易）
  const projects = readProjects_();
  const myProjects = projects.filter(p =>
    p.main_owner_email === myEmail && p.status === '進行中'
  );
  let estimatedGross = 0;
  myProjects.forEach(p => {
    const rev = Number(p.revenue_estimate) || 0;
    const cost = orders
      .filter(o => String(o.project_id).trim() === String(p.project_id).trim())
      .reduce((s, o) => s + (Number(o.amount_estimate) || 0), 0);
    estimatedGross += (rev - cost);
  });

  const text =
    '👤 *' + myEmail + ' の状況*\n' +
    '- 未回収請求書: ' + open.length + '件\n' +
    '- 期限超過: ' + overdue.length + '件\n' +
    '- 進行中案件: ' + myProjects.length + '件\n' +
    '- 進行中粗利見込み: ' + fmtYen_(estimatedGross);

  return ephemeralResponse_(text);
}

function readProjects_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.PROJECTS);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, PROJECT_HEADERS.length).getValues();
  return values.map(row => rowToObject_(PROJECT_HEADERS, row));
}
