import { Printer, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { paymentLabel } from '../../shared/pos.js';
import { api } from '../lib/api.js';
import { dateTime, money } from '../lib/format.js';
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
        <p>Served by {order.cashier}</p>
      </header>
      {order.status === 'voided' && <p className="flag">VOIDED</p>}
      {reprint && order.status !== 'voided' && <p className="flag">REPRINT</p>}
      <hr />
      {order.items.map((i) => (
        <div className="item" key={i.id}>
          {row(`${i.quantity} × ${i.name}`, money(i.lineTotalCents))}
          {i.customizations.map((c) => (
            <div className="mod" key={c.name}>{c.name}{c.priceCents > 0 && ` +${money(c.priceCents)}`}</div>
          ))}
        </div>
      ))}
      <hr />
      {row('Subtotal', money(order.subtotalCents))}
      {row('Total', money(order.totalCents), 'total')}
      {row('Payment', paymentLabel(order.payment.method))}
      {order.payment.tenderedCents != null && row('Cash received', money(order.payment.tenderedCents))}
      {order.payment.changeCents != null && row('Change', money(order.payment.changeCents))}
      {row('Ref', order.payment.reference)}
      {order.notes && <><hr /><p>Note: {order.notes}</p></>}
      <hr />
      <footer><p>Thank you. See you again soon!</p></footer>
    </article>
  );
}

export function ReceiptDialog({ order: initial, justPlaced, canVoid, onClose }) {
  const [order, setOrder] = useState(initial);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const print = async () => {
    try { await platform.printReceipt(order.orderNumber); } catch (e) { toast(e.message || 'The receipt was not saved', 'error'); }
  };
  const voidOrder = async () => {
    setBusy(true);
    try {
      setOrder(await api.post(`/orders/${order.id}/void`));
      toast(`${order.orderNumber} voided. Ingredients are back in stock.`);
      setConfirming(false);
    } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <Dialog
      className="narrow" onClose={onClose}
      title={justPlaced ? 'Order complete' : `Order ${order.orderNumber}`}
      description={justPlaced
        ? order.payment.changeCents ? `Give ${money(order.payment.changeCents)} change` : `${money(order.totalCents)} paid by ${paymentLabel(order.payment.method)}`
        : order.status === 'voided' ? `Voided by ${order.voidedBy}, ${dateTime(order.voidedAt)}` : undefined}
    >
      <style>{RECEIPT_CSS}</style>
      <div className="receipt-paper"><Receipt order={order} reprint={false} /></div>
      {confirming ? (
        <div className="confirm" role="alert">
          <p>Void this order? It leaves today's sales, the payment is marked refunded and its ingredients go back in stock.</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => setConfirming(false)}>Keep order</button>
            <button type="button" className="btn danger" disabled={busy} onClick={voidOrder}>Void order</button>
          </div>
        </div>
      ) : (
        <footer className="dialog-foot">
          {canVoid && order.status === 'completed' && !justPlaced && (
            <button type="button" className="btn quiet-danger" onClick={() => setConfirming(true)}><Undo2 size={17} /> Void</button>
          )}
          <button type="button" className={`btn ${justPlaced ? '' : 'primary'}`} onClick={print}>
            <Printer size={17} /> {justPlaced || platform.preview ? platform.printLabel : 'Reprint receipt'}
          </button>
          {justPlaced && <button type="button" className="btn primary" onClick={onClose} autoFocus>New order</button>}
        </footer>
      )}
      {createPortal(<Receipt order={order} reprint={!justPlaced} />, document.getElementById('print-root'))}
    </Dialog>
  );
}
