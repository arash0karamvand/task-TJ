/**
 * ساخت query string از فیلترها؛ مقادیر خالی حذف می‌شوند.
 */
export function toQuery(params = {}) {
  const search = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || value === false) return;
    search.set(key, String(value));
  });

  const query = search.toString();
  return query ? `?${query}` : '';
}
