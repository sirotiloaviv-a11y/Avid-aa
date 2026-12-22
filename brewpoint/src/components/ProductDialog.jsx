import { Check, Flame, Snowflake } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MAX_LINE_QUANTITY, lineUsage, shortages, unitPrice } from '../../shared/pos.js';
import { count, money } from '../lib/format.js';
import { ProductIcon } from './icons.jsx';
import { Dialog, Stepper } from './ui.jsx';

/** Finds a makeable starting selection, or null when the product is sold out. */
export function firstAvailable(product, options, stockOf) {
  const all = product.customizationIds.map((id) => options.get(id)).filter(Boolean);
  const sizes = all.filter((c) => c.kind === 'size').slice(0, 1);
  const temps = all.filter((c) => c.kind === 'temperature');
  const milks = [null, ...all.filter((c) => c.group === 'milk')];
  for (const milk of milks)
    for (const temp of temps.length ? temps : [null]) {
      const selected = [...sizes, temp, milk].filter(Boolean);
      if (!shortages(lineUsage(product, selected), stockOf).length) return selected;
    }
  return null;
}

const Option = ({ on, disabled, onClick, children, note }) => (
  <button type="button" className="option" role="radio" aria-checked={on} disabled={disabled && !on} onClick={onClick}>
    {children}
    <small>{disabled && !on ? 'Out of stock' : note}</small>
  </button>
);

export function ProductDialog({ product, line, cart, onClose }) {
  const { options, stock } = cart.index;
  const stockOf = cart.remaining(line?.key);
  const all = useMemo(() => product.customizationIds.map((id) => options.get(id)).filter(Boolean), [product, options]);
  const [ids, setIds] = useState(() => new Set((line?.selected ?? firstAvailable(product, options, stockOf) ?? []).map((c) => c.id)));
  const [quantity, setQuantity] = useState(line?.quantity ?? 1);

  const selected = all.filter((c) => ids.has(c.id));
  const without = (c) => selected.filter((s) => s.id !== c.id && !(c.group && s.group === c.group));
  const fits = (sel, qty = 1) => !shortages(lineUsage(product, sel, qty), stockOf).length;
  const choose = (c, optional) =>
    setIds(new Set([...without(c), ...(optional && ids.has(c.id) ? [] : [c])].map((s) => s.id)));

  const sizes = all.filter((c) => c.kind === 'size');
  const temps = all.filter((c) => c.kind === 'temperature');
  const milks = all.filter((c) => c.group === 'milk');
  const extras = all.filter((c) => c.kind === 'addon' && !c.group);
  const milk = selected.find((c) => c.group === 'milk');
  const noMilkSwap = selected.filter((c) => c.group !== 'milk');
  const missing = shortages(lineUsage(product, selected, quantity), stockOf);
  const each = unitPrice(product, selected);
  const plus = (c) => (c.priceCents ? `+${money(c.priceCents)}` : null);

  return (
    <Dialog title={product.name} description={product.description} onClose={onClose} className="product-dialog">
      <div className="dialog-scroll">
        {sizes.length > 0 && (
          <fieldset role="radiogroup"><legend>Size</legend>
            <div className="options three">
              {sizes.map((c) => (
                <Option key={c.id} on={ids.has(c.id)} disabled={!fits([...without(c), c])} onClick={() => choose(c)} note={plus(c) ?? 'Base price'}>
                  <b className="letter">{c.code.toUpperCase()}</b>{c.name}
                </Option>
              ))}
            </div>
          </fieldset>
        )}
        {temps.length > 1 && (
          <fieldset role="radiogroup"><legend>Temperature</legend>
            <div className="options two">
              {temps.map((c) => (
                <Option key={c.id} on={ids.has(c.id)} disabled={!fits([...without(c), c])} onClick={() => choose(c)}>
                  {c.code === 'hot' ? <Flame size={19} strokeWidth={1.6} /> : <Snowflake size={19} strokeWidth={1.6} />}{c.name}
                </Option>
              ))}
            </div>
          </fieldset>
        )}
        {milks.length > 0 && (
          <fieldset role="radiogroup"><legend>Milk</legend>
            <div className="options three">
              <Option on={!milk} disabled={!fits(noMilkSwap)} onClick={() => setIds(new Set(noMilkSwap.map((c) => c.id)))} note="Included">Whole Milk</Option>
              {milks.map((c) => (
                <Option key={c.id} on={ids.has(c.id)} disabled={!fits([...without(c), c])} onClick={() => choose(c)} note={plus(c)}>{c.name}</Option>
              ))}
            </div>
          </fieldset>
        )}
        {extras.length > 0 && (
          <fieldset><legend>Add-ons</legend>
            <div className="checks">
              {extras.map((c) => {
                const on = ids.has(c.id);
                const out = !on && !fits([...selected, c]);
                return (
                  <button type="button" key={c.id} className="check" role="checkbox" aria-checked={on} disabled={out} onClick={() => choose(c, true)}>
                    <i>{on && <Check size={14} strokeWidth={3} />}</i>
                    <span>{c.name}</span>
                    <small>{out ? 'Out of stock' : plus(c)}</small>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        {!all.some((c) => c.kind !== 'temperature') && (
          <div className="plain-product"><ProductIcon name={product.icon} size={46} /></div>
        )}
      </div>
      <footer className="dialog-foot add-foot">
        {missing.length > 0 && (
          <p className="warn-line" role="alert">
            Only enough {missing.map((m) => stock.get(m.inventoryId)?.name).join(' and ')} for fewer than {count(quantity, 'item')}.
          </p>
        )}
        <Stepper value={quantity} onChange={setQuantity} max={MAX_LINE_QUANTITY} canAdd={fits(selected, quantity + 1)} label="Quantity" />
        <button
          type="button" className="btn primary big" disabled={missing.length > 0}
          onClick={() => { cart.put(product, selected.map((c) => c.id), quantity, line?.key); onClose(true); }}
        >
          <span>{line ? 'Update Order' : 'Add to Order'}</span><span>{money(each * quantity)}</span>
        </button>
      </footer>
    </Dialog>
  );
}
