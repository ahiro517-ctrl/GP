/**
 * Slack Slash Command エンドポイント。
 *
 * Slack で以下のコマンドをすべてこの Web App URL に向ける:
 *   /hatchu      → 発注を1件登録
 *   /hatchu-fix  → 直前の発注を訂正
 *   /status      → 自分の状況を表示
 *   /close       → 案件クローズ宣言
 *
 * MVP では署名検証を省略可（SLACK_SIGNING_SECRET が空なら通す）。
 */

function doPost(e) {
  try {
    const params = e.parameter || {};
    const command = (params.command || '').replace(/^\//, '');
    const text = params.text || '';
    const userId = params.user_id || '';
    const userName = params.user_name || '';

    if (!verifySlackSignature_(e)) {
      return ephemeralResponse_('❌ 署名検証に失敗しました。');
    }

    switch (command) {
      case 'hatchu':        return handleHatchu_(text, userId, userName);
      case 'hatchu-fix':    return handleHatchuFix_(text, userId);
      case 'hatchu-status': return handleStatus_(userId, userName);
      case 'hatchu-close':  return handleClose_(text, userId);
      default:
        return ephemeralResponse_('❓ 未対応のコマンド: /' + command);
    }
  } catch (err) {
    console.error(err);
    return ephemeralResponse_('🛑 エラー: ' + err.message);
  }
}

/** GET でアクセスされたときの簡易ヘルスチェック */
function doGet() {
  return ContentService.createTextOutput('OK: 案件発注台帳 Webhook is alive.');
}

function verifySlackSignature_(e) {
  const secret = getConfig_('SLACK_SIGNING_SECRET');
  if (!secret) return true; // MVP: 署名検証スキップ可
  const ts = e.parameter && e.parameter.timestamp;
  const sig = e.parameter && e.parameter.signature;
  if (!ts || !sig) return false;
  // Slash Command 経由は postData.contents が body 文字列
  const body = (e.postData && e.postData.contents) || '';
  const base = 'v0:' + ts + ':' + body;
  const hmac = Utilities.computeHmacSha256Signature(base, secret);
  const hex = hmac.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
  return ('v0=' + hex) === sig;
}

/**
 * /hatchu <project_id> <vendor> <amount> [payment_method] [description...]
 */
function handleHatchu_(text, slackUserId, slackUserName) {
  const tokens = splitTokens_(text);
  if (tokens.length < 3) {
    return ephemeralResponse_(
      '使い方: `/hatchu <project_id> <vendor> <amount> [payment_method] [description...]`\n' +
      '例: `/hatchu PJ-20260510-001 ABC印刷 120000 後払い ポスター印刷100部`'
    );
  }

  const [projectId, vendorName, amountStr, paymentMethodMaybe, ...rest] = tokens;
  const project = findProjectById_(projectId);
  if (!project) {
    return ephemeralResponse_('❌ project_id が見つかりません: ' + projectId);
  }

  const amount = parseAmount_(amountStr);
  if (amount == null) {
    return ephemeralResponse_('❌ 金額が数値ではありません: ' + amountStr);
  }

  let paymentMethod = '請求書後払い';
  let descriptionTokens = rest;
  if (paymentMethodMaybe) {
    const normalized = normalizePaymentMethod_(paymentMethodMaybe);
    if (PAYMENT_METHODS.indexOf(normalized) >= 0 &&
        (PAYMENT_METHODS.indexOf(paymentMethodMaybe) >= 0 ||
         /(後払|事前|前振|カード|card|立替|invoice)/i.test(paymentMethodMaybe))) {
      paymentMethod = normalized;
    } else {
      // payment_method として認識できないなら description の一部とみなす
      descriptionTokens = [paymentMethodMaybe, ...rest];
    }
  }
  const description = descriptionTokens.join(' ');

  const member = findMemberBySlackId_(slackUserId);
  const ownerEmail = (member && member.email) || (slackUserName + '@unknown');

  const order = appendOrder_({
    projectId: projectId,
    createdVia: 'slack_cmd',
    ownerEmail: ownerEmail,
    vendorName: vendorName,
    vendorType: '法人',
    description: description,
    amountEstimate: amount,
    paymentMethod: paymentMethod,
    invoiceRequired: paymentMethod !== 'カード決済',
    invoiceCutoff: project.obj.invoice_cutoff,
  });

  return ephemeralResponse_(
    '✅ 登録しました: `' + order.orderId + '`\n' +
    '案件: ' + project.obj.project_name + '\n' +
    '発注先: ' + vendorName + ' / ' + fmtYen_(amount) + '\n' +
    '支払方法: ' + paymentMethod + '\n' +
    '請求書期限: ' + fmtDate_(order.invoiceDueDate) + '\n' +
    '次のアクション → 請求書発行依頼を発注先へ送ってください。'
  );
}

/**
 * /hatchu-fix <order_id> <field>=<value>
 */
function handleHatchuFix_(text, slackUserId) {
  const tokens = splitTokens_(text);
  if (tokens.length < 2) {
    return ephemeralResponse_(
      '使い方: `/hatchu-fix <order_id> <field>=<value>`\n' +
      '例: `/hatchu-fix OD-20260510-0042 amount_estimate=130000`'
    );
  }
  const orderId = tokens[0];
  const assignment = tokens.slice(1).join(' ');
  const m = assignment.match(/^([a-z_]+)=(.+)$/i);
  if (!m) return ephemeralResponse_('❌ 書式が不正です: ' + assignment);
  const field = m[1];
  const valueRaw = m[2];

  const editable = [
    'vendor_name', 'vendor_type', 'description', 'amount_estimate',
    'amount_confirmed', 'payment_method', 'invoice_status', 'paid_status', 'notes',
  ];
  if (editable.indexOf(field) < 0) {
    return ephemeralResponse_('❌ 編集不可フィールド: ' + field);
  }

  const found = findOrderById_(orderId);
  if (!found) return ephemeralResponse_('❌ order_id が見つかりません: ' + orderId);

  let value = valueRaw;
  if (field === 'amount_estimate' || field === 'amount_confirmed') {
    value = parseAmount_(valueRaw);
    if (value == null) return ephemeralResponse_('❌ 金額が数値ではありません: ' + valueRaw);
  } else if (field === 'payment_method') {
    value = normalizePaymentMethod_(valueRaw);
  } else if (field === 'vendor_type') {
    value = normalizeVendorType_(valueRaw);
  }

  const col = ORDER_HEADERS.indexOf(field) + 1;
  SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.ORDERS)
    .getRange(found.row, col).setValue(value);

  return ephemeralResponse_('✅ 更新: `' + orderId + '` の ' + field + ' = ' + value);
}

