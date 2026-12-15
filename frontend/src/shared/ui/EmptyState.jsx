import { Inbox } from 'lucide-react';

export default function EmptyState({ icon: Icon = Inbox, title = 'موردی یافت نشد', text, action }) {
  return (
    <div className="empty">
      <span className="empty__icon">
        <Icon size={24} strokeWidth={1.6} />
      </span>
      <p className="empty__title">{title}</p>
      {text && <p className="empty__text">{text}</p>}
      {action}
    </div>
  );
}
