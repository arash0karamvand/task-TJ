import { useEffect, useState } from 'react';
import { Building2, Hash } from 'lucide-react';

import { useToast } from '@/shared/ui/Toast';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Textarea from '@/shared/ui/Textarea';
import { useCreateDepartment, useUpdateDepartment } from '../queries';

function initialState(department) {
  return {
    name: department?.name ?? '',
    slug: department?.slug ?? '',
    description: department?.description ?? '',
    sort_order: department?.sort_order ?? 0,
    is_high_priority: Boolean(department?.is_high_priority),
  };
}

export default function DepartmentFormModal({ open, onClose, department = null, onSaved }) {
  const toast = useToast();
  const createDepartment = useCreateDepartment();
  const updateDepartment = useUpdateDepartment();
  const [form, setForm] = useState(() => initialState(department));
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const saving = createDepartment.isPending || updateDepartment.isPending;

  useEffect(() => {
    if (!open) return;
    setForm(initialState(department));
    setError('');
    setFieldErrors({});
  }, [open, department?.id]);

  const change = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim() || null,
      description: form.description.trim() || null,
      sort_order: Number(form.sort_order) || 0,
      is_high_priority: Boolean(form.is_high_priority),
    };

    try {
      const response = department
        ? await updateDepartment.mutateAsync({ id: department.id, payload })
        : await createDepartment.mutateAsync(payload);

      toast.success(department ? 'دپارتمان به‌روزرسانی شد.' : 'دپارتمان جدید ساخته شد.');
      onSaved?.(response.data);
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'ذخیرهٔ دپارتمان انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={department ? 'ویرایش دپارتمان' : 'دپارتمان جدید'}
      subtitle="دپارتمان‌ها ستون‌های ساختار سازمانی و مبنای دسترسی دپارتمانی هستند."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button type="submit" form="department-form" loading={saving} icon={Building2}>
            {department ? 'ذخیرهٔ تغییرات' : 'ساخت دپارتمان'}
          </Button>
        </>
      }
    >
      <form id="department-form" className="form-grid" onSubmit={submit}>
        {error && (
          <div className="alert alert--error form-grid__full" role="alert">
            {error}
          </div>
        )}

        <Field label="نام دپارتمان" htmlFor="department-name" required error={fieldErrors.name?.[0]}>
          <Input
            id="department-name"
            icon={Building2}
            value={form.name}
            onChange={change('name')}
            placeholder="مثلاً فروش حضوری"
            maxLength={100}
            required
          />
        </Field>

        <Field
          label="شناسهٔ لاتین"
          htmlFor="department-slug"
          hint="اختیاری؛ برای آیکون و لینک‌سازی استفاده می‌شود."
          error={fieldErrors.slug?.[0]}
        >
          <Input
            id="department-slug"
            icon={Hash}
            dir="ltr"
            value={form.slug}
            onChange={change('slug')}
            placeholder="sales"
            maxLength={100}
          />
        </Field>

        <Field label="ترتیب نمایش" htmlFor="department-order" hint="عدد کوچک‌تر، بالاتر نمایش داده می‌شود." error={fieldErrors.sort_order?.[0]}>
          <Input
            id="department-order"
            type="number"
            dir="ltr"
            min="0"
            max="1000"
            value={form.sort_order}
            onChange={change('sort_order')}
          />
        </Field>

        <label className="pick-option form-grid__full" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={form.is_high_priority}
            onChange={(event) => setForm((current) => ({ ...current, is_high_priority: event.target.checked }))}
          />
          <span className="u-grow">
            <strong>دپارتمان اولویت‌بالا برای مقصد تیکت</strong>
            <small>ارسال تیکت به این دپارتمان فقط با تخصیص دامنهٔ تیکت مجاز است و در فرم تیکت با نشان اولویت‌بالا نمایش داده می‌شود.</small>
          </span>
        </label>

        <Field label="توضیحات" htmlFor="department-description" error={fieldErrors.description?.[0]} className="form-grid__full">
          <Textarea
            id="department-description"
            rows={3}
            value={form.description}
            onChange={change('description')}
            placeholder="مسئولیت‌ها و محدودهٔ کاری این دپارتمان…"
            maxLength={255}
          />
        </Field>
      </form>
    </Modal>
  );
}