function splitTokens_(text) {
  if (!text) return [];
  // 引用符で囲まれた塊を保持しつつ空白で分割
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  const out = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push(m[1] || m[2] || m[3]);
  }
  return out;
}

/**
 * 発注台帳に1行追加。共通入口。
 */
function appendOrder_(p) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET_NAMES.ORDERS);
  const now = new Date();
  const orderId = generateOrderId_(now);
  const invoiceDueDate = p.invoiceCutoff ? new Date(p.invoiceCutoff) : '';

  const row = ORDER_HEADERS.map(h => {
    switch (h) {
      case 'order_id':         return orderId;
      case 'project_id':       return p.projectId;
      case 'created_at':       return now;
      case 'created_via':      return p.createdVia || 'manual';
      case 'owner_email':      return p.ownerEmail || '';
      case 'vendor_name':      return p.vendorName || '';
      case 'vendor_type':      return normalizeVendorType_(p.vendorType);
      case 'description':      return p.description || '';
      case 'amount_estimate':  return p.amountEstimate != null ? p.amountEstimate : '';
      case 'amount_confirmed': return '';
      case 'payment_method':   return normalizePaymentMethod_(p.paymentMethod);
      case 'invoice_required': return p.invoiceRequired === false ? false : true;
      case 'invoice_due_date': return invoiceDueDate;
      case 'invoice_status':   return p.invoiceRequired === false ? '不要' : '未依頼';
      case 'invoice_url':      return p.invoiceUrl || '';
      case 'paid_status':      return '未払';
      case 'accounting_ref':   return '';
      case 'matched':          return false;
      case 'notes':            return p.notes || '';
    }
  });
  sh.appendRow(row);

  return { orderId: orderId, invoiceDueDate: invoiceDueDate };
}
