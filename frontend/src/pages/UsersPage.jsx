import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Handshake,
  Landmark,
  LogOut,
  Package,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react';

import { usePermissions } from '@/features/auth/usePermissions';
import DepartmentFormModal from '@/features/users/components/DepartmentFormModal';
import OffboardModal from '@/features/users/components/OffboardModal';
import OffboardedPanel from '@/features/users/components/OffboardedPanel';
import UserFormModal from '@/features/users/components/UserFormModal';
import RolesPanel from '@/features/roles/components/RolesPanel';
import PersonDrawer from '@/features/people/components/PersonDrawer';
import TaskDetailDrawer from '@/features/tasks/components/TaskDetailDrawer';
import TaskFormModal from '@/features/tasks/components/TaskFormModal';
import { useRoles } from '@/features/roles/queries';
import {
  useDeleteDepartment,
  useDepartments,
  useOffboardedUsers,
  useToggleUserActive,
  useUsers,
} from '@/features/users/queries';
import { ROLE_LABELS, roleLabel } from '@/entities/user/model';
import { formatDualDate, formatMoment, todayISO } from '@/shared/lib/date';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import ConfirmDialog from '@/shared/ui/ConfirmDialog';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Select from '@/shared/ui/Select';
import Spinner from '@/shared/ui/Spinner';
import { useToast } from '@/shared/ui/Toast';

const TABS = [
  { value: 'users', label: 'کاربران', icon: UserCog },
  { value: 'roles', label: 'نقش‌ها', icon: ShieldCheck },
  { value: 'departments', label: 'دپارتمان‌ها', icon: Landmark },
  { value: 'offboarded', label: 'خارج‌شده‌ها', icon: LogOut },
];

const ROLE_FILTERS = [
  { value: '', label: 'همهٔ نقش‌ها' },
  { value: 'owner', label: ROLE_LABELS.owner },
  { value: 'supervisor', label: ROLE_LABELS.supervisor },
  { value: 'employee', label: ROLE_LABELS.employee },
];

const DEPARTMENT_ICONS = {
  management: Landmark,
  sales: Handshake,
  warehouse: Package,
  accounting: Calculator,
  'online-sales': Settings2,
  crm: Users,
};

const ROLE_TONES = {
  owner: 'gold',
  supervisor: 'blue',
  employee: 'gray',
};

