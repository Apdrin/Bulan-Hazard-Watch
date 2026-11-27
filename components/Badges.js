export function LevelBadge({ level }) {
  return <span className={`badge level-${String(level).toLowerCase()}`}>{level}</span>;
}

const STATUS_CLASS = {
  Logged: 'status-logged',
  New: 'status-new',
  Acknowledged: 'status-ack',
  'Advisory Posted': 'status-posted',
  Resolved: 'status-resolved',
};

export function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_CLASS[status] || ''}`}>{status}</span>;
}
