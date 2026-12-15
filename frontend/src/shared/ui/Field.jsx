export default function Field({ label, htmlFor, error, hint, children, className = '', required = false }) {
  return (
    <div className={`field ${className}`}>
      {label && (
        <label className="field__label" htmlFor={htmlFor}>
          {label}
          {required && (
            <span className="field__required" title="فیلد اجباری" aria-hidden="true">
              {' '}*
            </span>
          )}
        </label>
      )}
      {children}
      {error ? <span className="field__error">{error}</span> : hint ? <span className="field__hint">{hint}</span> : null}
    </div>
  );
}
