export const PRIORITY_LIST = [
  { value: 'urgent', label: 'فوری', tone: 'danger', order: 0 },
  { value: 'high', label: 'بالا', tone: 'amber', order: 1 },
  { value: 'medium', label: 'متوسط', tone: 'blue', order: 2 },
  { value: 'low', label: 'پایین', tone: 'gray', order: 3 },
];

export const PRIORITY_MAP = Object.fromEntries(PRIORITY_LIST.map((item) => [item.value, item]));

export const STATUS_LIST = [
  { value: 'todo', label: 'در انتظار', tone: 'gray' },
  { value: 'in_progress', label: 'در حال انجام', tone: 'blue' },
  { value: 'done', label: 'انجام‌شده', tone: 'green' },
  { value: 'canceled', label: 'لغو‌شده', tone: 'gray' },
];

export const STATUS_MAP = Object.fromEntries(STATUS_LIST.map((item) => [item.value, item]));

export const OPEN_STATUSES = ['todo', 'in_progress'];

export const VISIBILITY_OPTIONS = [
  { value: 'department', label: 'دپارتمانی', hint: 'هم‌دپارتمانی‌ها تسک را می‌بینند.' },
  { value: 'private', label: 'محرمانه', hint: 'فقط مسئول، سازنده و مدیریت.' },
];

export const priorityMeta = (value) => PRIORITY_MAP[value] ?? PRIORITY_MAP.medium;
export const statusMeta = (value) => STATUS_MAP[value] ?? STATUS_MAP.todo;

export const isOpenTask = (task) => OPEN_STATUSES.includes(task?.status);
export const isDoneTask = (task) => task?.status === 'done';

export function prioritySort(a, b) {
  return priorityMeta(a.priority).order - priorityMeta(b.priority).order;
}
