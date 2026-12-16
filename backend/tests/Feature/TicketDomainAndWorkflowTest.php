<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Role;
use App\Models\Ticket;
use App\Models\TicketDomain;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TicketDomainAndWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private Department $management;

    private Department $sales;

    private Department $accounting;

    private Department $warehouse;

    private User $owner;

    private User $manager;

    private User $salesEmployee;

    private User $accountant;

    private User $warehouseEmployee;

    protected function setUp(): void
    {
        parent::setUp();

        $this->management = Department::factory()->create(['name' => 'مدیریت', 'slug' => 'management']);
        $this->sales = Department::factory()->create(['name' => 'فروش', 'slug' => 'sales']);
        $this->accounting = Department::factory()->create(['name' => 'حسابداری', 'slug' => 'accounting']);
        $this->warehouse = Department::factory()->create(['name' => 'انبار', 'slug' => 'warehouse']);

        $this->owner = User::factory()->owner()->create(['department_id' => $this->management->id]);
        $this->manager = User::factory()->supervisor()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->salesEmployee = User::factory()->employee()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->manager->id,
        ]);
        $this->accountant = User::factory()->employee()->create([
            'department_id' => $this->accounting->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->warehouseEmployee = User::factory()->employee()->create([
            'department_id' => $this->warehouse->id,
            'manager_id' => $this->owner->id,
        ]);
    }

    private function grantDomain(User $user, array $departmentIds, bool $allowAll = false, string $slug = 'custom'): TicketDomain
    {
        $domain = TicketDomain::query()->create([
            'name' => 'دامنه '.$slug,
            'slug' => $slug.'-'.uniqid(),
            'allow_all' => $allowAll,
            'is_active' => true,
        ]);
        $domain->departments()->sync($departmentIds);
        $domain->users()->sync([$user->id]);

        return $domain;
    }

    private function ticketPayload(array $overrides = []): array
    {
        return array_merge([
            'subject' => 'موضوع آزمایشی',
            'body' => 'متن آزمایشی تیکت',
            'category' => 'other',
            'priority' => 'medium',
        ], $overrides);
    }

    public function test_default_user_can_only_target_own_department_and_restricted_from_all(): void
    {
        Sanctum::actingAs($this->accountant);

        $this->postJson('/api/tickets', $this->ticketPayload([
            'department_ids' => [$this->warehouse->id],
        ]))->assertStatus(422)->assertJsonValidationErrors('department_ids');

        $this->postJson('/api/tickets', $this->ticketPayload([
            'recipient_ids' => [$this->manager->id],
        ]))->assertStatus(422)->assertJsonValidationErrors('recipient_ids');

        $this->postJson('/api/tickets', $this->ticketPayload([
            'scope' => 'all',
        ]))->assertStatus(422)->assertJsonValidationErrors('scope');

        $targets = $this->getJson('/api/tickets/targets')->assertOk();
        $targets->assertJsonPath('data.can_send_all', false);
        $departmentIds = collect($targets->json('data.departments'))->pluck('id');
        $this->assertTrue($departmentIds->contains($this->accounting->id));
        $this->assertFalse($departmentIds->contains($this->warehouse->id));
        $this->assertSame([], $targets->json('data.users'));

        $this->postJson('/api/tickets', $this->ticketPayload([
            'department_ids' => [$this->accounting->id],
        ]))->assertCreated()->assertJsonPath('data.scope', 'selected');
    }

    public function test_domain_can_be_assigned_to_user_or_role_and_respects_high_priority_flag(): void
    {
        $this->warehouse->update(['is_high_priority' => true]);

        $domain = $this->grantDomain($this->accountant, [$this->warehouse->id], false, 'warehouse-only');

        Sanctum::actingAs($this->accountant);
        $targets = $this->getJson('/api/tickets/targets')->assertOk();
        $targets->assertJsonPath('data.can_send_all', false);
        $warehouse = collect($targets->json('data.departments'))->firstWhere('id', $this->warehouse->id);
        $this->assertNotNull($warehouse);
        $this->assertTrue($warehouse['is_high_priority']);

        $this->postJson('/api/tickets', $this->ticketPayload([
            'department_ids' => [$this->warehouse->id],
        ]))->assertCreated();

        $this->postJson('/api/tickets', $this->ticketPayload([
            'department_ids' => [$this->sales->id],
        ]))->assertStatus(422)->assertJsonValidationErrors('department_ids');

        // Assign the same domain to the employee role instead of directly to a user.
        $domain->users()->detach($this->accountant->id);
        $domain->roles()->sync([Role::query()->where('slug', Role::EMPLOYEE_SLUG)->value('id')]);

        Sanctum::actingAs($this->accountant);
        $this->postJson('/api/tickets', $this->ticketPayload([
            'department_ids' => [$this->warehouse->id],
        ]))->assertCreated();
    }

    public function test_owner_manages_ticket_domains_and_department_priority(): void
    {
        Sanctum::actingAs($this->owner);

        $this->getJson('/api/ticket-domains')->assertOk()->assertJsonStructure(['data', 'meta' => ['departments', 'roles', 'users']]);

        $created = $this->postJson('/api/ticket-domains', [
            'name' => 'دامنهٔ فروش و انبار',
            'description' => 'توضیح',
            'allow_all' => false,
            'is_active' => true,
            'department_ids' => [$this->sales->id, $this->warehouse->id],
            'role_ids' => [Role::query()->where('slug', Role::EMPLOYEE_SLUG)->value('id')],
            'user_ids' => [$this->accountant->id],
        ])->assertCreated()
            ->assertJsonPath('data.name', 'دامنهٔ فروش و انبار')
            ->assertJsonCount(2, 'data.departments')
            ->assertJsonCount(1, 'data.roles')
            ->assertJsonCount(1, 'data.users');

        $domainId = $created->json('data.id');

        $this->patchJson("/api/ticket-domains/{$domainId}", [
            'name' => 'دامنهٔ همه',
            'allow_all' => true,
            'department_ids' => [$this->sales->id],
            'role_ids' => [],
            'user_ids' => [$this->accountant->id],
        ])->assertOk()
            ->assertJsonPath('data.name', 'دامنهٔ همه')
            ->assertJsonPath('data.allow_all', true)
            ->assertJsonCount(0, 'data.roles');

        $this->patchJson("/api/departments/{$this->warehouse->id}", [
            'name' => $this->warehouse->name,
            'slug' => $this->warehouse->slug,
            'is_high_priority' => true,
        ])->assertOk()->assertJsonPath('data.is_high_priority', true);

        $this->deleteJson("/api/ticket-domains/{$domainId}")->assertNoContent();

        Sanctum::actingAs($this->accountant);
        $this->getJson('/api/ticket-domains')->assertForbidden();
    }

    public function test_scope_all_broadcasts_ticket_to_every_active_user_and_department(): void
    {
        Sanctum::actingAs($this->owner);

        $created = $this->postJson('/api/tickets', $this->ticketPayload([
            'subject' => 'اطلاعیهٔ همگانی',
            'scope' => 'all',
        ]))->assertCreated()
            ->assertJsonPath('data.scope', 'all')
            ->assertJsonCount(4, 'data.departments');

        $ticketId = $created->json('data.id');
        $recipientIds = collect($created->json('data.recipients'))->pluck('user_id');
        $this->assertTrue($recipientIds->contains($this->manager->id));
        $this->assertTrue($recipientIds->contains($this->salesEmployee->id));
        $this->assertTrue($recipientIds->contains($this->accountant->id));
        $this->assertTrue($recipientIds->contains($this->warehouseEmployee->id));
        $this->assertFalse($recipientIds->contains($this->owner->id));

        Sanctum::actingAs($this->warehouseEmployee);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk();
    }

    public function test_ticket_can_be_passed_at_any_stage_to_any_user_or_department_and_previous_recipients_keep_visibility(): void
    {
        $this->grantDomain($this->accountant, [$this->sales->id], false, 'sales-domain');

        Sanctum::actingAs($this->accountant);
        $ticketId = $this->postJson('/api/tickets', $this->ticketPayload([
            'subject' => 'تیکت قابل پاس‌دادن',
            'recipient_ids' => [$this->manager->id],
        ]))->assertCreated()->json('data.id');

        // Manager passes to a user outside their domain (allowed for passing).
        Sanctum::actingAs($this->manager);
        $passed = $this->postJson("/api/tickets/{$ticketId}/pass", [
            'to_user_ids' => [$this->warehouseEmployee->id],
            'note' => 'لطفاً بررسی انبار',
        ])->assertOk()
            ->assertJsonPath('data.status', 'open');

        $this->assertTrue(collect($passed->json('data.recipients'))->pluck('user_id')->contains($this->warehouseEmployee->id));
        $this->assertTrue(collect($passed->json('data.transfers'))->contains('to_user_id', $this->warehouseEmployee->id));
        $this->assertTrue(collect($passed->json('data.events'))->contains('type', 'passed'));

        // New recipient sees and replies.
        Sanctum::actingAs($this->warehouseEmployee);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk();
        $this->postJson("/api/tickets/{$ticketId}/reply", ['body' => 'بررسی شد.'])->assertOk();

        // Previous recipient and creator still see the ticket and its history.
        Sanctum::actingAs($this->manager);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk()->assertJsonPath('data.replies.0.body', 'بررسی شد.');
        Sanctum::actingAs($this->accountant);
        $this->getJson("/api/tickets/{$ticketId}")->assertOk();

        // An unrelated user who is not a viewer cannot pass the ticket.
        $outsider = User::factory()->employee()->create([
            'department_id' => $this->accounting->id,
            'manager_id' => $this->owner->id,
        ]);
        Sanctum::actingAs($outsider);
        $this->postJson("/api/tickets/{$ticketId}/pass", ['to_all' => true])->assertForbidden();

        // Pass to a department, then to everyone.
        Sanctum::actingAs($this->manager);
        $this->postJson("/api/tickets/{$ticketId}/pass", [
            'to_department_ids' => [$this->warehouse->id],
        ])->assertOk()->assertJsonPath('data.departments.0.id', $this->warehouse->id);

        $this->postJson("/api/tickets/{$ticketId}/pass", [
            'to_all' => true,
            'note' => 'اطلاع به همه',
        ])->assertOk();

        $ticket = Ticket::findOrFail($ticketId);
        $this->assertTrue($ticket->transfers()->where('to_all', true)->exists());

        // Passing a closed ticket reopens it.
        Sanctum::actingAs($this->accountant);
        $this->patchJson("/api/tickets/{$ticketId}/close")->assertOk()->assertJsonPath('data.status', 'closed');
        Sanctum::actingAs($this->warehouseEmployee);
        $this->postJson("/api/tickets/{$ticketId}/pass", [
            'to_user_ids' => [$this->salesEmployee->id],
        ])->assertOk()->assertJsonPath('data.status', 'open')->assertJsonPath('data.closed_at', null);

        // Passing requires at least one target.
        Sanctum::actingAs($this->manager);
        $this->postJson("/api/tickets/{$ticketId}/pass", ['note' => 'بدون مقصد'])->assertStatus(422);
    }

    public function test_ticket_filters_work_for_status_priority_department_search_and_unread(): void
    {
        Sanctum::actingAs($this->owner);

        $first = $this->postJson('/api/tickets', $this->ticketPayload([
            'subject' => 'مغایرت فاکتور ویژه',
            'category' => 'financial',
            'priority' => 'high',
            'department_ids' => [$this->accounting->id],
        ]))->assertCreated()->json('data.id');

        $second = $this->postJson('/api/tickets', $this->ticketPayload([
            'subject' => 'درخواست انبار',
            'category' => 'warehouse',
            'priority' => 'low',
            'department_ids' => [$this->warehouse->id],
        ]))->assertCreated()->json('data.id');

        $this->assertDatabaseHas('tickets', ['code' => 'TK-'.str_pad((string) $first, 6, '0', STR_PAD_LEFT)]);

        $this->getJson('/api/tickets?priority=high')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $first);

        $this->getJson('/api/tickets?category=warehouse')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $second);

        $this->getJson("/api/tickets?department_id={$this->warehouse->id}")->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $second);

        $this->getJson('/api/tickets?q='.urlencode('فاکتور'))->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $first);

        $this->getJson('/api/tickets?sort=oldest')->assertOk()
            ->assertJsonPath('data.0.id', $first);

        Sanctum::actingAs($this->accountant);
        $this->getJson('/api/tickets?unread=1')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $first);
        $this->getJson("/api/tickets/{$first}")->assertOk();
        $this->getJson('/api/tickets?unread=1')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_ticket_attachments_can_be_uploaded_and_downloaded_by_viewers_only(): void
    {
        Storage::fake('local');

        $this->grantDomain($this->accountant, [$this->sales->id], false, 'attach-domain');

        Sanctum::actingAs($this->accountant);
        $ticketId = $this->postJson('/api/tickets', $this->ticketPayload([
            'recipient_ids' => [$this->manager->id],
        ]))->assertCreated()->json('data.id');

        $upload = $this->post("/api/tickets/{$ticketId}/attachments", [
            'file' => UploadedFile::fake()->create('report.pdf', 120, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $attachmentId = $upload->json('data.id');
        $this->assertDatabaseHas('ticket_attachments', ['id' => $attachmentId, 'ticket_id' => $ticketId, 'original_name' => 'report.pdf']);

        $this->getJson("/api/tickets/{$ticketId}")->assertOk()
            ->assertJsonCount(1, 'data.attachments')
            ->assertJsonPath('data.attachments.0.original_name', 'report.pdf');

        Sanctum::actingAs($this->manager);
        $this->get("/api/ticket-attachments/{$attachmentId}/download")->assertOk();

        // Reply with an attachment.
        $this->post("/api/tickets/{$ticketId}/reply", [
            'body' => 'پاسخ با پیوست',
            'attachments' => [UploadedFile::fake()->create('reply.txt', 5, 'text/plain')],
        ], ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('data.replies.0.body', 'پاسخ با پیوست')
            ->assertJsonCount(1, 'data.replies.0.attachments');

        // Outsider cannot download or delete.
        $outsider = User::factory()->employee()->create([
            'department_id' => $this->warehouse->id,
            'manager_id' => $this->owner->id,
        ]);
        Sanctum::actingAs($outsider);
        $this->get("/api/ticket-attachments/{$attachmentId}/download")->assertForbidden();
        $this->deleteJson("/api/ticket-attachments/{$attachmentId}")->assertForbidden();

        Sanctum::actingAs($this->accountant);
        $this->deleteJson("/api/ticket-attachments/{$attachmentId}")->assertNoContent();
    }
}