export default function UsersPage() {
  const { isOwner } = usePermissions();
  const toast = useToast();

  const [tab, setTab] = useState('users');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [activeFilter, setActiveFilter] = useState('');

  const [userFormOpen, setUserFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [departmentFormOpen, setDepartmentFormOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [offboardUser, setOffboardUser] = useState(null);
  const [archiveUserId, setArchiveUserId] = useState(null);
  const [archiveTaskId, setArchiveTaskId] = useState(null);
  const [archiveEditingTask, setArchiveEditingTask] = useState(null);
  const [archiveTaskFormOpen, setArchiveTaskFormOpen] = useState(false);

  const { data: users = [], isLoading, isFetching, isError, error, refetch } = useUsers();
  const { data: departments = [], isLoading: departmentsLoading } = useDepartments();
  const { data: roles = [] } = useRoles();
  const { data: offboardedUsers = [] } = useOffboardedUsers();
  const toggleUserActive = useToggleUserActive();
  const deleteDepartment = useDeleteDepartment();

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fa');

    return users.filter((user) => {
      if (role && user.role !== role) return false;
      if (activeFilter === 'active' && !user.is_active) return false;
      if (activeFilter === 'inactive' && user.is_active) return false;
      if (!term) return true;
      return [user.name, user.email, user.job_title, user.department?.name]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase('fa').includes(term));
    });
  }, [users, search, role, activeFilter]);

  const totals = useMemo(
    () => ({
      users: users.length,
      active: users.filter((user) => user.is_active).length,
      supervisors: users.filter((user) => user.role === 'supervisor').length,
    }),
    [users],
  );

  const openCreateUser = () => {
    setEditingUser(null);
    setUserFormOpen(true);
  };

  const openEditUser = (user) => {
    setEditingUser(user);
    setUserFormOpen(true);
  };

  const openCreateDepartment = () => {
    setEditingDepartment(null);
    setDepartmentFormOpen(true);
  };

  const openEditDepartment = (department) => {
    setEditingDepartment(department);
    setDepartmentFormOpen(true);
  };

  const runConfirm = async () => {
    if (!confirm) return;

    if (confirm.type === 'user') {
      const user = confirm.item;
      try {
        await toggleUserActive.mutateAsync(user.id);
        toast.success(user.is_active ? 'حساب کاربر غیرفعال شد.' : 'حساب کاربر فعال شد.');
        setConfirm(null);
      } catch (requestError) {
        toast.error(requestError.message || 'تغییر وضعیت کاربر انجام نشد.');
      }
    }

    if (confirm.type === 'department') {
      try {
        await deleteDepartment.mutateAsync(confirm.item.id);
        toast.success('دپارتمان حذف شد.');
        setConfirm(null);
      } catch (requestError) {
        toast.error(requestError.message || 'حذف دپارتمان انجام نشد.');
      }
    }
  };

  if (!isOwner) {
    return (
      <div className="panel">
        <EmptyState
          icon={UserCog}
          title="دسترسی مالک لازم است"
          text="مدیریت کاربران، نقش‌ها و دپارتمان‌ها فقط در اختیار مدیرعامل است."
        />
      </div>
    );
  }

  const confirmLoading = toggleUserActive.isPending || deleteDepartment.isPending;

  return (
    <>
      <PageHeader
        eyebrow="مدیریت سازمان"
        title="کاربران و دپارتمان‌ها"
        subtitle={`${formatDualDate(todayISO())} · ${totals.users} حساب کاربری در ${departments.length} دپارتمان`}
        actions={
          tab === 'users' || tab === 'departments' ? (
            <>
              <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
                به‌روزرسانی
              </Button>
              {tab === 'users' ? (
                <Button icon={Plus} onClick={openCreateUser}>
                  کاربر جدید
                </Button>
              ) : (
                <Button icon={Plus} onClick={openCreateDepartment}>
                  دپارتمان جدید
                </Button>
              )}
            </>
          ) : null
        }
      />

      <div className="admin-tabs" role="tablist" aria-label="بخش مدیریت">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.value}
              type="button"
              className={`admin-tab ${tab === item.value ? 'is-active' : ''}`}
              onClick={() => setTab(item.value)}
            >
              <Icon size={16} />
              {item.label}
              <span className="admin-tab__count">
                {item.value === 'users'
                  ? totals.users
                  : item.value === 'roles'
                    ? roles.length
                    : item.value === 'departments'
                      ? departments.length
                      : offboardedUsers.length}
              </span>
            </button>
          );
        })}
      </div>

      {tab === 'users' ? (
        <>
          <section className="admin-summary">
            <span className="summary-chip">
              <Users size={14} />
              {totals.users} کاربر
            </span>
            <span className="summary-chip summary-chip--green">{totals.active} فعال</span>
            <span className="summary-chip summary-chip--blue">{totals.supervisors} مدیر</span>
            <span className="summary-chip">{departments.length} دپارتمان</span>
            {isFetching && !isLoading && <Spinner />}
          </section>

          <section className="admin-toolbar">
            <div className="search-box">
              <Search size={17} />
              <input
                className="input"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="جست‌وجوی نام، ایمیل یا دپارتمان…"
                aria-label="جست‌وجوی کاربران"
              />
            </div>

            <label className="filter-field">
              <span>نقش</span>
              <Select value={role} onChange={(event) => setRole(event.target.value)}>
                {ROLE_FILTERS.map((option) => (
                  <option key={option.value || 'all'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>

            <label className="filter-field">
              <span>وضعیت</span>
              <Select value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)}>
                <option value="">همه</option>
                <option value="active">فعال</option>
                <option value="inactive">غیرفعال</option>
              </Select>
            </label>
          </section>

          {isError && (
            <div className="alert alert--error" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error?.message || 'دریافت کاربران انجام نشد.'}</span>
              <button type="button" className="alert__action" onClick={() => refetch()}>
                تلاش دوباره
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="task-skeleton-list">
              {Array.from({ length: 5 }).map((_, index) => (
                <span key={index} className="skeleton task-skeleton" />
              ))}
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={Users}
                title="کاربری پیدا نشد"
                text="فیلترها را تغییر دهید یا حساب کاربری جدیدی بسازید."
                action={
                  <Button size="sm" icon={Plus} onClick={openCreateUser}>
                    ساخت کاربر
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>کاربر</th>
                    <th>نقش</th>
                    <th>دپارتمان</th>
                    <th>عنوان شغلی</th>
                    <th>تسک‌ها</th>
                    <th>وضعیت</th>
                    <th aria-label="عملیات" />
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => {
                    const counts = user.counts ?? {};
                    return (
                      <tr key={user.id} className={!user.is_active ? 'is-inactive' : ''}>
                        <td>
                          <div className="user-cell">
                            <Avatar name={user.name} size="sm" />
                            <div>
                              <strong>{user.name}</strong>
                              <small dir="ltr">{user.email}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <Badge tone={ROLE_TONES[user.role] ?? 'gray'}>{roleLabel(user.role)}</Badge>
                        </td>
                        <td>{user.department?.name ?? '—'}</td>
                        <td className="u-muted">{user.job_title || '—'}</td>
                        <td>
                          <span className="table-counts">
                            <span className="is-open">{counts.open ?? 0} باز</span>
                            <span className={counts.overdue ? 'is-overdue' : ''}>{counts.overdue ?? 0} عقب</span>
                          </span>
                        </td>
                        <td>
                          <Badge tone={user.is_active ? 'green' : 'gray'} dot>
                            {user.is_active ? 'فعال' : 'غیرفعال'}
                          </Badge>
                        </td>
                        <td>
                          {user.role !== 'owner' && (
                            <div className="row-actions">
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => openEditUser(user)}
                                title="ویرایش کاربر"
                                aria-label={`ویرایش ${user.name}`}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                className={`icon-btn ${user.is_active ? 'icon-btn--danger' : 'icon-btn--success'}`}
                                onClick={() => setConfirm({ type: 'user', item: user })}
                                title={user.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                                aria-label={`${user.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'} ${user.name}`}
                              >
                                <Power size={15} />
                              </button>
                              {user.is_active && (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  onClick={() => setOffboardUser(user)}
                                  title="خارج‌کردن از سازمان و انتقال تسک‌ها"
                                  aria-label={`خارج‌کردن ${user.name}`}
                                >
                                  <LogOut size={15} />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filteredUsers.length > 0 && (
            <div className="user-cards">
              {filteredUsers.map((user) => {
                const counts = user.counts ?? {};
                return (
                  <article key={user.id} className={`user-card ${!user.is_active ? 'is-inactive' : ''}`}>
                    <header className="user-card__head">
                      <Avatar name={user.name} />
                      <div className="user-card__identity">
                        <strong>{user.name}</strong>
                        <small dir="ltr">{user.email}</small>
                      </div>
                      <Badge tone={user.is_active ? 'green' : 'gray'} dot>
                        {user.is_active ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </header>

                    <div className="user-card__meta">
                      <Badge tone={ROLE_TONES[user.role] ?? 'gray'}>{roleLabel(user.role)}</Badge>
                      {user.department?.name && <Badge tone="gray">{user.department.name}</Badge>}
                      {user.job_title && <span className="user-card__job">{user.job_title}</span>}
                      {(user.roles ?? []).map((role) => (
                        <Badge key={role.id} tone={role.is_manager ? 'blue' : 'gray'}>
                          {role.name}
                        </Badge>
                      ))}
                      {user.manager && <span className="user-card__job">مدیر مستقیم: {user.manager.name}</span>}
                    </div>

                    <div className="user-card__stats">
                      <span className="user-card__stat user-card__stat--open">
                        <strong className="u-num">{counts.open ?? 0}</strong>
                        تسک باز
                      </span>
                      <span className="user-card__stat user-card__stat--overdue">
                        <strong className="u-num">{counts.overdue ?? 0}</strong>
                        عقب‌افتاده
                      </span>
                      <span className="user-card__stat user-card__stat--done">
                        <strong className="u-num">{counts.done ?? 0}</strong>
                        انجام‌شده
                      </span>
                    </div>

                    {user.role !== 'owner' ? (
                      <footer className="user-card__actions">
                        <Button variant="secondary" size="sm" icon={Pencil} onClick={() => openEditUser(user)}>
                          ویرایش
                        </Button>
                        <Button
                          variant={user.is_active ? 'danger' : 'secondary'}
                          size="sm"
                          icon={Power}
                          onClick={() => setConfirm({ type: 'user', item: user })}
                        >
                          {user.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                        </Button>
                        {user.is_active && (
                          <Button variant="secondary" size="sm" icon={LogOut} onClick={() => setOffboardUser(user)}>
                            خارج‌کردن
                          </Button>
                        )}
                      </footer>
                    ) : (
                      <p className="user-card__note">حساب ثابت مدیرعامل؛ نقش‌ها و دسترسی‌های آن قابل تغییر نیست.</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : tab === 'departments' ? (
        <>
          <div className="admin-summary">
            <span className="summary-chip">
              <Landmark size={14} />
              {departments.length} دپارتمان
            </span>
            <span className="summary-chip summary-chip--blue">
              {departments.reduce((sum, department) => sum + (department.users_count ?? 0), 0)} عضو فعال
            </span>
            <span className="summary-chip summary-chip--gold">
              {departments.reduce((sum, department) => sum + (department.open_tasks_count ?? 0), 0)} تسک باز
            </span>
          </div>

          {departmentsLoading ? (
            <div className="dept-grid">
              {Array.from({ length: 4 }).map((_, index) => (
                <span key={index} className="skeleton dept-skeleton" />
              ))}
            </div>
          ) : departments.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={Landmark}
                title="هنوز دپتمانی ثبت نشده است"
                text="با ساخت اولین دپارتمان، ساختار سازمانی و دسترسی دپارتمانی را پایه‌گذاری کنید."
                action={
                  <Button size="sm" icon={Plus} onClick={openCreateDepartment}>
                    ساخت دپارتمان
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="dept-grid">
              {departments.map((department) => {
                const Icon = DEPARTMENT_ICONS[department.slug] ?? Landmark;
                return (
                  <article key={department.id} className="dept-card">
                    <header className="dept-card__head">
                      <span className="dept-card__icon">
                        <Icon size={20} strokeWidth={1.7} />
                      </span>
                      <div>
                        <h3>{department.name}</h3>
                        <p dir="ltr">{department.slug}</p>
                      </div>
                    </header>

                    <p className="dept-card__description">{department.description || 'توضیحی برای این دپارتمان ثبت نشده است.'}</p>

                    <div className="dept-card__facts">
                      <span>
                        <strong className="u-num">{department.users_count ?? 0}</strong>
                        عضو فعال
                      </span>
                      <span>
                        <strong className="u-num">{department.open_tasks_count ?? 0}</strong>
                        تسک باز
                      </span>
                    </div>

                    <footer className="dept-card__foot">
                      <Button variant="secondary" size="sm" icon={Pencil} onClick={() => openEditDepartment(department)}>
                        ویرایش
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={Trash2}
                        onClick={() => setConfirm({ type: 'department', item: department })}
                      >
                        حذف
                      </Button>
                    </footer>
                  </article>
                );
              })}
            </div>
          )}

          <div className="admin-note">
            <AlertTriangle size={15} />
            دپارتمانی که کاربر یا تسک دارد قابل حذف نیست؛ ابتدا اعضا و تسک‌ها را جابه‌جا یا آرشیو کنید.
          </div>
        </>
      ) : tab === 'roles' ? (
        <RolesPanel />
      ) : (
        <OffboardedPanel onOpenArchive={(user) => setArchiveUserId(user.id)} />
      )}

      <UserFormModal
        open={userFormOpen}
        user={editingUser}
        departments={departments}
        users={users}
        roles={roles}
        onClose={() => {
          setUserFormOpen(false);
          setEditingUser(null);
        }}
      />

      <DepartmentFormModal
        open={departmentFormOpen}
        department={editingDepartment}
        onClose={() => {
          setDepartmentFormOpen(false);
          setEditingDepartment(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
        loading={confirmLoading}
        title={
          confirm?.type === 'department'
            ? 'حذف دپارتمان'
            : confirm?.item?.is_active
              ? 'غیرفعال‌سازی حساب'
              : 'فعال‌سازی حساب'
        }
        message={
          confirm?.type === 'department'
            ? `دپارتمان «${confirm.item.name}» حذف شود؟ این کار فقط برای دپارتمان‌های بدون کاربر و تسک امکان‌پذیر است.`
            : confirm?.item?.is_active
              ? `حساب «${confirm.item.name}» غیرفعال شود؟ کاربر دیگر نمی‌تواند وارد سامانه شود.`
              : `حساب «${confirm?.item?.name}» دوباره فعال شود؟`
        }
        confirmLabel={
          confirm?.type === 'department' ? 'حذف' : confirm?.item?.is_active ? 'غیرفعال کن' : 'فعال کن'
        }
      />

      <OffboardModal
        open={Boolean(offboardUser)}
        user={offboardUser}
        onClose={() => setOffboardUser(null)}
        onDone={() => setOffboardUser(null)}
      />

      <PersonDrawer
        userId={archiveUserId}
        open={Boolean(archiveUserId)}
        initialTab="archive"
        onClose={() => setArchiveUserId(null)}
        onOpenTask={(task) => setArchiveTaskId(task.id)}
      />

      <TaskDetailDrawer
        taskId={archiveTaskId}
        open={Boolean(archiveTaskId)}
        onClose={() => setArchiveTaskId(null)}
        onEdit={(task) => {
          setArchiveTaskId(null);
          setArchiveEditingTask(task);
          setArchiveTaskFormOpen(true);
        }}
      />

      <TaskFormModal
        open={archiveTaskFormOpen}
        task={archiveEditingTask}
        defaultDate={archiveEditingTask?.due_date || todayISO()}
        onClose={() => {
          setArchiveTaskFormOpen(false);
          setArchiveEditingTask(null);
        }}
      />
    </>
  );
}
