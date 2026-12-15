import { avatarGradient, initials } from '@/entities/user/model';

export default function Avatar({ name, size = 'md', className = '', title }) {
  const sizeClass = size === 'sm' ? 'avatar--sm' : size === 'lg' ? 'avatar--lg' : size === 'xl' ? 'avatar--xl' : '';
  return (
    <span
      className={`avatar ${sizeClass} ${className}`}
      style={{ '--avatar-bg': avatarGradient(name) }}
      title={title || name}
      aria-label={name}
    >
      {initials(name)}
    </span>
  );
}
