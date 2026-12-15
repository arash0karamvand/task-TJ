import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, LogOut } from 'lucide-react';

import { formatDualShort } from '@/shared/lib/date';
import { useToast } from '@/shared/ui/Toast';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Modal from '@/shared/ui/Modal';
import Select from '@/shared/ui/Select';
import Spinner from '@/shared/ui/Spinner';
import Textarea from '@/shared/ui/Textarea';
import { useOffboardUser, useUserDetail, useUserOptions } from '../queries';

export default function OffboardModal({ open, user, onClose, onDone }) {
  const toast = useToast();
  const offboardUser = useOffboardUser();
  const { data: detail, isLoading } = useUserDetail(open && user ? user.id : null);
  const { data: users = [] } = useUserOptions({ enabled: open });

  const openTasks = detail?.tasks ?? [];

  const successors = useMemo(
    () => users.filter((candidate) => candidate.is_active !== false && Number(candidate.id) !== Number(user?.id)),
    [users, user?.id],
  );

  const [form, setForm] = useState({ reassign_to_id: '', note: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setForm({ reassign_to_id: '', note: '' });
    setError('');
    setFieldErrors({});
  }, [open, user?.id]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    if (openTasks.length > 0 && !form.reassign_to_id) {
      setFieldErrors({ reassign_to_id: ['برای انتقال تسک‌های باز، جانشین را انتخاب کنید.'] });
      return;
    }

    try {
      const response = await offboardUser.mutateAsync({
        id: user.id,
        payload: {
          reassign_to_id: form.reassign_to_id ? Number(form.reassign_to_id) : null,
          note: form.note.trim() || null,
        },
      });

      toast.success(
        `«${user.name}» به بخش خارج‌شده‌ها منتقل شد` +
          (response.data.reassigned_tasks > 0
            ? ` و ${response.data.reassigned_tasks} تسک باز به ${response.data.reassign_to?.name ?? 'جانشین'} منتقل شد.`
            : '.'),
      );
      onDone?.(response.data);
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'خارج‌کردن کاربر انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="خارج‌کردن کاربر از سازمان"
      subtitle={user ? `${user.name} — ${user.job_title || user.role_label}` : ''}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={offboardUser.isPending}>
            انصراف
          </Button>
          <Button type="submit" form="offboard-form" variant="danger" icon={LogOut} loading={offboardUser.isPending}>
            ثبت خروج و انتقال تسک‌ها
          </Button>
        </>
      }
    >
      <form id="offboard-form" className="form-grid" onSubmit={submit}>
        {error && (
          <div className="alert alert--error form-grid__full" role="alert">
            {error}
          </div>
        )}

        <div className="form-note form-grid__full">
          <AlertTriangle size={15} />
          <span>
            با ثبت خروج، حساب کاربر غیرفعال می‌شود و به بخش «خارج‌شده‌ها» منتقل می‌گردد. گزارش‌ها، سابقهٔ کاری و تسک‌های انجام‌شده در آرشیو او برای مدیر و مدیرعامل باقی می‌ماند.
          </span>
        </div>

        <div className="form-grid__full offboard-tasks">
          <span className="field__label">
            تسک‌های باز کاربر {openTasks.length > 0 && <span className="field__required">*</span>}
          </span>

          {isLoading ? (
            <div className="drawer-loading">
              <Spinner />
            </div>
          ) : openTasks.length === 0 ? (
            <p className="u-dim u-small">این کاربر تسک باز یا در حال انجامی ندارد.</p>
          ) : (
            <>
              <div className="offboard-tasks__list">
                {openTasks.map((task) => (
                  <div key={task.id} className="offboard-task">
                    <strong>{task.title}</strong>
                    <span>
                      <Badge tone={task.priority === 'urgent' ? 'danger' : task.priority === 'high' ? 'amber' : 'gray'}>
                        {task.priority_label}
                      </Badge>
                      {task.due_date && <small>سررسید: {formatDualShort(task.due_date)}</small>}
                    </span>
                  </div>
                ))}
              </div>
              <p className="field__hint">همهٔ این {openTasks.length} تسک باز به جانشین انتخاب‌شده منتقل می‌شوند و انتقال در آرشیو کاربر ثبت می‌گردد.</p>
            </>
          )}
        </div>

        {openTasks.length > 0 && (
          <Field
            label="جانشین (انتقال تسک‌های باز)"
            htmlFor="offboard-successor"
            required
            error={fieldErrors.reassign_to_id?.[0]}
            hint="تسک‌های باز کاربر به این فرد منتقل و دپارتمان تسک با دپارتمان جانشین هماهنگ می‌شود."
            className="form-grid__full"
          >
            <Select
              id="offboard-successor"
              value={form.reassign_to_id}
              onChange={(event) => setForm((current) => ({ ...current, reassign_to_id: event.target.value }))}
              required
            >
              <option value="">انتخاب جانشین…</option>
              {successors.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name} — {candidate.job_title || candidate.role_label}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label="توضیح خروج (اختیاری)" htmlFor="offboard-note" error={fieldErrors.note?.[0]} className="form-grid__full">
          <Textarea
            id="offboard-note"
            rows={2}
            value={form.note}
            onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
            placeholder="مثلاً جابه‌جایی به بخش دیگر یا پایان همکاری…"
            maxLength={255}
          />
        </Field>
      </form>
    </Modal>
  );
}
