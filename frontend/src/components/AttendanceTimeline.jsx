function formatTime(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function AttendanceTimeline({ timeline = [], status }) {
  return (
    <div className="attendance-timeline">
      {timeline.map((step) => (
        <div
          key={step.stage}
          className={`attendance-timeline-step ${step.completed ? 'completed' : 'pending'}`}
        >
          <div className="attendance-timeline-marker">
            {step.completed ? '✓' : '○'}
          </div>
          <div className="attendance-timeline-content">
            <strong>{step.label}</strong>
            <small className="text-slate-400 d-block">{formatTime(step.time)}</small>
          </div>
        </div>
      ))}
      {status === 'flagged' && (
        <div className="attendance-timeline-flag text-danger small mt-2">
          Flagged for review
        </div>
      )}
    </div>
  );
}
