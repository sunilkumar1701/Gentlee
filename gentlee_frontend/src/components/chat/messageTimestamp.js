// ChatResponseService and ConversationStore store creation time as epoch milliseconds.
export function formatMessageTimestamp(timestamp) {
  const value = typeof timestamp === 'number' ? timestamp : Number.NaN;
  if (!Number.isFinite(value) || value <= 0) return 'Time unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time unavailable';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const day = date >= startOfToday ? 'Today' : date >= startOfYesterday ? 'Yesterday'
    : date.getFullYear() === now.getFullYear()
      ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
      : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day}, ${time}`;
}
