export default function SavsLogo({ className = '', size = 'md', alt = 'SAVS logo' }) {
  return (
    <img
      src="/images/savs-logo.png"
      alt={alt}
      className={`savs-logo savs-logo-${size} ${className}`.trim()}
    />
  );
}
