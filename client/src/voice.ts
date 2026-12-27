import { useEffect, useRef, useState } from 'react';

const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
export const canListen = !!Recognition;
export const canSpeak = 'speechSynthesis' in window;

/** Speech to text into the message box. The user still presses Send, so a mishearing never orders. */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const active = useRef<any>(null);
  useEffect(() => () => active.current?.abort(), []);

  function toggle() {
    if (listening) return active.current?.stop();
    const r = new Recognition();
    r.lang = 'en-IN';
    r.onresult = (e: any) => onText(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    active.current = r;
    setListening(true);
    r.start();
  }
  return { listening, toggle };
}

export function speak(text: string) {
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = /[\u0900-\u097F]/.test(text) ? 'hi-IN' : 'en-IN';
  window.speechSynthesis.speak(u);
}
