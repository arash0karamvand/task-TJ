export default function Spinner({ size = 'md', className = '' }) {
  return <span className={`spinner ${size === 'lg' ? 'spinner--lg' : ''} ${className}`} aria-hidden="true" />;
}
