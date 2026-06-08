export default function PageShell({ children, watermark = false, className = '', contentClassName = '' }) {
  return (
    <div className={`page-shell${watermark ? ' page-watermark' : ''} ${className}`.trim()}>
      <div className={`page-shell-content ${contentClassName}`.trim()}>{children}</div>
    </div>
  );
}
