import { useMemo, useState } from 'react';
import { AlertTriangle, KeyRound, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, UserCog, Users } from 'lucide-react';

import { SECTION_OPTIONS } from '@/entities/user/model';
import { useToast } from '@/shared/ui/Toast';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import ConfirmDialog from '@/shared/ui/ConfirmDialog';
import EmptyState from '@/shared/ui/EmptyState';
import Spinner from '@/shared/ui/Spinner';
import { useDeleteRole, useRoles } from '../queries';
import RoleFormModal from './RoleFormModal';

const SECTION_LABELS = Object.fromEntries(SECTION_OPTIONS.map((section) => [section.value, section.label]));

export default function RolesPanel() {
  const toast = useToast();
  const { data: roles = [], isLoading, isFetching, isError, error, refetch } = useRoles();
  const deleteRole = useDeleteRole();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const totals = useMemo(
    () => ({
      total: roles.length,
      custom: roles.filter((role) => !role.is_system).length,
      managers: roles.filter((role) => role.is_manager).length,
    }),
    [roles],
  );

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (role) => {
    setEditing(role);
    setFormOpen(true);
  };

  const runDelete = async () => {
    if (!confirm) return;
    try {
      await deleteRole.mutateAsync(confirm.id);
      toast.success('نقش حذف شد.');
      setConfirm(null);
    } catch (requestError) {
      toast.error(requestError.message || 'حذف نقش انجام نشد.');
      setConfirm(null);
    }
  };

  return (
    <div className="roles-panel">
      <div className="admin-summary">
        <span className="summary-chip">
          <ShieldCheck size={14} />
          {totals.total} نقش
        </span>
        <span className="summary-chip summary-chip--blue">{totals.managers} نقش مدیریتی</span>
        <span className="summary-chip summary-chip--gold">{totals.custom} نقش سفارشی</span>
        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
          به‌روزرسانی
        </Button>
        <Button size="sm" icon={Plus} onClick={openCreate}>
          نقش جدید
        </Button>
      </div>

      <div className="admin-note">
        <AlertTriangle size={15} />
        نقش‌ها ماژولار هستند: هر کاربر می‌تواند چند نقش هم‌زمان داشته باشد و دسترسی او اجتماع دسترسی‌های نقش‌هایش است (مگر دسترسی اختصاصی برای او تعیین شده باشد). با حذف یا تغییر یک نقش، گزارش‌ها و آرشیو کارهای کاربر حفظ می‌شوند.
      </div>

      {isError && (
        <div className="alert alert--error" role="alert" style={{ marginTop: 12 }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت نقش‌ها انجام نشد.'}</span>
          <button type="button" className="alert__action" onClick={() => refetch()}>
            تلاش دوباره
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="dept-grid" style={{ marginTop: 12 }}>
          {Array.from({ length: 3 }).map((_, index) => (
            <span key={index} className="skeleton dept-skeleton" />
          ))}
        </div>
      ) : roles.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={ShieldCheck}
            title="هنوز نقشی تعریف نشده است"
            text="با ساخت نقش‌های ماژولار، دسترسی کاربران را مدیریت کنید."
            action={
              <Button size="sm" icon={Plus} onClick={openCreate}>
                نقش جدید
              </Button>
            }
          />
        </div>
      ) : (
        <div className="roles-grid">
          {roles.map((role) => (
            <article key={role.id} className={`role-card ${role.is_manager ? 'role-card--manager' : ''}`}>
              <header className="role-card__head">
                <span className="role-card__icon">
                  {role.is_manager ? <UserCog size={19} /> : <KeyRound size={19} />}
                </span>
                <div className="u-grow">
                  <h3>{role.name}</h3>
                  <p>{role.description || 'بدون توضیح'}</p>
                </div>
                {role.is_system && <Badge tone="gray">سیستمی</Badge>}
              </header>

              <div className="role-card__badges">
                {role.is_manager && <Badge tone="blue">نقش مدیریتی</Badge>}
                {role.can_create_tickets && <Badge tone="amber">ایجاد تیکت برای مدیران</Badge>}
                {role.is_owner_role && <Badge tone="gold">مدیرعامل — دسترسی کامل</Badge>}
                <Badge tone="gray">
                  <Users size={12} /> {role.users_count ?? 0} کاربر
                </Badge>
              </div>

              <div className="role-card__permissions">
                {role.is_owner_role ? (
                  <span className="permission-pill permission-pill--gold">همهٔ بخش‌ها</span>
                ) : (role.permissions ?? []).length > 0 ? (
                  (role.permissions ?? []).map((permission) => (
                    <span key={permission} className="permission-pill">
                      {SECTION_LABELS[permission] ?? permission}
                    </span>
                  ))
                ) : (
                  <span className="u-dim u-small">بدون دسترسی به بخش‌ها</span>
                )}
              </div>

              <footer className="role-card__foot">
                {!role.is_owner_role && (
                  <Button variant="secondary" size="sm" icon={Pencil} onClick={() => openEdit(role)}>
                    ویرایش
                  </Button>
                )}
                {!role.is_system && (
                  <Button variant="danger" size="sm" icon={Trash2} onClick={() => setConfirm(role)}>
                    حذف
                  </Button>
                )}
              </footer>
            </article>
          ))}
        </div>
      )}

      <RoleFormModal
        open={formOpen}
        role={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={runDelete}
        loading={deleteRole.isPending}
        title="حذف نقش"
        message={`نقش «${confirm?.name ?? ''}» حذف شود؟ اگر به کاربری تخصیص یافته باشد، ابتدا باید از کاربران جدا شود؛ گزارش‌ها و آرشیو کارها دست‌نخورده می‌مانند.`}
        confirmLabel="حذف نقش"
      />
    </div>
  );
}
