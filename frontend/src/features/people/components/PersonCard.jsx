import { AlertTriangle, CheckCircle2, ChevronLeft, ListTodo } from 'lucide-react';

import { roleLabel } from '@/entities/user/model';
import Avatar from '@/shared/ui/Avatar';
import Badge from '@/shared/ui/Badge';

const ROLE_TONES = {
  owner: 'gold',
  supervisor: 'blue',
  employee: 'gray',
};

export default function PersonCard({ user, onOpen }) {
  const counts = user.counts ?? {};
  const tone = ROLE_TONES[user.role] ?? 'gray';

  return (
    <button type="button" className="person-card" onClick={() => onOpen?.(user)}>
      <span className="person-card__head">
        <Avatar name={user.name} size="lg" />
        <span className="person-card__identity">
          <strong className="u-truncate">{user.name}</strong>
          <small className="u-truncate">{user.job_title || roleLabel(user.role)}</small>
          <span className="person-card__badges">
            <Badge tone={tone}>{roleLabel(user.role)}</Badge>
            <Badge tone="gray">{user.department?.name ?? 'بدون دپارتمان'}</Badge>
          </span>
        </span>
        <span className="person-card__chevron">
          <ChevronLeft size={17} />
        </span>
      </span>

      <span className="person-card__stats">
        <span className="person-stat person-stat--lapis">
          <ListTodo size={15} />
          <span>
            <strong className="u-num">{counts.open ?? 0}</strong>
            <small>باز</small>
          </span>
        </span>
        <span className="person-stat person-stat--red">
          <AlertTriangle size={15} />
          <span>
            <strong className="u-num">{counts.overdue ?? 0}</strong>
            <small>عقب‌افتاده</small>
          </span>
        </span>
        <span className="person-stat person-stat--green">
          <CheckCircle2 size={15} />
          <span>
            <strong className="u-num">{counts.done ?? 0}</strong>
            <small>انجام‌شده</small>
          </span>
        </span>
      </span>
    </button>
  );
}
