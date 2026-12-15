import Spinner from '@/shared/ui/Spinner';

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading = false,
  iconOnly = false,
  block = false,
  className = '',
  type = 'button',
  disabled,
  ...rest
}) {
  const classes = [
    'btn',
    `btn--${variant}`,
    size === 'sm' ? 'btn--sm' : null,
    iconOnly ? 'btn--icon' : null,
    block ? 'btn--block' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} disabled={disabled || loading} {...rest}>
      {loading ? (
        <Spinner />
      ) : (
        Icon && (
          <span className="btn__icon">
            <Icon size={size === 'sm' ? 15 : 17} strokeWidth={2} />
          </span>
        )
      )}
      {!iconOnly && children}
    </button>
  );
}
