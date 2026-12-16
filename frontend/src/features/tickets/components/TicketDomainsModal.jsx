import { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';

import { useToast } from '@/shared/ui/Toast';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Textarea from '@/shared/ui/Textarea';
import {
  useCreateTicketDomain,
  useDeleteTicketDomain,
  useTicketDomains,
  useUpdateTicketDomain,
} from '../queries';

const emptyForm = {
  name: '',
  slug: '',
  description: '',
  allow_all: false,
  is_active: true,
  sort_order: 0,
  department_ids: [],
  role_ids: [],
  user_ids: [],
};

export default function TicketDomainsModal({ open, onClose }) {
  const toast = useToast();
  const { data, isLoading } = useTicketDomains({ enabled: open });
  const createDomain = useCreateTicketDomain();
  const updateDomain = useUpdateTicketDomain();
  const deleteDomain = useDeleteTicketDomain();

  const domains = data?.data ?? [];
  const meta = data?.meta ?? {};
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  }, [open]);

  const selectDomain = (domain) => {
    setEditingId(domain.id);
    setForm({
      name: domain.name ?? '',
      slug: domain.slug ?? '',
      description: domain.description ?? '',
      allow_all: Boolean(domain.allow_all),
      is_active: Boolean(domain.is_active),
      sort_order: domain.sort_order ?? 0,
      department_ids: (domain.departments ?? []).map((item) => item.id),
      role_ids: (domain.roles ?? []).map((item) => item.id),
      user_ids: (domain.users ?? []).map((item) => item.id),
    });
    setError('');
  };

  const startNew = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  };

  const toggle = (field, id) => {
    setForm((current) => {
      const list = current[field];
      return {
        ...current,
        [field]: list.includes(id) ? list.filter((item) => item !== id) : [...list, id],
      };
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('نام دامنه را وارد کنید.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim() || null,
      description: form.description.trim() || null,
      allow_all: form.allow_all,
      is_active: form.is_active,
      sort_order: Number(form.sort_order) || 0,
      department_ids: form.department_ids,
      role_ids: form.role_ids,
      user_ids: form.user_ids,
    };

    try {
      const response = editingId
        ? await updateDomain.mutateAsync({ id: editingId, payload })
        : await createDomain.mutateAsync(payload);
      toast.success(editingId ? 'دامنهٔ تیکت به‌روزرسانی شد.' : 'دامنهٔ تیکت ساخته شد.');
      setEditingId(response?.data?.id ?? null);
      if (response?.data) selectDomain(response.data);
    } catch (requestError) {
      setError(requestError.message || 'ذخیرهٔ دامنه انجام نشد.');
    }
  };

  const remove = async () => {
    if (!editingId) return;
    if (!window.confirm('این دامنه حذف شود؟')) return;
    try {
      await deleteDomain.mutateAsync(editingId);
      toast.success('دامنه حذف شد.');
      startNew();
    } catch (requestError) {
      toast.error(requestError.message || 'حذف دامنه انجام نشد.');
    }
  };

  const saving = createDomain.isPending || updateDomain.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="دامنه‌های تیکت"
      subtitle="تعیین کنید چه نقش‌ها یا کاربرانی می‌توانند به چه دپارتمان‌هایی تیکت بزنند و چه کسانی مجاز به ارسال به همه هستند."
      wide
      footer={
        <Button variant="secondary" onClick={onClose}>
          بستن
        </Button>
      }
    >
      <div className="ticket-domains-layout">
        <aside className="ticket-domains-list">
          <Button size="sm" icon={Plus} onClick={startNew} className="u-full">
            دامنهٔ جدید
          </Button>
          {isLoading ? (
            <p className="u-dim u-small">در حال دریافت…</p>
          ) : domains.length === 0 ? (
            <p className="u-dim u-small">دامنه‌ای ثبت نشده است.</p>
          ) : (
            domains.map((domain) => (
              <button
                key={domain.id}
                type="button"
                className={`ticket-domain-item ${editingId === domain.id ? 'is-active' : ''}`}
                onClick={() => selectDomain(domain)}
              >
                <strong>{domain.name}</strong>
                <small>
                  {domain.departments.length} دپارتمان · {domain.roles.length} نقش · {domain.users.length} کاربر
                </small>
                <span className="ticket-domain-item__badges">
                  {domain.allow_all && <Badge tone="amber">ارسال به همه</Badge>}
                  {!domain.is_active && <Badge tone="gray">غیرفعال</Badge>}
                </span>
              </button>
            ))
          )}
        </aside>

        <form className="ticket-domain-form form-grid" onSubmit={submit}>
          {error && (
            <div className="alert alert--error form-grid__full" role="alert">{error}</div>
          )}

          <Field label="نام دامنه" htmlFor="domain-name" required className="form-grid__full">
            <Input
              id="domain-name"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="مثلاً دامنهٔ فروشندگان"
              maxLength={120}
              required
            />
          </Field>

          <Field label="توضیح" htmlFor="domain-desc" className="form-grid__full">
            <Textarea
              id="domain-desc"
              rows={2}
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              maxLength={255}
            />
          </Field>

          <label className="pick-option">
            <input
              type="checkbox"
              checked={form.allow_all}
              onChange={(event) => setForm((current) => ({ ...current, allow_all: event.target.checked }))}
            />
            <span className="u-grow">
              <strong>اجازهٔ ارسال به همه</strong>
              <small>همهٔ کاربران/دپارتمان‌ها و گزینهٔ «ارسال به همه» برای دارندگان این دامنه فعال می‌شود.</small>
            </span>
          </label>

          <label className="pick-option">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(event) => setForm((current) => ({ ...current, is_active: event.target.checked }))}
            />
            <span className="u-grow">
              <strong>دامنه فعال است</strong>
              <small>دامنه‌های غیرفعال اعمال نمی‌شوند.</small>
            </span>
          </label>

          <div className="picker-section form-grid__full">
            <span className="field__label">دپارتمان‌های مجاز</span>
            <div className="picker-grid">
              {(meta.departments ?? []).map((department) => {
                const checked = form.department_ids.includes(department.id);
                return (
                  <label key={department.id} className={`pick-option ${checked ? 'is-selected' : ''}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggle('department_ids', department.id)} />
                    <span className="u-grow">
                      <strong>
                        {department.name} {department.is_high_priority && <Badge tone="danger">اولویت بالا</Badge>}
                      </strong>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="picker-section form-grid__full">
            <span className="field__label">نقش‌های دارای این دامنه</span>
            <div className="picker-grid">
              {(meta.roles ?? []).map((role) => {
                const checked = form.role_ids.includes(role.id);
                return (
                  <label key={role.id} className={`pick-option ${checked ? 'is-selected' : ''}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggle('role_ids', role.id)} />
                    <span className="u-grow">
                      <strong>{role.name}</strong>
                      <small>{role.slug}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="picker-section form-grid__full">
            <span className="field__label">کاربران دارای این دامنه (اختیاری)</span>
            <div className="pick-list" style={{ maxHeight: 180 }}>
              {(meta.users ?? []).map((candidate) => {
                const checked = form.user_ids.includes(candidate.id);
                return (
                  <label key={candidate.id} className={`pick-row ${checked ? 'is-selected' : ''}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggle('user_ids', candidate.id)} />
                    <span className="u-grow">
                      <strong>{candidate.name}</strong>
                      <small>{candidate.email}{candidate.department ? ` · ${candidate.department}` : ''}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="drawer-actions form-grid__full">
            <Button type="submit" icon={Save} loading={saving}>
              {editingId ? 'ذخیرهٔ تغییرات' : 'ساخت دامنه'}
            </Button>
            {editingId && (
              <Button type="button" variant="secondary" icon={Trash2} onClick={remove} loading={deleteDomain.isPending}>
                حذف دامنه
              </Button>
            )}
          </div>
        </form>
      </div>
    </Modal>
  );
}
