export default function Badge({ children, tone = 'gray', dot = false, className = '' }) {
  return <span className={`badge badge--${tone} ${dot ? 'badge--dot' : ''} ${className}`}>{children}</span>;
}
