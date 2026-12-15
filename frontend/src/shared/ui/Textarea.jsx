export default function Textarea({ error, className = '', rows = 4, ...rest }) {
  return <textarea rows={rows} className={`input ${error ? 'input--error' : ''} ${className}`} {...rest} />;
}
