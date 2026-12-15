export default function PageHeader({ title, subtitle, actions, eyebrow }) {
  return (
    <header className="page-head">
      <div className="page-head__text">
        {eyebrow && <span className="page-head__eyebrow">{eyebrow}</span>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
