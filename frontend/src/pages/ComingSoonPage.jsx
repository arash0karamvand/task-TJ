import { Hammer } from 'lucide-react';

export default function ComingSoonPage({ title, description, icon: Icon = Hammer, phase }) {
  return (
    <div className="coming-soon">
      <span className="coming-soon__icon">
        <Icon size={32} strokeWidth={1.5} />
      </span>
      <h1>{title}</h1>
      <p>{description}</p>
      {phase && <span className="coming-soon__badge">در حال آماده‌سازی · فاز {phase}</span>}
    </div>
  );
}
