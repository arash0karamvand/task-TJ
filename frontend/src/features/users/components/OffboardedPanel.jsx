import { useState } from 'react';
import { AlertTriangle, Archive, LogOut, RotateCcw, UserRound } from 'lucide-react';

import { formatMoment } from '@/shared/lib/date';
import { useToast } from '@/shared/ui/Toast';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import ConfirmDialog from '@/shared/ui/ConfirmDialog';
import EmptyState from '@/shared/ui/EmptyState';
import Spinner from '@/shared/ui/Spinner';
import { useOffboardedUsers, useToggleUserActive } from '../queries';

export default function OffboardedPanel({ onOpenArchive }) {
  const toast = useToast();
  const { data: users = [], isLoading, isFetching, isError, error, refetch } = useOffboardedUsers();
  const toggleActive = useToggleUserActive();
  const [confirm, setConfirm] = useState(null);

  const restore = async () => {
    if (!confirm) return;
    try {
      await toggleActive.mutateAsync(confirm.id);
      toast.success(`«${confirm.name}» دوباره فعال شد و از بخش خارج‌شده‌ها برداشته شد.`);
      setConfirm(null);
    } catch (requestError) {
      toast.error(requestError.message || 'بازگرداندن کاربر انجام نشد.');
      setConfirm(null);
    }
  };

  return (
    <div className="offboarded-panel">
      <div className="admin-summary">
        <span className="summary-chip">
          <LogOut size={14} />
          {users.length} نفر خارج‌شده
        </span>
        {isFetching && !isLoading && <Spinner />}
        <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => refetch()} loading={isFetching}>
          به‌روزرسانی
        </Button>
      </div>

      <div className="admin-note">
        <AlertTriangle size={15} />
        کاربران خارج‌شده دیگر وارد سامانه نمی‌شوند و در فهرست‌های فعال (سازمان، افراد، مسئولان تسک) دیده نمی‌شوند؛ اما گزارش‌ها، تسک‌های انجام‌شده و سابقهٔ انتقال کارهایشان در «آرشیو کارها» برای مدیر و مدیرعامل باقی می‌ماند.
      </div>

      {isError && (
        <div className="alert alert--error" role="alert" style={{ marginTop: 12 }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت فهرست خارج‌شده‌ها انجام نشد.'}</span>
          <button type="button" className="alert__action" onClick={() => refetch()}>
            تلاش دوباره
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="task-skeleton-list" style={{ marginTop: 12 }}>
          {Array.from({ length: 3 }).map((_, index) => (
            <span key={index} className="skeleton task-skeleton" />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={LogOut}
            title="هنوز کسی خارج نشده است"
            text="وقتی کارمندی از سازمان خارج شود، از دکمهٔ «خارج‌کردن» در تب کاربران استفاده کنید تا تسک‌های بازش منتقل و آرشیوش حفظ شود."
          />
        </div>
      ) : (
        <div className="offboarded-list">
          {users.map((user) => (
            <article key={user.id} className="offboarded-card">
              <header className="user-card__head">
                <Avatar name={user.name} />
                <div className="user-card__identity">
                  <strong>{user.name}</strong>
                  <small dir="ltr">{user.email}</small>
                </div>
                <Badge tone="gray" dot>
                  خارج‌شده
                </Badge>
              </header>

              <div className="user-card__meta">
                {user.job_title && <span className="user-card__job">{user.job_title}</span>}
                {user.department?.name && <Badge tone="gray">{user.department.name}</Badge>}
                {user.manager && <Badge tone="blue">مدیر: {user.manager.name}</Badge>}
              </div>

              <div className="offboarded-card__facts">
                <span>
                  <LogOut size={13} /> تاریخ خروج: {user.left_at ? formatMoment(user.left_at) : '—'}
                </span>
                {user.offboarded_by && (
                  <span>
                    <UserRound size={13} /> ثبت توسط: {user.offboarded_by.name}
                  </span>
                )}
                <span>
                  <Archive size={13} /> {user.reports_count ?? 0} گزارش در آرشیو
                </span>
              </div>

              {user.offboard_note && <p className="offboarded-card__note">توضیح: {user.offboard_note}</p>}

              <footer className="user-card__actions">
                <Button variant="secondary" size="sm" icon={Archive} onClick={() => onOpenArchive?.(user)}>
                  مشاهدهٔ آرشیو کارها
                </Button>
                <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => setConfirm(user)}>
                  بازگرداندن
                </Button>
              </footer>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={restore}
        loading={toggleActive.isPending}
        title="بازگرداندن کاربر"
        message={`«${confirm?.name ?? ''}» دوباره فعال شود؟ حساب او از حالت خارج‌شده خارج می‌شود و می‌تواند وارد سامانه شود.`}
        confirmLabel="بازگرداندن"
      />
    </div>
  );
}
