import type { DynamicToolUIPart } from 'ai';

const LABELS: Record<string, string> = {
  search_restaurants: 'Searching restaurants', get_menu: 'Reading the menu', add_to_cart: 'Updating the cart',
  view_cart: 'Checking the cart', preview_order: 'Preparing the order preview', place_order: 'Placing the order',
  track_order: 'Tracking the order', cancel_order: 'Cancelling the order', record_allergy: 'Saving an allergy',
};

interface Result {
  isError?: boolean;
  content?: { text?: string }[];
  structuredContent?: any;
}

function Ticket({ p }: { p: any }) {
  return (
    <div className="ticket">
      <h3>{p.restaurantName}</h3>
      <ul>
        {p.items.map((i: any) => <li key={i.dishId}><span>{i.quantity} × {i.name}</span><span>₹{i.lineTotal}</span></li>)}
      </ul>
      <p className="total"><span>Item total</span><span>₹{p.itemTotal}</span></p>
      <p>To {p.deliveryAddress}, in about {p.etaMinutes} minutes.</p>
      {p.overBudget && <p className="error">Above your usual budget of ₹{p.budget}.</p>}
      {p.allergenNotice && <p>{p.allergenNotice}</p>}
      <p><strong>Reply “yes” to place this order.</strong></p>
    </div>
  );
}

export function ToolCall({ name, part }: { name: string; part: DynamicToolUIPart }) {
  const out = part.state === 'output-available' ? (part.output as Result) : undefined;
  const failed = part.state === 'output-error' || !!out?.isError;
  const state = failed ? 'not done' : out ? 'done' : 'running';
  return (
    <>
      <details className={failed ? 'tool failed' : 'tool'}>
        <summary>{LABELS[name] ?? name}: {state}</summary>
        <pre>{JSON.stringify({ tool: name, input: part.input, result: out?.structuredContent ?? out?.content?.[0]?.text ?? (part as any).errorText }, null, 2)}</pre>
      </details>
      {name === 'preview_order' && !failed && out?.structuredContent && <Ticket p={out.structuredContent} />}
    </>
  );
}
