<?php

namespace App\Models;

use App\Traits\Multitenantable;
use Illuminate\Database\Eloquent\Model;
use Stancl\Tenancy\Database\Concerns\BelongsToTenant;

/**
 * One pay period's payroll: a set of payslips that moves draft -> approved -> paid.
 */
class PayrollRun extends Model
{
    use BelongsToTenant, Multitenantable;

    const DRAFT = 'draft';
    const APPROVED = 'approved';
    const PAID = 'paid';

    const FREQUENCIES = ['weekly', 'semi_monthly', 'monthly'];

    /** split = this run's share of the month, full = whole month on this run, none = skip. */
    const CONTRIBUTION_MODES = ['split', 'full', 'none'];

    protected $table = 'payroll_runs';

    protected $fillable = [
        'tenant_id',
        'reference',
        'warehouse_id',
        'period_start',
        'period_end',
        'pay_date',
        'frequency',
        'contribution_mode',
        'status',
        'employee_count',
        'gross_pay',
        'total_deductions',
        'net_pay',
        'employer_contributions',
        'notes',
        'created_by',
        'approved_by',
        'approved_at',
        'paid_at',
        'expense_id',
    ];

    protected $casts = [
        'period_start' => 'date:Y-m-d',
        'period_end' => 'date:Y-m-d',
        'pay_date' => 'date:Y-m-d',
        'employee_count' => 'integer',
        'gross_pay' => 'float',
        'total_deductions' => 'float',
        'net_pay' => 'float',
        'employer_contributions' => 'float',
        'approved_at' => 'datetime',
        'paid_at' => 'datetime',
    ];

    public function payslips()
    {
        return $this->hasMany(Payslip::class)->orderBy('employee_name');
    }

    public function warehouse()
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function expense()
    {
        return $this->belongsTo(Expense::class);
    }

    public function isDraft(): bool
    {
        return $this->status === self::DRAFT;
    }

    /** Re-total the run from its payslips. */
    public function refreshTotals(): void
    {
        $totals = Payslip::where('payroll_run_id', $this->id)
            ->selectRaw('COUNT(*) as employee_count, COALESCE(SUM(gross_pay),0) as gross_pay, COALESCE(SUM(total_deductions),0) as total_deductions, COALESCE(SUM(net_pay),0) as net_pay, COALESCE(SUM(sss_er + sss_ec + philhealth_er + pagibig_er),0) as employer_contributions')
            ->first();

        $this->update([
            'employee_count' => (int) $totals->employee_count,
            'gross_pay' => round((float) $totals->gross_pay, 2),
            'total_deductions' => round((float) $totals->total_deductions, 2),
            'net_pay' => round((float) $totals->net_pay, 2),
            'employer_contributions' => round((float) $totals->employer_contributions, 2),
        ]);
    }
}
