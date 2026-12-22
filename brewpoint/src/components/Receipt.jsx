import { Printer, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { paymentLabel } from '../../shared/pos.js';
import { api } from '../lib/api.js';
import { dateTime, money, plus } from '../lib/format.js';
import { platform } from '../lib/platform.js';
import { RECEIPT_CSS } from '../lib/receiptCss.js';
import { Dialog, useToast } from './ui.jsx';

export function Receipt({ order, reprint }) {
  const row = (label, value, className = '') => <div className={`r ${className}`}><span>{label}</span><span>{value}</span></div>;
  return (
    <article className="receipt">
      <header>
        <strong>BrewPoint</strong>
        <p>{order.orderNumber}</p>
        <p>{dateTime(order.createdAt)}</p>
        <p>קופאי/ת: {order.cashier}</p>
      </header>
      {order.status === 'voided' && <p className="flag">מבוטלת</p>}
      {reprint && order.status !== 'voided' && <p className="flag">העתק</p>}
      <hr />
      {order.items.map((i) => (
        <div className="item" key={i.id}>
          {row(`${i.quantity} × ${i.name}`, money(i.lineTotalCents))}
          {i.customizations.map((c) => (
            <div className="mod" key={c.name}>{c.name}{c.priceCents > 0 && ` ${plus(c.priceCents)}`}</div>
          ))}
        </div>
      ))}
      <hr />
      {row('סכום ביניים', money(order.subtotalCents))}
      {order.tipCents > 0 && row('טיפ', money(order.tipCents))}
      {row('סה״כ לתשלום', money(order.totalCents), 'total')}
      {row('אמצעי תשלום', paymentLabel(order.payment.method))}
      {order.payment.tenderedCents != null && row('התקבל במזומן', money(order.payment.tenderedCents))}
      {order.payment.changeCents != null && row('עודף', money(order.payment.changeCents))}
      {row('אסמכתה', order.payment.reference)}
      {order.notes && <><hr /><p>הערה: {order.notes}</p></>}
      <hr />
      <footer><p>תודה ולהתראות בקרוב!</p></footer>
    </article>
  );
}

export function ReceiptDialog({ order: initial, justPlaced, canVoid, onClose }) {
  const [order, setOrder] = useState(initial);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const print = async () => {
    try { await platform.printReceipt(order.orderNumber); } catch (e) { toast(e.message || 'הקבלה לא נשמרה', 'error'); }
  };
  const voidOrder = async () => {
    setBusy(true);
    try {
      setOrder(await api.post(`/orders/${order.id}/void`));
      toast(`הזמנה ${order.orderNumber} בוטלה והרכיבים הוחזרו למלאי`);
      setConfirming(false);
    } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <Dialog
      className="narrow" onClose={onClose}
      title={justPlaced ? 'ההזמנה הושלמה' : `הזמנה ${order.orderNumber}`}
      description={justPlaced
        ? order.payment.changeCents ? `עודף ללקוח: ${money(order.payment.changeCents)}` : `שולם ${money(order.totalCents)} (${paymentLabel(order.payment.method)})`
        : order.status === 'voided' ? `בוטלה על ידי ${order.voidedBy}, ${dateTime(order.voidedAt)}` : undefined}
    >
      <style>{RECEIPT_CSS}</style>
      <div className="receipt-paper"><Receipt order={order} reprint={false} /></div>
      {confirming ? (
        <div className="confirm" role="alert">
          <p>לבטל את ההזמנה? היא תוסר מסיכומי המכירות, התשלום יסומן כהוחזר והרכיבים יחזרו למלאי.</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => setConfirming(false)}>השארת ההזמנה</button>
            <button type="button" className="btn danger" disabled={busy} onClick={voidOrder}>ביטול הזמנה</button>
          </div>
        </div>
      ) : (
        <footer className="dialog-foot">
          {canVoid && order.status === 'completed' && !justPlaced && (
            <button type="button" className="btn quiet-danger" onClick={() => setConfirming(true)}><Undo2 size={17} /> ביטול</button>
          )}
          <button type="button" className={`btn ${justPlaced ? '' : 'primary'}`} onClick={print}>
            <Printer size={17} /> {justPlaced || platform.preview ? platform.printLabel : 'הדפסה חוזרת'}
          </button>
          {justPlaced && <button type="button" className="btn primary" onClick={onClose} autoFocus>הזמנה חדשה</button>}
        </footer>
      )}
      {createPortal(<Receipt order={order} reprint={!justPlaced} />, document.getElementById('print-root'))}
    </Dialog>
  );
}
