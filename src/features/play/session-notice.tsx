import { useEffect, useState } from 'react';
import { Button } from '@/ui/button';
import './session-notice.css';

interface SessionNoticeProps {
  busy: boolean;
  error: string | null;
  pendingLabel?: string;
  onRetry?: () => void;
}

/** A request answered within this time shows no status line: the tapped control has already reacted. */
const PENDING_LABEL_DELAY_MS = 400;

/** Keep the last board intact while a move is confirmed or retried. */
export function SessionNotice({busy, error, pendingLabel = 'Confirming your move…', onRetry}: SessionNoticeProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const id = window.setTimeout(() => setSlow(true), PENDING_LABEL_DELAY_MS);
    return () => { window.clearTimeout(id); setSlow(false); };
  }, [busy]);
  const waiting = busy && slow;
  return <div className="session-notice" data-state={busy ? 'pending' : error ? 'error' : 'idle'}>
    <p className="session-status t-meta" role="status" aria-atomic="true" data-pending={waiting || undefined}>{waiting ? pendingLabel : ''}</p>
    {error && !busy ? <div className="session-error"><p className="t-meta" role="alert">{error}</p>{onRetry ? <Button variant="secondary" onClick={onRetry}>Try again</Button> : null}</div> : null}
  </div>;
}
