import { useEffect, useState } from 'react';
import { FileCheck2, Sparkles } from 'lucide-react';

import { useToast } from '@/shared/ui/Toast';
import Button from '@/shared/ui/Button';
import Field from '@/shared/ui/Field';
import Input from '@/shared/ui/Input';
import Modal from '@/shared/ui/Modal';
import Spinner from '@/shared/ui/Spinner';
import Textarea from '@/shared/ui/Textarea';
import { formatDualDate, formatDualShort, todayISO } from '@/shared/lib/date';
import { useCreateReportSummary, useReports } from '../queries';

export default function SummaryFormModal({ open, onClose }) {
  const toast = useToast();
  const createSummary = useCreateReportSummary();
  const { data: inbox = [], isLoading } = useReports('inbox', { enabled: open });
  const available = inbox.filter((report) => !report.summary_id);

  const [selected, setSelected] = useState([]);
  const [form, setForm] = useState({ title: '', body: '', period_from: todayISO(), period_to: todayISO() });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setSelected([]);
    setForm({ title: '', body: '', period_from: todayISO(), period_to: todayISO() });
    setError('');
    setFieldErrors({});
  }, [open]);

  const buildDraft = (ids) => {
    const chosen = available.filter((report) => ids.includes(report.id));
    if (chosen.length === 0) return '';
    return chosen
      .map(
        (report, index) =>
          `${index + 1}) ${report.title} — ${report.author?.name ?? ''}\n${report.body}`,
      )
      .join('\n\n');
  };

  const toggle = (reportId) => {
    setSelected((current) => {
      const next = current.includes(reportId)
        ? current.filter((id) => id !== reportId)
        : [...current, reportId];
      setForm((prev) => ({ ...prev, body: buildDraft(next) }));
      return next;
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    if (selected.length === 0) {
      setFieldErrors({ report_ids: ['حداقل یک گزارش را برای خلاصه انتخاب کنید.'] });
      return;
    }

    try {
      await createSummary.mutateAsync({
        title: form.title.trim(),
        body: form.body.trim(),
        period_from: form.period_from || null,
        period_to: form.period_to || null,
        report_ids: selected,
      });
      toast.success('خلاصهٔ گزارش‌ها برای مدیرعامل ارسال شد.');
      onClose?.();
    } catch (requestError) {
      setError(requestError.message || 'ثبت خلاصه انجام نشد.');
      setFieldErrors(requestError.errors ?? {});
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="خلاصهٔ گزارش‌ها برای مدیرعامل"
      subtitle="گزارش‌های دریافتی را انتخاب کنید؛ متن خلاصه به‌صورت خودکار پیش‌نویس می‌شود و قابل ویرایش است."
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={createSummary.isPending}>
            انصراف
          </Button>
          <Button type="submit" form="summary-form" icon={FileCheck2} loading={createSummary.isPending}>
            ارسال خلاصه
          </Button>
        </>
      }
    >
      <form id="summary-form" className="form-grid" onSubmit={submit}>
        {error && (
          <div className="alert alert--error form-grid__full" role="alert">
            {error}
          </div>
        )}

        <Field label="عنوان خلاصه" htmlFor="summary-title" required error={fieldErrors.title?.[0]} className="form-grid__full">
          <Input
            id="summary-title"
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            placeholder="مثلاً خلاصهٔ گزارش‌های هفتهٔ جاری"
            maxLength={180}
            required
          />
        </Field>

        <Field
          label="از تاریخ"
          htmlFor="summary-from"
          hint={form.period_from ? formatDualDate(form.period_from) : undefined}
          error={fieldErrors.period_from?.[0]}
        >
          <Input
            id="summary-from"
            type="date"
            dir="ltr"
            value={form.period_from}
            onChange={(event) => setForm((current) => ({ ...current, period_from: event.target.value }))}
          />
        </Field>

        <Field
          label="تا تاریخ"
          htmlFor="summary-to"
          hint={form.period_to ? formatDualDate(form.period_to) : undefined}
          error={fieldErrors.period_to?.[0]}
        >
          <Input
            id="summary-to"
            type="date"
            dir="ltr"
            value={form.period_to}
            onChange={(event) => setForm((current) => ({ ...current, period_to: event.target.value }))}
          />
        </Field>

        <div className="form-grid__full summary-picker">
          <span className="field__label">گزارش‌های دریافتی خلاصه‌نشده <span className="field__required" aria-hidden="true">*</span></span>
          {isLoading ? (
            <div className="drawer-loading">
              <Spinner />
            </div>
          ) : available.length === 0 ? (
            <p className="u-dim u-small">گزارش دریافتی خلاصه‌نشده‌ای وجود ندارد.</p>
          ) : (
            <div className="summary-picker__list">
              {available.map((report) => (
                <label key={report.id} className={`summary-pick ${selected.includes(report.id) ? 'is-selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={selected.includes(report.id)}
                    onChange={() => toggle(report.id)}
                  />
                  <span>
                    <strong>{report.title}</strong>
                    <small>
                      {report.author?.name} · {formatDualShort((report.created_at || '').slice(0, 10))} · {report.route_label}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          )}
          {fieldErrors.report_ids?.[0] && <p className="field__error">{fieldErrors.report_ids[0]}</p>}
        </div>

        <Field label="متن خلاصه" htmlFor="summary-body" required error={fieldErrors.body?.[0]} className="form-grid__full">
          <Textarea
            id="summary-body"
            rows={7}
            value={form.body}
            onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
            placeholder="با انتخاب گزارش‌ها متن پیش‌نویس ساخته می‌شود؛ می‌توانید آن را ویرایش کنید."
            maxLength={20000}
            required
          />
        </Field>

        {selected.length > 0 && (
          <div className="form-grid__full">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={Sparkles}
              onClick={() => setForm((current) => ({ ...current, body: buildDraft(selected) }))}
            >
              ساخت دوبارهٔ متن از گزارش‌های انتخاب‌شده
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
