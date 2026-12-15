import { useMemo, useState } from 'react';

import { usePermissions } from '@/features/auth/usePermissions';
import PersonDrawer from '@/features/people/components/PersonDrawer';
import TaskDetailDrawer from '@/features/tasks/components/TaskDetailDrawer';
import TaskFormModal from '@/features/tasks/components/TaskFormModal';
import {
  AlertTriangle,
  Calculator,
  Crown,
  Handshake,
  Headphones,
  Landmark,
  Mail,
  Megaphone,
  Network,
  Package,
  RefreshCw,
  UserRound,
  Users,
} from 'lucide-react';

import { useOrg } from '@/features/org/queries';
import { roleLabel } from '@/entities/user/model';
import { formatDualDate, todayISO } from '@/shared/lib/date';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';
import Button from '@/shared/ui/Button';
import EmptyState from '@/shared/ui/EmptyState';
import PageHeader from '@/shared/ui/PageHeader';
import Spinner from '@/shared/ui/Spinner';

const DEPARTMENT_ICONS = {
  management: Landmark,
  sales: Handshake,
  'online-sales': Megaphone,
  crm: Headphones,
  warehouse: Package,
  accounting: Calculator,
};

function OrgNode({ node, onSelect }) {
  const user = node.user;
  const isOwner = user.role === 'owner';
  const isManager = user.role === 'supervisor';
  const Icon = DEPARTMENT_ICONS[user.department?.slug] ?? Landmark;

  const body = (
    <>
      <Avatar name={user.name} size={isOwner ? 'xl' : isManager ? 'lg' : 'md'} />
        <div className="org-person__body">
          <div className="org-person__title">
            <h3>{user.name}</h3>
            {isOwner ? (
              <Badge tone="gold">
                <Crown size={12} /> مدیرعامل / مالک
              </Badge>
            ) : isManager ? (
              <Badge tone="blue">مدیر</Badge>
            ) : (
              <Badge tone="gray">{roleLabel(user.role)}</Badge>
            )}
          </div>
          <p className="org-person__job">{user.job_title || roleLabel(user.role)}</p>
          <div className="org-person__meta">
            <span>
              <Icon size={13} />
              {user.department?.name ?? 'بدون دپارتمان'}
            </span>
            {isOwner && user.email && (
              <span dir="ltr">
                <Mail size={13} />
                {user.email}
              </span>
            )}
            {!isOwner && !user.manager_id && (
              <span className="org-person__fallback">
                <UserRound size={13} />
                مدیر مستقیم: مدیرعامل (یک درجه بالاتر — بدون مدیر بخش)
              </span>
            )}
            {node.children.length > 0 && (
              <span>
                <Users size={13} />
                {node.children.length} زیرمجموعهٔ مستقیم
              </span>
            )}
          </div>
        </div>
    </>
  );

  return (
    <li className={`org-node ${isOwner ? 'org-node--owner' : isManager ? 'org-node--manager' : ''}`}>
      {onSelect ? (
        <button
          type="button"
          className="org-person org-person--clickable"
          onClick={() => onSelect(user.id)}
          title="مشاهدهٔ پرونده و آرشیو کارها"
        >
          {body}
        </button>
      ) : (
        <article className="org-person">{body}</article>
      )}

      {node.children.length > 0 && (
        <ul className="org-children">
          {node.children.map((child) => (
            <OrgNode key={child.user.id} node={child} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function OrgPage() {
  const { isManager, canSee } = usePermissions();
  const { data, isLoading, isFetching, isError, error, refetch } = useOrg();
  const [showDepartments, setShowDepartments] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [detailTaskId, setDetailTaskId] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const canOpenProfile = isManager && canSee('people');

  const tree = data?.tree ?? null;
  const departments = data?.departments ?? [];

  const totals = useMemo(() => {
    let people = 0;
    let managers = 0;

    const walk = (node) => {
      if (!node) return;
      people += 1;
      if (node.user?.role === 'supervisor') managers += 1;
      (node.children ?? []).forEach(walk);
    };
    walk(tree);

    return {
      people,
      managers,
      departments: departments.length,
      open: departments.reduce((sum, department) => sum + (department.open_tasks_count ?? 0), 0),
    };
  }, [tree, departments]);

  return (
    <>
      <PageHeader
        eyebrow="ساختار سازمانی"
        title="چارت سازمانی تخت جمشید"
        subtitle={`${formatDualDate(todayISO())} · سلسله‌مراتب پویا بر اساس مدیر مستقیم هر نفر`}
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()} loading={isFetching}>
            به‌روزرسانی
          </Button>
        }
      />

      {isError && (
        <div className="alert alert--error" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error?.message || 'دریافت ساختار سازمان انجام نشد.'}</span>
          <button type="button" className="alert__action" onClick={() => refetch()}>
            تلاش دوباره
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="drawer-loading">
          <Spinner size="lg" />
          <span>در حال ترسیم چارت سازمانی…</span>
        </div>
      ) : !tree ? (
        <div className="panel">
          <EmptyState
            icon={Network}
            title="چارت سازمانی هنوز تکمیل نشده است"
            text="با تعریف کاربران و تعیین مدیر مستقیم، چارت سازمانی در این صفحه ساخته می‌شود."
          />
        </div>
      ) : (
        <>
          <div className="org-summary">
            <span className="summary-chip">
              <Users size={14} />
              {totals.people} عضو فعال
            </span>
            <span className="summary-chip summary-chip--blue">
              {totals.managers} مدیر میانی
            </span>
            <span className="summary-chip summary-chip--gold">{totals.departments} دپارتمان</span>
            <span className="summary-chip">{totals.open} تسک باز</span>
            {isFetching && !isLoading && <Spinner />}
          </div>

          <div className="org-chart-panel">
            <ul className="org-tree">
              <OrgNode node={tree} onSelect={canOpenProfile ? (userId) => setSelectedUserId(userId) : undefined} />
            </ul>
          </div>

          <div className="org-toolbar">
            <Button variant="secondary" size="sm" icon={Landmark} onClick={() => setShowDepartments((value) => !value)}>
              {showDepartments ? 'بستن آمار دپارتمان‌ها' : 'نمایش آمار دپارتمان‌ها'}
            </Button>
          </div>

          {showDepartments && (
            <div className="org-departments">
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
                        <p>{department.description || 'دپارتمان سازمانی'}</p>
                      </div>
                    </header>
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
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <PersonDrawer
        userId={selectedUserId}
        open={Boolean(selectedUserId)}
        onClose={() => setSelectedUserId(null)}
        onOpenTask={(task) => {
          setSelectedUserId(null);
          setDetailTaskId(task.id);
        }}
      />

      <TaskDetailDrawer
        taskId={detailTaskId}
        open={Boolean(detailTaskId)}
        onClose={() => setDetailTaskId(null)}
        onEdit={(task) => {
          setDetailTaskId(null);
          setEditingTask(task);
          setTaskFormOpen(true);
        }}
      />

      <TaskFormModal
        open={taskFormOpen}
        task={editingTask}
        defaultDate={editingTask?.due_date || todayISO()}
        onClose={() => {
          setTaskFormOpen(false);
          setEditingTask(null);
        }}
      />
    </>
  );
}
