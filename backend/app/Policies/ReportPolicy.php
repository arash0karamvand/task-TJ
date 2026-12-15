<?php

namespace App\Policies;

use App\Models\Report;
use App\Models\ReportSummary;
use App\Models\User;

class ReportPolicy
{
    public function create(User $user): bool
    {
        return ! $user->isOwner();
    }

    public function view(User $user, Report $report): bool
    {
        if ((int) $report->author_id === (int) $user->id) {
            return true;
        }

        if ($report->recipients()->where('user_id', $user->id)->exists()) {
            return true;
        }

        if ($user->isOwner()) {
            // مالک متن خام گزارش‌های مسیر ۱ را فقط از طریق خلاصهٔ مدیر می‌بیند
            return $report->summary_id !== null;
        }

        return false;
    }

    public function createSummary(User $user): bool
    {
        return $user->isSupervisor();
    }

    public function viewSummary(User $user, ReportSummary $summary): bool
    {
        return $user->isOwner() || (int) $summary->manager_id === (int) $user->id;
    }
}
