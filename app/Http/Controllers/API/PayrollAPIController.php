<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\AppBaseController;
use App\Models\Employee;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\PayrollRun;
use App\Models\Payslip;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PayrollCalculator;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class PayrollAPIController extends AppBaseController
{
    const SALARY_EXPENSE_CATEGORY = 'Salaries and Wages';

    /* ------------------------------------------------------------ options */

    /** Dropdown data for the payroll screens (avoids depending on the warehouse/user permissions). */
    public function options(): JsonResponse
    {
        return $this->sendResponse([
            'warehouses' => Warehouse::orderBy('name')->get(['id', 'name']),
            'users' => User::orderBy('first_name')->get(['id', 'first_name', 'last_name', 'email'])
                ->map(fn ($u) => ['id' => $u->id, 'name' => trim($u->first_name . ' ' . $u->last_name), 'email' => $u->email]),
        ], 'Payroll options retrieved successfully');
    }

    /* ------------------------------------------------------------ employees */

    public function employees(Request $request): JsonResponse
    {
        $query = Employee::with('warehouse:id,name')->orderByDesc('status')->orderBy('first_name')->orderBy('last_name');
        if ($request->filled('status')) {
            $query->where('status', $request->boolean('status'));
        }

        return $this->sendResponse($query->get(), 'Employees retrieved successfully');
    }

    public function storeEmployee(Request $request): JsonResponse
    {
        $employee = Employee::create($this->validateEmployee($request));

        return $this->sendResponse($employee->load('warehouse:id,name'), 'Employee saved successfully');
    }

    public function updateEmployee(Request $request, int $id): JsonResponse
    {
        $employee = Employee::findOrFail($id);
        $employee->update($this->validateEmployee($request, $employee->id));

        return $this->sendResponse($employee->load('warehouse:id,name'), 'Employee updated successfully');
    }

    public function deleteEmployee(int $id): JsonResponse
    {
        $employee = Employee::findOrFail($id);
        if (Payslip::where('employee_id', $employee->id)->exists()) {
            return $this->sendError('This employee already has payslips. Set them to inactive instead of deleting.');
        }
        $employee->delete();

        return $this->sendSuccess('Employee deleted successfully');
    }

    private function validateEmployee(Request $request, ?int $ignoreId = null): array
    {
        $tenantId = Auth::user()->tenant_id;
        $data = $request->validate([
            'employee_code' => ['nullable', 'string', 'max:50', Rule::unique('employees', 'employee_code')->where('tenant_id', $tenantId)->ignore($ignoreId)],
            'first_name' => ['required', 'string', 'max:191'],
            'last_name' => ['nullable', 'string', 'max:191'],
            'position' => ['nullable', 'string', 'max:191'],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email', 'max:191'],
            'address' => ['nullable', 'string', 'max:1000'],
            'hired_date' => ['nullable', 'date'],
            'status' => ['boolean'],
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')->where('tenant_id', $tenantId)],
            'user_id' => ['nullable', 'integer', Rule::exists('users', 'id')->where('tenant_id', $tenantId)],
            'pay_type' => ['required', Rule::in(Employee::PAY_TYPES)],
            'rate' => ['required', 'numeric', 'gt:0', 'max:9999999'],
            'work_days_per_month' => ['required', 'numeric', 'min:1', 'max:31'],
            'hours_per_day' => ['required', 'numeric', 'min:1', 'max:24'],
            'allowance' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'contribution_basis' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'deduct_sss' => ['boolean'],
            'deduct_philhealth' => ['boolean'],
            'deduct_pagibig' => ['boolean'],
            'withhold_tax' => ['boolean'],
            'tin' => ['nullable', 'string', 'max:50'],
            'sss_no' => ['nullable', 'string', 'max:50'],
            'philhealth_no' => ['nullable', 'string', 'max:50'],
            'pagibig_no' => ['nullable', 'string', 'max:50'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $data['allowance'] = $data['allowance'] ?? 0;
        $data['contribution_basis'] = ($data['contribution_basis'] ?? null) ?: null;

        return $data;
    }

    /* ------------------------------------------------------------ runs */

    public function runs(): JsonResponse
    {
        return $this->sendResponse(
            PayrollRun::with('warehouse:id,name')->orderByDesc('period_start')->orderByDesc('id')->get(),
            'Payroll runs retrieved successfully'
        );
    }

    public function showRun(int $id): JsonResponse
    {
        return $this->sendResponse($this->runPayload(PayrollRun::findOrFail($id)), 'Payroll run retrieved successfully');
    }

    /** Create a draft run with a payslip for every active employee (optionally one branch only). */
    public function storeRun(Request $request): JsonResponse
    {
        $tenantId = Auth::user()->tenant_id;
        $data = $request->validate([
            'period_start' => ['required', 'date'],
            'period_end' => ['required', 'date', 'after_or_equal:period_start'],
            'pay_date' => ['required', 'date'],
            'frequency' => ['required', Rule::in(PayrollRun::FREQUENCIES)],
            'contribution_mode' => ['required', Rule::in(PayrollRun::CONTRIBUTION_MODES)],
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')->where('tenant_id', $tenantId)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $employees = Employee::where('status', true)
            ->when($data['warehouse_id'] ?? null, fn ($q, $warehouseId) => $q->where('warehouse_id', $warehouseId))
            ->get();
        if ($employees->isEmpty()) {
            return $this->sendError('There are no active employees to include in this payroll.');
        }

        $run = DB::transaction(function () use ($data, $employees) {
            $run = PayrollRun::create(array_merge($data, [
                'status' => PayrollRun::DRAFT,
                'created_by' => Auth::id(),
            ]));
            $run->update(['reference' => 'PAY-' . str_pad($run->id, 5, '0', STR_PAD_LEFT)]);

            foreach ($employees as $employee) {
                $this->createPayslip($run, $employee);
            }
            $run->refreshTotals();

            return $run;
        });

        return $this->sendResponse($this->runPayload($run), 'Payroll created successfully');
    }

    /** Change the run's header while it is a draft; payslips are recomputed. */
    public function updateRun(Request $request, int $id): JsonResponse
    {
        $run = $this->draftRun($id);
        $data = $request->validate([
            'pay_date' => ['required', 'date'],
            'contribution_mode' => ['required', Rule::in(PayrollRun::CONTRIBUTION_MODES)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        DB::transaction(function () use ($run, $data) {
            $run->update($data);
            $run->payslips()->get()->each(fn (Payslip $payslip) => $this->recompute($run, $payslip));
            $run->refreshTotals();
        });

        return $this->sendResponse($this->runPayload($run->fresh()), 'Payroll updated successfully');
    }

    public function deleteRun(int $id): JsonResponse
    {
        $run = $this->draftRun($id);
        $run->delete();

        return $this->sendSuccess('Payroll deleted successfully');
    }

    /** Re-read every employee's current rate and settings, keeping the entered attendance. */
    public function recalculate(int $id): JsonResponse
    {
        $run = $this->draftRun($id);
        DB::transaction(function () use ($run) {
            $run->payslips()->with('employee')->get()->each(function (Payslip $payslip) use ($run) {
                $this->recompute($run, $payslip, $payslip->employee);
            });
            $run->refreshTotals();
        });

        return $this->sendResponse($this->runPayload($run->fresh()), 'Payroll recalculated successfully');
    }

    public function approve(int $id): JsonResponse
    {
        $run = $this->draftRun($id);
        if ($run->payslips()->where('net_pay', '<', 0)->exists()) {
            return $this->sendError('Some payslips have a negative net pay. Reduce their deductions before approving.');
        }
        $run->update(['status' => PayrollRun::APPROVED, 'approved_by' => Auth::id(), 'approved_at' => now()]);

        return $this->sendResponse($this->runPayload($run), 'Payroll approved successfully');
    }

    /** Send an approved or paid run back to draft. A paid run's salary expense is removed. */
    public function reopen(int $id): JsonResponse
    {
        $run = PayrollRun::findOrFail($id);
        if ($run->isDraft()) {
            return $this->sendError('This payroll is already a draft.');
        }

        DB::transaction(function () use ($run) {
            $expenseId = $run->expense_id;
            $run->update([
                'status' => PayrollRun::DRAFT,
                'approved_by' => null,
                'approved_at' => null,
                'paid_at' => null,
                'expense_id' => null,
            ]);
            if ($expenseId) {
                Expense::whereKey($expenseId)->delete();
            }
        });

        return $this->sendResponse($this->runPayload($run->fresh()), 'Payroll reopened');
    }

    /** Mark an approved run as paid and post its cost (gross pay + employer share) as an expense. */
    public function pay(Request $request, int $id): JsonResponse
    {
        $run = PayrollRun::findOrFail($id);
        if ($run->status !== PayrollRun::APPROVED) {
            return $this->sendError('Only an approved payroll can be marked as paid.');
        }
        $tenantId = Auth::user()->tenant_id;
        $data = $request->validate([
            'paid_date' => ['required', 'date'],
            'record_expense' => ['required', 'boolean'],
            'warehouse_id' => ['required_if:record_expense,true', 'nullable', 'integer', Rule::exists('warehouses', 'id')->where('tenant_id', $tenantId)],
        ]);

        DB::transaction(function () use ($run, $data) {
            $expenseId = null;
            if ($data['record_expense']) {
                $category = $this->salaryExpenseCategory();
                $amount = round($run->gross_pay + $run->employer_contributions, 2);
                $expense = Expense::create([
                    'date' => $data['paid_date'],
                    'warehouse_id' => $data['warehouse_id'],
                    'expense_category_id' => $category->id,
                    'amount' => $amount,
                    'title' => 'Payroll ' . $run->reference . ' (' . $run->period_start->format('M j') . ' - ' . $run->period_end->format('M j, Y') . ')',
                    'details' => sprintf(
                        'Gross pay %s + employer SSS/PhilHealth/Pag-IBIG %s. Net pay to employees %s, withheld deductions %s.',
                        number_format($run->gross_pay, 2),
                        number_format($run->employer_contributions, 2),
                        number_format($run->net_pay, 2),
                        number_format($run->total_deductions, 2)
                    ),
                    'user_id' => Auth::id(),
                ]);
                $expense->update(['reference_code' => getSettingValue('expense_code') . '_11' . $expense->id]);
                $expenseId = $expense->id;
            }

            $run->update([
                'status' => PayrollRun::PAID,
                'paid_at' => Carbon::parse($data['paid_date'])->setTimeFrom(now()),
                'expense_id' => $expenseId,
            ]);
        });

        return $this->sendResponse($this->runPayload($run->fresh()), 'Payroll marked as paid');
    }

    /* ------------------------------------------------------------ payslips */

    public function addEmployee(Request $request, int $id): JsonResponse
    {
        $run = $this->draftRun($id);
        $data = $request->validate(['employee_id' => ['required', 'integer']]);
        $employee = Employee::findOrFail($data['employee_id']);
        if (Payslip::where('payroll_run_id', $run->id)->where('employee_id', $employee->id)->exists()) {
            return $this->sendError('This employee is already in this payroll.');
        }

        DB::transaction(function () use ($run, $employee) {
            $this->createPayslip($run, $employee);
            $run->refreshTotals();
        });

        return $this->sendResponse($this->runPayload($run->fresh()), 'Employee added to payroll');
    }

    public function updatePayslip(Request $request, int $id, int $payslipId): JsonResponse
    {
        $run = $this->draftRun($id);
        $payslip = Payslip::where('payroll_run_id', $run->id)->findOrFail($payslipId);

        $rules = array_fill_keys(Payslip::INPUT_FIELDS, ['nullable', 'numeric', 'min:0', 'max:9999999']);
        $rules['late_minutes'] = ['nullable', 'integer', 'min:0', 'max:100000'];
        $rules['notes'] = ['nullable', 'string', 'max:1000'];
        $data = $request->validate($rules);
        foreach (Payslip::INPUT_FIELDS as $field) {
            $data[$field] = $data[$field] ?? 0;
        }

        DB::transaction(function () use ($run, $payslip, $data) {
            $payslip->fill($data);
            $this->recompute($run, $payslip);
            $run->refreshTotals();
        });

        return $this->sendResponse($this->runPayload($run->fresh()), 'Payslip updated successfully');
    }

    public function removePayslip(int $id, int $payslipId): JsonResponse
    {
        $run = $this->draftRun($id);
        Payslip::where('payroll_run_id', $run->id)->findOrFail($payslipId)->delete();
        $run->refreshTotals();

        return $this->sendResponse($this->runPayload($run->fresh()), 'Employee removed from payroll');
    }

    /* ------------------------------------------------------------ helpers */

    /** The store's existing salaries category (e.g. "Salaries & Wages"), or a new one. */
    private function salaryExpenseCategory(): ExpenseCategory
    {
        $existing = ExpenseCategory::where(fn ($q) => $q->where('name', 'like', '%salar%')
            ->orWhere('name', 'like', '%wage%')
            ->orWhere('name', 'like', '%payroll%'))
            ->orderBy('id')
            ->first();

        return $existing ?? ExpenseCategory::create([
            'name' => self::SALARY_EXPENSE_CATEGORY,
            'description' => 'Payroll: gross pay and employer contributions',
        ]);
    }

    private function draftRun(int $id): PayrollRun
    {
        $run = PayrollRun::findOrFail($id);
        abort_unless($run->isDraft(), 422, 'This payroll is ' . $run->status . '. Reopen it to make changes.');

        return $run;
    }

    private function runPayload(PayrollRun $run): array
    {
        $run->load(['warehouse:id,name', 'payslips']);
        $payslips = $run->payslips;

        return array_merge($run->toArray(), [
            'totals' => [
                'basic_pay' => round($payslips->sum('basic_pay'), 2),
                'overtime_pay' => round($payslips->sum('overtime_pay'), 2),
                'holiday_pay' => round($payslips->sum('holiday_pay'), 2),
                'allowance' => round($payslips->sum('allowance'), 2),
                'sss_ee' => round($payslips->sum('sss_ee'), 2),
                'philhealth_ee' => round($payslips->sum('philhealth_ee'), 2),
                'pagibig_ee' => round($payslips->sum('pagibig_ee'), 2),
                'withholding_tax' => round($payslips->sum('withholding_tax'), 2),
                'sss_er' => round($payslips->sum('sss_er') + $payslips->sum('sss_ec'), 2),
                'philhealth_er' => round($payslips->sum('philhealth_er'), 2),
                'pagibig_er' => round($payslips->sum('pagibig_er'), 2),
            ],
        ]);
    }

    private function createPayslip(PayrollRun $run, Employee $employee): Payslip
    {
        $days = PayrollCalculator::workingDays($run->period_start, $run->period_end, $employee->work_days_per_month);

        $payslip = new Payslip([
            'payroll_run_id' => $run->id,
            'employee_id' => $employee->id,
            'days_worked' => $employee->pay_type === Employee::PAY_DAILY ? $days : 0,
            'hours_worked' => $employee->pay_type === Employee::PAY_HOURLY ? $days * $employee->hours_per_day : 0,
            'allowance' => $employee->allowance,
        ]);
        $this->recompute($run, $payslip, $employee);

        return $payslip;
    }

    /** Recompute and save a payslip. Passing $employee refreshes the snapshot of their pay terms. */
    private function recompute(PayrollRun $run, Payslip $payslip, ?Employee $employee = null): void
    {
        if ($employee) {
            $payslip->fill([
                'employee_name' => $employee->full_name,
                'position' => $employee->position,
                'pay_type' => $employee->pay_type,
                'rate' => $employee->rate,
            ]);
            $terms = $employee->only([
                'pay_type', 'rate', 'work_days_per_month', 'hours_per_day', 'contribution_basis',
                'deduct_sss', 'deduct_philhealth', 'deduct_pagibig', 'withhold_tax',
            ]);
        } else {
            $terms = $payslip->employee->only([
                'work_days_per_month', 'hours_per_day', 'contribution_basis',
                'deduct_sss', 'deduct_philhealth', 'deduct_pagibig', 'withhold_tax',
            ]);
            // Keep the rate the payslip was created with until "Recalculate" is used.
            $terms['pay_type'] = $payslip->pay_type;
            $terms['rate'] = $payslip->rate;
        }

        $payslip->fill(PayrollCalculator::compute($terms, $payslip->only(Payslip::INPUT_FIELDS), $run->only(['frequency', 'contribution_mode'])));
        $payslip->save();
    }
}
