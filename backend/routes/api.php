<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DailyTaskController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DepartmentController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OrgController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\RoleController;
use App\Http\Controllers\Api\ReportSummaryController;
use App\Http\Controllers\Api\TaskAttachmentController;
use App\Http\Controllers\Api\TaskCommentController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\TicketAttachmentController;
use App\Http\Controllers\Api\TicketController;
use App\Http\Controllers\Api\TicketDomainController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

Route::middleware('auth:sanctum')->group(function () {
    // Always available
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::patch('/profile', [AuthController::class, 'updateProfile']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/users/options', [UserController::class, 'options']);
    Route::get('/departments', [DepartmentController::class, 'index']);

    // Dashboard
    Route::middleware('section:dashboard')->group(function () {
        Route::get('/dashboard', DashboardController::class);
    });

    // Calendar uses tasks data but is its own section
    Route::get('/tasks/calendar', [TaskController::class, 'calendar'])->middleware('section:calendar');

    // Tasks (CRUD, delegation, sharing, trash)
    Route::middleware('section:tasks')->group(function () {
        Route::get('/tasks/grouped', [TaskController::class, 'grouped']);
        Route::get('/tasks/delegated', [TaskController::class, 'delegated']);
        Route::get('/tasks/trash', [TaskController::class, 'trash']);
        Route::get('/tasks/assignable-users', [TaskController::class, 'assignableUsers']);
        Route::post('/tasks/{task}/restore', [TaskController::class, 'restore'])->withTrashed();
        Route::delete('/tasks/{task}/force', [TaskController::class, 'forceDelete'])->withTrashed();

        Route::post('/tasks/{task}/delegate', [TaskController::class, 'delegate']);
        Route::post('/tasks/{task}/share', [TaskController::class, 'share']);
        Route::delete('/tasks/{task}/share/{user}', [TaskController::class, 'unshare']);

        Route::apiResource('tasks', TaskController::class);
        Route::patch('/tasks/{task}/status', [TaskController::class, 'updateStatus']);

        Route::get('/tasks/{task}/comments', [TaskCommentController::class, 'index']);
        Route::post('/tasks/{task}/comments', [TaskCommentController::class, 'store']);
        Route::delete('/comments/{comment}', [TaskCommentController::class, 'destroy']);

        Route::get('/tasks/{task}/attachments', [TaskAttachmentController::class, 'index']);
        Route::post('/tasks/{task}/attachments', [TaskAttachmentController::class, 'store']);
        Route::get('/attachments/{attachment}/download', [TaskAttachmentController::class, 'download'])
            ->name('attachments.download');
        Route::delete('/attachments/{attachment}', [TaskAttachmentController::class, 'destroy']);
    });

    // Org chart
    Route::middleware('section:org')->group(function () {
        Route::get('/org', OrgController::class);
    });

    // People directory (managers + owner)
    Route::middleware('section:people')->group(function () {
        Route::get('/users/offboarded', [UserController::class, 'offboarded']);
        Route::get('/users/{user}/archive', [UserController::class, 'archive']);
        Route::get('/users', [UserController::class, 'index']);
        Route::get('/users/{user}', [UserController::class, 'show']);
    });

    // Users & departments management (owner)
    Route::middleware('section:users')->group(function () {
        Route::post('/users', [UserController::class, 'store']);
        Route::patch('/users/{user}', [UserController::class, 'update']);
        Route::patch('/users/{user}/toggle-active', [UserController::class, 'toggleActive']);
        Route::post('/users/{user}/offboard', [UserController::class, 'offboard']);
        Route::get('/roles', [RoleController::class, 'index']);
        Route::post('/roles', [RoleController::class, 'store']);
        Route::patch('/roles/{role}', [RoleController::class, 'update']);
        Route::delete('/roles/{role}', [RoleController::class, 'destroy']);
        Route::post('/departments', [DepartmentController::class, 'store']);
        Route::patch('/departments/{department}', [DepartmentController::class, 'update']);
        Route::delete('/departments/{department}', [DepartmentController::class, 'destroy']);
    });

    // Direct-report permission (owner for everyone, manager for own branch)
    Route::patch('/users/{user}/direct-report', [UserController::class, 'directReport']);

    // Reports & manager summaries
    Route::middleware('section:reports')->group(function () {
        Route::get('/reports/summaries', [ReportSummaryController::class, 'index']);
        Route::post('/reports/summaries', [ReportSummaryController::class, 'store']);
        Route::get('/reports/summaries/{summary}', [ReportSummaryController::class, 'show']);
        Route::get('/reports', [ReportController::class, 'index']);
        Route::post('/reports', [ReportController::class, 'store']);
        Route::get('/reports/{report}', [ReportController::class, 'show']);
    });

    // Daily task schedule / roster (separate from regular tasks)
    Route::middleware('section:daily_tasks')->group(function () {
        Route::get('/daily-tasks/templates', [DailyTaskController::class, 'templates']);
        Route::post('/daily-tasks/templates', [DailyTaskController::class, 'storeTemplate']);
        Route::patch('/daily-tasks/templates/{template}', [DailyTaskController::class, 'updateTemplate']);
        Route::delete('/daily-tasks/templates/{template}', [DailyTaskController::class, 'destroyTemplate']);
        Route::get('/daily-tasks', [DailyTaskController::class, 'index']);
        Route::post('/daily-tasks/occurrences/{occurrence}/complete', [DailyTaskController::class, 'completeOccurrence']);
    });

    // Tickets (domains, workflow, passing, attachments and filters)
    Route::middleware('section:tickets')->group(function () {
        Route::get('/tickets/targets', [TicketController::class, 'targets']);
        Route::get('/ticket-domains', [TicketDomainController::class, 'index']);
        Route::post('/ticket-domains', [TicketDomainController::class, 'store']);
        Route::patch('/ticket-domains/{domain}', [TicketDomainController::class, 'update']);
        Route::delete('/ticket-domains/{domain}', [TicketDomainController::class, 'destroy']);

        Route::get('/tickets', [TicketController::class, 'index']);
        Route::post('/tickets', [TicketController::class, 'store']);
        Route::get('/tickets/{ticket}', [TicketController::class, 'show']);
        Route::post('/tickets/{ticket}/reply', [TicketController::class, 'reply']);
        Route::post('/tickets/{ticket}/pass', [TicketController::class, 'pass']);
        Route::patch('/tickets/{ticket}/status', [TicketController::class, 'updateStatus']);
        Route::patch('/tickets/{ticket}/close', [TicketController::class, 'close']);

        Route::post('/tickets/{ticket}/attachments', [TicketAttachmentController::class, 'store']);
        Route::get('/ticket-attachments/{attachment}/download', [TicketAttachmentController::class, 'download'])
            ->name('ticket-attachments.download');
        Route::delete('/ticket-attachments/{attachment}', [TicketAttachmentController::class, 'destroy']);
    });
});
