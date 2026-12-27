import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, getToolName, isToolUIPart } from 'ai';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { api, token } from './api';
import { useOrderUpdates } from './useOrderUpdates';
import { CartPanel } from './CartPanel';
import { suggestionsFor } from './suggestions';
import { ToolCall } from './ToolCall';
import { canListen, canSpeak, speak, useDictation } from './voice';

export function Chat() {
  const transport = useMemo(
    () => new DefaultChatTransport({ api: '/api/chat', headers: () => ({ authorization: `Bearer ${token.get()}` }) }),
    [],
  );
  const { messages, sendMessage, status, error, stop } = useChat({ transport });
  const [text, setText] = useState('');
  const mic = useDictation(setText);
  const [readAloud, setReadAloud] = useState(false);
  const examples = [...suggestionsFor(new Date().getHours()), 'Kuch teekha khana hai, 300 ke andar', 'Where is my order?'];
  const updates = useOrderUpdates();
  const [usual, setUsual] = useState<string>();
  useEffect(() => {
    api<{ restaurantName: string } | null>('/orders/usual')
      .then((u) => setUsual(u?.restaurantName))
      .catch(() => {});
  }, []);
  const end = useRef<HTMLDivElement>(null);
  const busy = status === 'submitted' || status === 'streaming';
  // Changes whenever a tool finishes, so the cart panel refetches mid-reply.
  const version = messages.flatMap((m) => m.parts).filter((p) => isToolUIPart(p) && p.state.startsWith('output')).length;

  // Braces matter: newer browsers return a Promise here, which React would treat as a cleanup function.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, updates]);

  useEffect(() => {
    const last = messages.at(-1);
    if (!readAloud || busy || last?.role !== 'assistant') return;
    const reply = last.parts.map((p) => (p.type === 'text' ? p.text : '')).join(' ').trim();
    if (reply) speak(reply);
  }, [busy, readAloud]);

  function send(value: string) {
    if (!value.trim() || busy) return;
    void sendMessage({ text: value.trim() });
    setText('');
  }
  const submit = (e: FormEvent) => { e.preventDefault(); send(text); };

  return (
    <div className="layout">
      <main className="chat">
        <div className="messages" aria-live="polite">
          {!messages.length && (
            <div>
              <h2>What would you like to eat?</h2>
              {usual && <button onClick={() => send(`My usual from ${usual}, please`)}>Your usual from {usual}?</button>}
              {examples.map((x) => <button key={x} onClick={() => send(x)}>{x}</button>)}
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`message ${m.role}`}>
              {m.parts.map((p, i) => {
                if (p.type === 'text') return <p key={i}>{p.text}</p>;
                if (p.type === 'data-notice') return <p key={i} className="notice">{String(p.data)}. You can change this in Profile.</p>;
                if (isToolUIPart(p)) return <ToolCall key={p.toolCallId} name={String(getToolName(p))} part={p as never} />;
                return null;
              })}
            </div>
          ))}
          {updates.map((u) => (
            <p key={`${u.orderId}:${u.status}`} className="notice" role="status">
              {u.restaurantName}: order {u.status.replaceAll('_', ' ').toLowerCase()}
              {u.status !== 'DELIVERED' && u.status !== 'CANCELLED' &&
                `, expected by ${new Date(u.estimatedDeliveryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
            </p>
          ))}
          {status === 'submitted' && <p>Genie is thinking…</p>}
          {error && <p className="error" role="alert">Message not answered. Check your cart and orders, then try again.</p>}
          <div ref={end} />
        </div>
        <form className="composer" onSubmit={submit}>
          <input aria-label="Message" placeholder="Tell Genie what you want" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          {canListen && <button type="button" aria-pressed={mic.listening} onClick={mic.toggle}>{mic.listening ? 'Listening…' : 'Speak'}</button>}
          {canSpeak && <button type="button" aria-pressed={readAloud} onClick={() => { window.speechSynthesis.cancel(); setReadAloud(!readAloud); }}>Read aloud</button>}
          {busy ? <button type="button" onClick={() => void stop()}>Stop</button> : <button>Send</button>}
        </form>
      </main>
      <CartPanel version={version} />
    </div>
  );
}
