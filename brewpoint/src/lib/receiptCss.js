export const RECEIPT_CSS = `
.receipt{width:72mm;max-width:100%;margin:0 auto;color:#1d1310;background:#fff;font:14px/1.45 'Assistant Variable',Arial,sans-serif;font-variant-numeric:tabular-nums}
.receipt header,.receipt footer{text-align:center}
.receipt header strong{display:block;font:600 21px/1.2 'Frank Ruhl Libre Variable',Georgia,serif;margin-bottom:2px}
.receipt p{margin:0}
.receipt hr{border:0;border-top:1px dashed #a4968d;margin:10px 0}
.receipt .r{display:flex;justify-content:space-between;gap:12px}
.receipt .r>:last-child{white-space:nowrap}
.receipt .mod{padding-inline-start:18px;color:#6b5a51}
.receipt .item+.item{margin-top:7px}
.receipt .total{font-size:17px;font-weight:700;margin:4px 0}
.receipt .flag{border:1px solid #1d1310;font-weight:700;text-align:center;margin:10px 0 0;padding:3px}
`;
