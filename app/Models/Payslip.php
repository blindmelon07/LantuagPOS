<?php

namespace App\Models;

use App\Traits\Multitenantable;
use Illuminate\Database\Eloquent\Model;
use Stancl\Tenancy\Database\Concerns\BelongsToTenant;

/**
 * One employee's pay for one payroll run. Inputs are entered by the user,
 * everything else is computed by App\Services\PayrollCalculator.
 */
class Payslip extends Model
{
    use BelongsToTenant, Multitenantable;

    protected $table = 'payslips';

    /** Fields the user enters for the period. */
    const INPUT_FIELDS = [
        'days_worked',
        'hours_worked',
        'absent_days',
        'late_minutes',
        'overtime_hours',
        'night_diff_hours',
        'regular_holiday_worked',
        'regular_holiday_unworked',
        'special_holiday_worked',
        'allowance',
        'other_earnings',
        'cash_advance',
        'loan_deduction',
        'other_deductions',
    ];

    const COMPUTED_FIELDS = [
        'daily_rate',
        'hourly_rate',
        'basic_pay',
        'overtime_pay',
        'night_diff_pay',
        'holiday_pay',
        'late_deduction',
        'absence_deduction',
        'gross_pay',
        'taxable_income',
        'sss_ee',
        'philhealth_ee',
        'pagibig_ee',
        'withholding_tax',
        'total_deductions',
        'net_pay',
        'sss_er',
        'sss_ec',
        'philhealth_er',
        'pagibig_er',
    ];

    protected $guarded = ['id'];

    protected $casts = [
        'rate' => 'float',
        'daily_rate' => 'float',
        'hourly_rate' => 'float',
        'days_worked' => 'float',
        'hours_worked' => 'float',
        'absent_days' => 'float',
        'late_minutes' => 'integer',
        'overtime_hours' => 'float',
        'night_diff_hours' => 'float',
        'regular_holiday_worked' => 'float',
        'regular_holiday_unworked' => 'float',
        'special_holiday_worked' => 'float',
        'allowance' => 'float',
        'other_earnings' => 'float',
        'cash_advance' => 'float',
        'loan_deduction' => 'float',
        'other_deductions' => 'float',
        'basic_pay' => 'float',
        'overtime_pay' => 'float',
        'night_diff_pay' => 'float',
        'holiday_pay' => 'float',
        'late_deduction' => 'float',
        'absence_deduction' => 'float',
        'gross_pay' => 'float',
        'taxable_income' => 'float',
        'sss_ee' => 'float',
        'philhealth_ee' => 'float',
        'pagibig_ee' => 'float',
        'withholding_tax' => 'float',
        'total_deductions' => 'float',
        'net_pay' => 'float',
        'sss_er' => 'float',
        'sss_ec' => 'float',
        'philhealth_er' => 'float',
        'pagibig_er' => 'float',
    ];

    public function run()
    {
        return $this->belongsTo(PayrollRun::class, 'payroll_run_id');
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class);
    }
}
