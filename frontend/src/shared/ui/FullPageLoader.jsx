import Spinner from '@/shared/ui/Spinner';

export default function FullPageLoader({ label = 'در حال بارگذاری…' }) {
  return (
    <div className="full-loader">
      <div className="full-loader__inner">
        <Spinner size="lg" />
        <span>{label}</span>
      </div>
    </div>
  );
}
