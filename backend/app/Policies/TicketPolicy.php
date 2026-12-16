<?php

namespace App\Policies;

use App\Models\Ticket;
use App\Models\User;

class TicketPolicy
{
    public function create(User $user): bool
    {
        // Every active, non-offboarded user with access to the tickets module can open a ticket.
        return $user->is_active
            && ! $user->isOffboarded()
            && ($user->isOwner() || $user->canSeeSection('tickets'));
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

    public function pass(User $user, Ticket $ticket): bool
    {
        // Any viewer can pass the ticket forward at any stage (even when closed; passing reopens it).
        return $this->view($user, $ticket);
    }

    public function changeStatus(User $user, Ticket $ticket): bool
    {
        if ($user->isOwner() || (int) $ticket->creator_id === (int) $user->id) {
            return true;
        }

        return $ticket->recipients()->where('user_id', $user->id)->exists();
    }

    public function close(User $user, Ticket $ticket): bool
    {
        return $user->isOwner() || (int) $ticket->creator_id === (int) $user->id;
    }

    public function manageDomains(User $user): bool
    {
        return $user->isOwner();
    }
}
