// Quick-chat phrases and message sanitising shared by Game, Network and UI.

export const QUICK_CHAT_PHRASES = [
  'Follow me!',
  'Boss fight!',
  'Need food!',
  'Nice parry!',
  'Trade?',
  'On my way!',
] as const;

export const CHAT_MAX_LENGTH = 80;

export function sanitizeChatText(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CHAT_MAX_LENGTH);
}
