const ROOTS = new Set([
  'tasks',
  'task',
  'calendar',
  'dashboard',
  'users',
  'user',
  'departments',
  'org',
  'people',
  'reports',
  'report',
  'report-summaries',
  'report-summary',
  'tickets',
  'ticket-targets',
  'ticket-domains',
  'daily-tasks',
  'daily-task-templates',
  'ticket',
  'notifications',
  'roles',
]);

/** بعد از تغییر داده، همهٔ نماهای کاری را تازه می‌کند. */
export function invalidateWorkspace(queryClient) {
  return queryClient.invalidateQueries({
    predicate: (query) => ROOTS.has(query.queryKey?.[0]),
  });
}
