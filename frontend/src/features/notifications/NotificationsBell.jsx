import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

import { api } from '@/shared/api/client';
import { queryKeys } from '@/shared/api/queryKeys';
import { faDigits, formatMoment } from '@/shared/lib/date';

export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  const { data } = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: async () => (await api.get('/notifications')).data,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const count = data?.count ?? 0;
  const items = data?.items ?? [];

  return (
    <div className="notif" ref={ref}>
      <button
        type="button"
        className={`icon-btn notif__btn ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((value) => !value)}
        aria-label={`اعلان‌ها${count ? ` — ${count} خوانده‌نشده` : ''}`}
        aria-expanded={open}
      >
        <Bell size={18} />
        {count > 0 && <span className="notif__badge">{count > 9 ? '۹+' : faDigits(count)}</span>}
      </button>

      {open && (
        <div className="notif__panel" role="menu">
          <div className="notif__head">
            <strong>اعلان‌ها</strong>
            <span>{count ? `${faDigits(count)} خوانده‌نشده` : 'همه خوانده شده'}</span>
          </div>

          {items.length > 0 ? (
            <ul className="notif__list">
              {items.map((item, index) => (
                <li key={`${item.type}-${item.id}-${index}`}>
                  <button
                    type="button"
                    className="notif__item"
                    onClick={() => {
                      setOpen(false);
                      navigate(item.url);
                    }}
                  >
                    <span className={`notif__dot notif__dot--${item.type}`} aria-hidden="true" />
                    <span className="notif__text">
                      <strong>{item.title}</strong>
                      <small>
                        {item.subtitle}
                        {item.created_at ? ` · ${formatMoment(item.created_at)}` : ''}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="notif__empty">اعلان خوانده‌نشده‌ای ندارید.</p>
          )}
        </div>
      )}
    </div>
  );
}
