export default function Select({ error, className = '', children, ...rest }) {
  return (
    <select className={`input ${error ? 'input--error' : ''} ${className}`} {...rest}>
      {children}
    </select>
  );
}
