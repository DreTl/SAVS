import { useEffect, useState } from 'react';

function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function SessionCountdown({ expiresAt, onExpired }) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!expiresAt) return undefined;

    const tick = () => {
      const diff = new Date(expiresAt).getTime() - Date.now();
      setRemaining(Math.max(0, diff));
      if (diff <= 0) onExpired?.();
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, onExpired]);

  const urgent = remaining > 0 && remaining <= 60000;

  return (
    <div className={`session-countdown ${urgent ? 'session-countdown-urgent' : ''}`}>
      <p className="text-slate-400 mb-1 text-uppercase small fw-bold">Expires In</p>
      <div className="session-countdown-value">{formatRemaining(remaining)}</div>
    </div>
  );
}
