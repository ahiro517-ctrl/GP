/**
 * /close コマンド: 案件クローズ宣言。
 *
 * 未回収・未支払があれば一覧を返して却下。
 * すべて満たせば status=クローズ済 に更新し、closed_at を記録、経理チャネルへ通知。
 */

function handleClose_(text, slackUserId) {
  const tokens = splitTokens_(text);
  if (tokens.length < 1) {
    return ephemeralResponse_('使い方: `/hatchu-close <project_id>`');
  }
  const projectId = tokens[0];
  const project = findProjectById_(projectId);
  if (!project) return ephemeralResponse_('❌ project_id が見つかりません: ' + projectId);

  const orders = readOrders_().filter(o => String(o.project_id).trim() === String(projectId).trim());
  if (orders.length === 0) {
    return ephemeralResponse_('⚠️ この案件にはまだ発注が1件もありません。');
  }

  const pendingInvoice = orders.filter(o =>
    o.invoice_status !== 'アップロード済' && o.invoice_status !== '不要'
  );
  const pendingPayment = orders.filter(o =>
    o.paid_status !== '支払済' && o.paid_status !== 'カード請求待ち'
  );

  if (pendingInvoice.length > 0 || pendingPayment.length > 0) {
    const lines = [];
    if (pendingInvoice.length > 0) {
      lines.push('🚧 *請求書未アップロード:*');
      pendingInvoice.slice(0, 10).forEach(o => {
        lines.push('  - ' + o.order_id + ' ' + o.vendor_name + ' (' + o.invoice_status + ')');
      });
    }
    if (pendingPayment.length > 0) {
      lines.push('🚧 *支払未完了:*');
      pendingPayment.slice(0, 10).forEach(o => {
        lines.push('  - ' + o.order_id + ' ' + o.vendor_name + ' (' + o.paid_status + ')');
      });
    }
    return ephemeralResponse_('❌ クローズできません:\n' + lines.join('\n'));
  }

  if (project.obj.revenue_confirmed === '' || project.obj.revenue_confirmed == null) {
    return ephemeralResponse_('❌ クローズできません: revenue_confirmed が未入力です。\n案件マスタで売上確定額を入れてからもう一度実行してください。');
  }

  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.PROJECTS);
  const statusCol = PROJECT_HEADERS.indexOf('status') + 1;
  const closedAtCol = PROJECT_HEADERS.indexOf('closed_at') + 1;
  const grossCol = PROJECT_HEADERS.indexOf('gross_profit') + 1;

  const totalCost = orders.reduce((s, o) =>
    s + (Number(o.amount_confirmed) || Number(o.amount_estimate) || 0), 0);
  const gross = Number(project.obj.revenue_confirmed) - totalCost;

  sh.getRange(project.row, statusCol).setValue('クローズ済');
  sh.getRange(project.row, closedAtCol).setValue(new Date());
  sh.getRange(project.row, grossCol).setValue(gross);

  const channel = getConfig_('NOTIFICATION_CHANNEL') || '#keiri-alert';
  postSlackChannel_(channel,
    '🎉 *案件クローズ宣言*: ' + project.obj.project_name + ' (`' + projectId + '`)\n' +
    '売上: ' + fmtYen_(project.obj.revenue_confirmed) +
    ' / 原価: ' + fmtYen_(totalCost) +
    ' / 粗利: ' + fmtYen_(gross) +
    '\n経理確認待ち。'
  );

  return ephemeralResponse_(
    '✅ クローズ宣言を受け付けました: ' + projectId + '\n' +
    '粗利: ' + fmtYen_(gross) + '\n' +
    '経理が確認後、status=評価確定 になります。'
  );
}
