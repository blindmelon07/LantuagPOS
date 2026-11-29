<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payroll_runs', function (Blueprint $table) {
            $table->id();
            $table->string('tenant_id');
            $table->string('reference', 50)->nullable();
            $table->unsignedBigInteger('warehouse_id')->nullable(); // null = all branches
            $table->date('period_start');
            $table->date('period_end');
            $table->date('pay_date');
            $table->string('frequency', 20); // weekly | semi_monthly | monthly
            $table->string('contribution_mode', 10)->default('split'); // split | full | none
            $table->string('status', 10)->default('draft'); // draft | approved | paid

            $table->unsignedInteger('employee_count')->default(0);
            $table->decimal('gross_pay', 14, 2)->default(0);
            $table->decimal('total_deductions', 14, 2)->default(0);
            $table->decimal('net_pay', 14, 2)->default(0);
            $table->decimal('employer_contributions', 14, 2)->default(0);

            $table->text('notes')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->unsignedBigInteger('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->unsignedBigInteger('expense_id')->nullable(); // salary expense posted when paid
            $table->timestamps();

            $table->index(['tenant_id', 'period_start']);
            $table->foreign('tenant_id')->references('id')->on('tenants')->onUpdate('cascade')->onDelete('cascade');
            $table->foreign('warehouse_id')->references('id')->on('warehouses')->nullOnDelete();
            $table->foreign('expense_id')->references('id')->on('expenses')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payroll_runs');
    }
};
