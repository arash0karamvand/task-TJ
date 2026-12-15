<?php

namespace App\Policies;

use App\Models\Ticket;
use App\Models\User;

class TicketPolicy
{
    public function create(User $user): bool
    {
        // Every active user can open a ticket to any section or person.
        return true;
    }

    public function view(User $user, Ticket $ticket): bool
    {
        if ($user->isOwner() || (int) $ticket->creator_id === (int) $user->id) {
            return true;
        }

        if ($ticket->recipients()->where('user_id', $user->id)->exists()) {
            return true;
        }

        return $user->department_id !== null
            && $ticket->departmentRecipients()->where('department_id', $user->department_id)->exists();
    }

    public function reply(User $user, Ticket $ticket): bool
    {
        return $this->view($user, $ticket);
    }

    public function close(User $user, Ticket $ticket): bool
    {
        return $user->isOwner() || (int) $ticket->creator_id === (int) $user->id;
    }
}
