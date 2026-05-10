/**
 * Google Form 連携。
 *
 * フォームをスプレッドシートに紐づけて回答を「Form受信」タブに着地させ、
 * onFormSubmit から正規化して発注台帳に転記する。
 *
 * フォーム必須項目（質問タイトル）:
 *   - project_id
 *   - vendor_name
 *   - amount_estimate
 *   - payment_method
 *   - description
 *   - vendor_type（任意）
 *   - notes（任意）
 *   - 請求書/領収書ファイル（任意・ファイルアップロード）
 */

function onFormSubmit(e) {
  try {
    const named = e && e.namedValues ? e.namedValues : {};
    const get = (k) => {
      const v = named[k];
      return Array.isArray(v) ? v[0] : (v || '');
    };

    const projectId = String(get('project_id') || '').trim();
    if (!projectId) {
      console.warn('Form submit: project_id が空。スキップ。');
      return;
    }
    const project = findProjectById_(projectId);
    if (!project) {
      console.warn('Form submit: project_id が見つからない: ' + projectId);
      return;
    }

    const ownerEmail = (e && e.response && typeof e.response.getRespondentEmail === 'function')
      ? e.response.getRespondentEmail()
      : (Session.getActiveUser().getEmail() || '');

    const paymentMethod = normalizePaymentMethod_(get('payment_method'));
    const invoiceRequired = paymentMethod !== 'カード決済';

    const order = appendOrder_({
      projectId: projectId,
      createdVia: 'form',
      ownerEmail: ownerEmail,
      vendorName: get('vendor_name'),
      vendorType: get('vendor_type'),
      description: get('description'),
      amountEstimate: parseAmount_(get('amount_estimate')),
      paymentMethod: paymentMethod,
      invoiceRequired: invoiceRequired,
      invoiceUrl: get('請求書ファイル') || get('領収書ファイル') || '',
      notes: get('notes'),
      invoiceCutoff: project.obj.invoice_cutoff,
    });

    const member = findMemberByEmail_(ownerEmail);
    if (member && member.slack_user_id) {
      postSlackDm_(member.slack_user_id,
        '✅ フォーム経由で発注を登録しました: ' + order.orderId +
        '\n案件: ' + project.obj.project_name +
        '\n請求書期限: ' + fmtDate_(order.invoiceDueDate)
      );
    }
  } catch (err) {
    console.error('onFormSubmit error:', err);
  }
}
