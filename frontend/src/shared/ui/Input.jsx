export default function Input({ icon: Icon, error, className = '', ...rest }) {
  return (
    <div className="input-wrap">
      {Icon && (
        <span className="input__icon">
          <Icon size={17} strokeWidth={1.8} />
        </span>
      )}
      <input className={`input ${Icon ? 'input--with-icon' : ''} ${error ? 'input--error' : ''} ${className}`} {...rest} />
    </div>
  );
}
