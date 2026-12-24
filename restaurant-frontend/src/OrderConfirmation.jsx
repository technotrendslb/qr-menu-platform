export default function OrderConfirmation({ success, whatsappLink, t, onClose }) {
  return <div className="order-success">
    <b>{t('Order received', 'تم استلام الطلب')}</b>
    <span>{success}</span>
    {whatsappLink && <>
      <a className="btn whatsapp-secondary" href={whatsappLink} target="_blank" rel="noreferrer">{t('Open WhatsApp for this saved order', 'افتح واتساب لهذا الطلب المحفوظ')}</a>
      <span>{t('Review the message and tap Send in WhatsApp.', 'راجع الرسالة واضغط إرسال في واتساب.')}</span>
    </>}
    <button className="btn" onClick={onClose}>{t('Back to menu', 'العودة للقائمة')}</button>
  </div>;
}
