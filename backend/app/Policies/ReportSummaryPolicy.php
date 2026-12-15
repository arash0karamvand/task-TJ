<?php

namespace App\Policies;

use App\Models\ReportSummary;
use App\Models\User;

class ReportSummaryPolicy
{
    public function createSummary(User $user): bool
    {
        return $user->isSupervisor();
    }

    public function viewSummary(User $user, ReportSummary $summary): bool
    {
        return $user->isOwner() || (int) $summary->manager_id === (int) $user->id;
    }
}
