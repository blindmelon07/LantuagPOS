<?php

namespace App\Models;

use App\Traits\Multitenantable;
use Illuminate\Database\Eloquent\Model;
use Stancl\Tenancy\Database\Concerns\BelongsToTenant;

/**
 * A person on the payroll. Not necessarily a POS user (user_id is optional).
 */
class Employee extends Model
{
    use BelongsToTenant, Multitenantable;

    const PAY_DAILY = 'daily';
    const PAY_MONTHLY = 'monthly';
    const PAY_HOURLY = 'hourly';
    const PAY_TYPES = [self::PAY_DAILY, self::PAY_MONTHLY, self::PAY_HOURLY];

    protected $table = 'employees';

    protected $fillable = [
        'tenant_id',
        'user_id',
        'warehouse_id',
        'employee_code',
        'first_name',
        'last_name',
        'position',
        'phone',
        'email',
        'address',
        'hired_date',
        'status',
        'pay_type',
        'rate',
        'work_days_per_month',
        'hours_per_day',
        'allowance',
        'contribution_basis',
        'deduct_sss',
        'deduct_philhealth',
        'deduct_pagibig',
        'withhold_tax',
        'tin',
        'sss_no',
        'philhealth_no',
        'pagibig_no',
        'notes',
    ];

    protected $casts = [
        'hired_date' => 'date:Y-m-d',
        'status' => 'boolean',
        'rate' => 'float',
        'work_days_per_month' => 'float',
        'hours_per_day' => 'float',
        'allowance' => 'float',
        'contribution_basis' => 'float',
        'deduct_sss' => 'boolean',
        'deduct_philhealth' => 'boolean',
        'deduct_pagibig' => 'boolean',
        'withhold_tax' => 'boolean',
    ];

    protected $appends = ['full_name'];

    public function getFullNameAttribute(): string
    {
        return trim($this->first_name . ' ' . $this->last_name);
    }

    public function warehouse()
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class)->withoutGlobalScopes();
    }

    public function payslips()
    {
        return $this->hasMany(Payslip::class);
    }
}
