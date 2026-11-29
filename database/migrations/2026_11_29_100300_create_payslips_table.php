<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payslips', function (Blueprint $table) {
            $table->id();
            $table->string('tenant_id');
            $table->unsignedBigInteger('payroll_run_id');
            $table->unsignedBigInteger('employee_id');

            // Snapshot of the employee's pay terms when the payslip was computed
            $table->string('employee_name');
            $table->string('position')->nullable();
            $table->string('pay_type', 10);
            $table->decimal('rate', 12, 2)->default(0);
            $table->decimal('daily_rate', 12, 4)->default(0);
            $table->decimal('hourly_rate', 12, 4)->default(0);

            // Attendance / inputs for the period
            $table->decimal('days_worked', 6, 2)->default(0);
            $table->decimal('hours_worked', 7, 2)->default(0);
            $table->decimal('absent_days', 6, 2)->default(0);
            $table->unsignedInteger('late_minutes')->default(0);
            $table->decimal('overtime_hours', 6, 2)->default(0);
            $table->decimal('night_diff_hours', 6, 2)->default(0);
            $table->decimal('regular_holiday_worked', 5, 2)->default(0);
            $table->decimal('regular_holiday_unworked', 5, 2)->default(0);
            $table->decimal('special_holiday_worked', 5, 2)->default(0);
            $table->decimal('allowance', 12, 2)->default(0);
            $table->decimal('other_earnings', 12, 2)->default(0);
            $table->decimal('cash_advance', 12, 2)->default(0);
            $table->decimal('loan_deduction', 12, 2)->default(0);
            $table->decimal('other_deductions', 12, 2)->default(0);

            // Computed earnings
            $table->decimal('basic_pay', 12, 2)->default(0);
            $table->decimal('overtime_pay', 12, 2)->default(0);
            $table->decimal('night_diff_pay', 12, 2)->default(0);
            $table->decimal('holiday_pay', 12, 2)->default(0);
            $table->decimal('late_deduction', 12, 2)->default(0);
            $table->decimal('absence_deduction', 12, 2)->default(0);
            $table->decimal('gross_pay', 12, 2)->default(0);
            $table->decimal('taxable_income', 12, 2)->default(0);

            // Computed deductions
            $table->decimal('sss_ee', 12, 2)->default(0);
            $table->decimal('philhealth_ee', 12, 2)->default(0);
            $table->decimal('pagibig_ee', 12, 2)->default(0);
            $table->decimal('withholding_tax', 12, 2)->default(0);
            $table->decimal('total_deductions', 12, 2)->default(0);
            $table->decimal('net_pay', 12, 2)->default(0);

            // Employer share (not deducted from the employee)
            $table->decimal('sss_er', 12, 2)->default(0);
            $table->decimal('sss_ec', 12, 2)->default(0);
            $table->decimal('philhealth_er', 12, 2)->default(0);
            $table->decimal('pagibig_er', 12, 2)->default(0);

            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['payroll_run_id', 'employee_id']);
            $table->foreign('tenant_id')->references('id')->on('tenants')->onUpdate('cascade')->onDelete('cascade');
            $table->foreign('payroll_run_id')->references('id')->on('payroll_runs')->onDelete('cascade');
            // Employees with payslips can't be deleted (deactivate them instead).
            $table->foreign('employee_id')->references('id')->on('employees')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payslips');
    }
};
