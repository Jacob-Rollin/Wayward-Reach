import { chatLayer } from './dom';

interface BubbleEntry {
  el: HTMLDivElement;
  timer: number;
}

const CHAT_BUBBLE_MS = 4000;
const bubbles = new Map<string, BubbleEntry>();

export function showChatBubble(id: string, text: string, persistent = false): void {
  let entry = bubbles.get(id);
  if (!entry) {
    const el = document.createElement('div');
    el.className = 'overhead-chat-bubble';
    el.hidden = true;
    chatLayer.appendChild(el);
    entry = { el, timer: 0 };
    bubbles.set(id, entry);
  }
  entry.el.textContent = text;
  entry.el.hidden = true;
  entry.el.style.animation = 'none';
  void entry.el.offsetWidth;
  entry.el.style.animation = '';
  window.clearTimeout(entry.timer);
  entry.timer = persistent ? 0 : window.setTimeout(() => removeChatBubble(id), CHAT_BUBBLE_MS + 120);
}

export function updateChatBubbleAnchor(id: string, x: number, y: number, visible: boolean): void {
  const entry = bubbles.get(id);
  if (!entry) return;
  if (!visible) {
    entry.el.hidden = true;
    return;
  }
  entry.el.hidden = false;
  entry.el.style.left = `${Math.max(70, Math.min(window.innerWidth - 70, x))}px`;
  entry.el.style.top = `${Math.max(58, Math.min(window.innerHeight - 70, y))}px`;
}

export function removeChatBubble(id: string): void {
  const entry = bubbles.get(id);
  if (!entry) return;
  window.clearTimeout(entry.timer);
  entry.el.remove();
  bubbles.delete(id);
}

export function resetChatBubbles(): void {
  for (const id of Array.from(bubbles.keys())) removeChatBubble(id);
}
