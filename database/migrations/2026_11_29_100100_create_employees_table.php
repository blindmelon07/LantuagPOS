<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employees', function (Blueprint $table) {
            $table->id();
            $table->string('tenant_id');
            $table->unsignedBigInteger('user_id')->nullable(); // optional link to a POS login
            $table->unsignedBigInteger('warehouse_id')->nullable(); // branch the employee works at
            $table->string('employee_code', 50)->nullable();
            $table->string('first_name');
            $table->string('last_name')->nullable();
            $table->string('position')->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('email')->nullable();
            $table->text('address')->nullable();
            $table->date('hired_date')->nullable();
            $table->boolean('status')->default(true);

            // Pay
            $table->string('pay_type', 10)->default('daily'); // daily | monthly | hourly
            $table->decimal('rate', 12, 2)->default(0);
            $table->decimal('work_days_per_month', 5, 2)->default(26);
            $table->decimal('hours_per_day', 4, 2)->default(8);
            $table->decimal('allowance', 12, 2)->default(0); // non-taxable, per payroll

            // Government contributions
            $table->decimal('contribution_basis', 12, 2)->nullable(); // declared monthly salary; null = derived from rate
            $table->boolean('deduct_sss')->default(true);
            $table->boolean('deduct_philhealth')->default(true);
            $table->boolean('deduct_pagibig')->default(true);
            $table->boolean('withhold_tax')->default(true);
            $table->string('tin', 50)->nullable();
            $table->string('sss_no', 50)->nullable();
            $table->string('philhealth_no', 50)->nullable();
            $table->string('pagibig_no', 50)->nullable();

            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'employee_code']);
            $table->foreign('tenant_id')->references('id')->on('tenants')->onUpdate('cascade')->onDelete('cascade');
            $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            $table->foreign('warehouse_id')->references('id')->on('warehouses')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employees');
    }
};
