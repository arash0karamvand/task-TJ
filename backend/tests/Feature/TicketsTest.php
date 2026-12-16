<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Task;
use App\Models\TicketDomain;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TicketsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $manager;

    private User $accountant;

    private User $otherEmployee;

    private User $warehouseUser;

    private Department $sales;

    private Department $warehouse;

    protected function setUp(): void
    {
        parent::setUp();

        $management = Department::factory()->create(['slug' => 'management']);
        $this->sales = Department::factory()->create(['slug' => 'sales']);
        $accounting = Department::factory()->create(['slug' => 'accounting']);
        $this->warehouse = Department::factory()->create(['slug' => 'warehouse']);

        $this->owner = User::factory()->owner()->create(['department_id' => $management->id]);
        $this->manager = User::factory()->supervisor()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->accountant = User::factory()->employee()->create([
            'department_id' => $accounting->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->otherEmployee = User::factory()->employee()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->manager->id,
        ]);
        $this->warehouseUser = User::factory()->employee()->create([
            'department_id' => $this->warehouse->id,
            'manager_id' => $this->owner->id,
        ]);

        // Grant a permissive domain to the workflow test users.
        $domain = TicketDomain::query()->create([
            'name' => 'تست همه',
            'slug' => 'test-all',
            'allow_all' => true,
            'is_active' => true,
        ]);
        $domain->departments()->sync(Department::query()->pluck('id')->all());
        $domain->users()->sync([
            $this->manager->id,
            $this->accountant->id,
            $this->otherEmployee->id,
            $this->warehouseUser->id,
        ]);
    }

    public function test_accountant_creates_ticket_manager_replies_and_marks_read(): void
    {
        Sanctum::actingAs($this->accountant);

        $created = $this->postJson('/api/tickets', [
            'subject' => 'مغایرت فاکتور فروش حضوری',
            'body' => 'فاکتور شمارهٔ ۱۸۴۲ با پرداخت هم‌خوانی ندارد.',
            'category' => 'sales',
            'priority' => 'high',
            'recipient_ids' => [$this->manager->id],
        ])->assertCreated()
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.recipients.0.user_id', $this->manager->id);

        $ticketId = $created->json('data.id');

        // Manager gets an internal notification
        Sanctum::actingAs($this->manager);
        $this->getJson('/api/notifications')->assertOk()->assertJsonPath('data.count', 1);
        $ids = collect($this->getJson('/api/tickets')->assertOk()->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($ticketId));

        $this->getJson("/api/tickets/{$ticketId}")->assertOk();
        $this->getJson('/api/notifications')->assertOk()->assertJsonPath('data.count', 0);

        $this->postJson("/api/tickets/{$ticketId}/reply", ['body' => 'بررسی شد؛ اصلاحیه ارسال شد.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'answered')
            ->assertJsonCount(1, 'data.replies');

        // Accountant sees the answer and replies back
        Sanctum::actingAs($this->accountant);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk()
            ->assertJsonPath('data.replies.0.body', 'بررسی شد؛ اصلاحیه ارسال شد.');

        $this->postJson("/api/tickets/{$ticketId}/reply", ['body' => 'ممنون، ثبت شد.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'open');

        $this->patchJson("/api/tickets/{$ticketId}/close")->assertOk()->assertJsonPath('data.status', 'closed');

        // Closed ticket cannot receive new replies
        $this->postJson("/api/tickets/{$ticketId}/reply", ['body' => 'بسته است'])->assertForbidden();
    }

    public function test_domain_grant_allows_sending_ticket_to_any_department(): void
    {
        Sanctum::actingAs($this->otherEmployee);

        $created = $this->postJson('/api/tickets', [
            'subject' => 'درخواست بررسی موجودی',
            'body' => 'لطفاً موجودی قفسه ۳ بررسی شود.',
            'category' => 'other',
            'priority' => 'medium',
            'department_ids' => [$this->warehouse->id],
        ])->assertCreated()
            ->assertJsonPath('data.departments.0.id', $this->warehouse->id)
            ->assertJsonPath('data.departments.0.name', $this->warehouse->name);

        $ticketId = $created->json('data.id');

        // Every active member of the target department sees and can reply
        Sanctum::actingAs($this->warehouseUser);
        $ids = collect($this->getJson('/api/tickets')->assertOk()->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($ticketId));
        $this->getJson('/api/notifications')->assertOk()->assertJsonPath('data.count', 1);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk();
        $this->getJson('/api/notifications')->assertOk()->assertJsonPath('data.count', 0);
        $this->postJson("/api/tickets/{$ticketId}/reply", ['body' => 'بررسی شد.'])->assertOk();

        // Creator sees the reply; an unrelated department cannot
        Sanctum::actingAs($this->otherEmployee);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk()
            ->assertJsonPath('data.replies.0.body', 'بررسی شد.');

        Sanctum::actingAs($this->accountant);
        $this->getJson("/api/tickets/{$ticketId}")->assertForbidden();

        // Owner has oversight over all tickets
        Sanctum::actingAs($this->owner);
        $this->assertTrue(collect($this->getJson('/api/tickets')->assertOk()->json('data'))->pluck('id')->contains($ticketId));
    }

    public function test_ticket_can_tag_visible_tasks_and_clicking_task_respects_visibility(): void
    {
        $publicTask = Task::factory()->forAssignee($this->otherEmployee, $this->manager)->create([
            'title' => 'پیگیری سفارش مشتری',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);

        Sanctum::actingAs($this->otherEmployee);

        $created = $this->postJson('/api/tickets', [
            'subject' => 'سؤال دربارهٔ سفارش',
            'body' => 'وضعیت این سفارش چیست؟',
            'category' => 'sales',
            'priority' => 'medium',
            'recipient_ids' => [$this->manager->id, $this->warehouseUser->id],
            'task_ids' => [$publicTask->id],
        ])->assertCreated()
            ->assertJsonPath('data.tasks.0.id', $publicTask->id)
            ->assertJsonPath('data.tasks.0.title', 'پیگیری سفارش مشتری');

        $ticketId = $created->json('data.id');

        // Creator sees the tagged task (visible to them)
        $this->getJson("/api/tickets/{$ticketId}")->assertOk()->assertJsonCount(1, 'data.tasks');

        // An unrelated outsider sees the ticket but cannot view the tagged task, so it is omitted
        Sanctum::actingAs($this->warehouseUser);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk()->assertJsonCount(0, 'data.tasks');

        // Manager (branch visibility) sees the tagged task
        Sanctum::actingAs($this->manager);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk()->assertJsonPath('data.tasks.0.id', $publicTask->id);
    }

    public function test_ticket_validation_requires_recipient_and_visible_tasks(): void
    {
        Sanctum::actingAs($this->otherEmployee);

        // No recipient or department
        $this->postJson('/api/tickets', [
            'subject' => 'بدون گیرنده',
            'body' => 'متن',
            'category' => 'other',
            'priority' => 'low',
        ])->assertStatus(422);

        // Only self as recipient is not accepted
        $this->postJson('/api/tickets', [
            'subject' => 'فقط خودم',
            'body' => 'متن',
            'category' => 'other',
            'priority' => 'low',
            'recipient_ids' => [$this->otherEmployee->id],
        ])->assertStatus(422);

        // Invalid recipient id
        $this->postJson('/api/tickets', [
            'subject' => 'گیرنده نامعتبر',
            'body' => 'متن',
            'category' => 'other',
            'priority' => 'low',
            'recipient_ids' => [99999],
        ])->assertStatus(422);

        // Tagging a task that is not visible to the creator is rejected
        $hiddenTask = Task::factory()->forAssignee($this->warehouseUser, $this->owner)->private()->create();

        $this->postJson('/api/tickets', [
            'subject' => 'تگ تسک نامرئی',
            'body' => 'متن',
            'category' => 'other',
            'priority' => 'low',
            'recipient_ids' => [$this->manager->id],
            'task_ids' => [$hiddenTask->id],
        ])->assertStatus(422);
    }

    public function test_ticket_close_is_limited_to_creator_or_owner(): void
    {
        Sanctum::actingAs($this->accountant);
        $ticketId = $this->postJson('/api/tickets', [
            'subject' => 'تیکت آزمایشی',
            'body' => 'متن',
            'category' => 'financial',
            'priority' => 'medium',
            'recipient_ids' => [$this->manager->id],
        ])->assertCreated()->json('data.id');

        Sanctum::actingAs($this->manager);
        $this->patchJson("/api/tickets/{$ticketId}/close")->assertForbidden();

        Sanctum::actingAs($this->owner);
        $this->patchJson("/api/tickets/{$ticketId}/close")->assertOk()->assertJsonPath('data.status', 'closed');
    }
}
