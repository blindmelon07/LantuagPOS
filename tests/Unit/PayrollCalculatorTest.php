<?php

namespace Tests\Unit;

use App\Services\PayrollCalculator;
use Carbon\Carbon;
use PHPUnit\Framework\TestCase;

class PayrollCalculatorTest extends TestCase
{
    private function employee(array $overrides = []): array
    {
        return array_merge([
            'pay_type' => 'monthly',
            'rate' => 20000,
            'work_days_per_month' => 26,
            'hours_per_day' => 8,
            'contribution_basis' => null,
            'deduct_sss' => true,
            'deduct_philhealth' => true,
            'deduct_pagibig' => true,
            'withhold_tax' => true,
        ], $overrides);
    }

    public function test_sss_salary_credit_brackets(): void
    {
        $this->assertSame(5000.0, (float) PayrollCalculator::sss(3000)['msc']);
        $this->assertSame(5000.0, (float) PayrollCalculator::sss(5249.99)['msc']);
        $this->assertSame(5500.0, (float) PayrollCalculator::sss(5250)['msc']);
        $this->assertSame(20000.0, (float) PayrollCalculator::sss(20000)['msc']);
        $this->assertSame(35000.0, (float) PayrollCalculator::sss(80000)['msc']);

        $sss = PayrollCalculator::sss(20000);
        $this->assertEqualsWithDelta(1000, $sss['ee'], 0.001);
        $this->assertEqualsWithDelta(2000, $sss['er'], 0.001);
        $this->assertEqualsWithDelta(30, $sss['ec'], 0.001);
        $this->assertEqualsWithDelta(10, PayrollCalculator::sss(14000)['ec'], 0.001);
        $this->assertEqualsWithDelta(1750, PayrollCalculator::sss(50000)['ee'], 0.001);
    }

    public function test_philhealth_floor_and_ceiling(): void
    {
        $this->assertEquals(['ee' => 250.0, 'er' => 250.0], PayrollCalculator::philhealth(8000));
        $this->assertEquals(['ee' => 500.0, 'er' => 500.0], PayrollCalculator::philhealth(20000));
        $this->assertEquals(['ee' => 2500.0, 'er' => 2500.0], PayrollCalculator::philhealth(150000));
    }

    public function test_pagibig(): void
    {
        $this->assertEqualsWithDelta(15, PayrollCalculator::pagibig(1500)['ee'], 0.001);
        $this->assertEqualsWithDelta(200, PayrollCalculator::pagibig(20000)['ee'], 0.001);
        $this->assertEqualsWithDelta(200, PayrollCalculator::pagibig(20000)['er'], 0.001);
    }

    public function test_annual_tax_table(): void
    {
        $this->assertEqualsWithDelta(0, PayrollCalculator::annualTax(250000), 0.001);
        $this->assertEqualsWithDelta(15000, PayrollCalculator::annualTax(350000), 0.001);
        $this->assertEqualsWithDelta(22500, PayrollCalculator::annualTax(400000), 0.001);
        $this->assertEqualsWithDelta(62500, PayrollCalculator::annualTax(600000), 0.001);
        $this->assertEqualsWithDelta(402500 + 300000, PayrollCalculator::annualTax(3000000), 0.001);
    }

    public function test_monthly_employee_semi_monthly_split(): void
    {
        $result = PayrollCalculator::compute($this->employee(), ['absent_days' => 1], [
            'frequency' => 'semi_monthly',
            'contribution_mode' => 'split',
        ]);

        $this->assertEqualsWithDelta(10000, $result['basic_pay'], 0.001);
        $this->assertEqualsWithDelta(769.23, $result['absence_deduction'], 0.001); // 20000 / 26
        $this->assertEqualsWithDelta(9230.77, $result['gross_pay'], 0.001);
        $this->assertEqualsWithDelta(500, $result['sss_ee'], 0.001);
        $this->assertEqualsWithDelta(250, $result['philhealth_ee'], 0.001);
        $this->assertEqualsWithDelta(100, $result['pagibig_ee'], 0.001);
        // taxable 8380.77 x 24 = 201,138 per year -> below 250k, no tax
        $this->assertEqualsWithDelta(0, $result['withholding_tax'], 0.001);
        $this->assertEqualsWithDelta(9230.77 - 850, $result['net_pay'], 0.001);
        $this->assertEqualsWithDelta(1000, $result['sss_er'], 0.001);
        $this->assertEqualsWithDelta(15, $result['sss_ec'], 0.001);
    }

    public function test_daily_employee_with_premiums_and_full_contributions(): void
    {
        $employee = $this->employee(['pay_type' => 'daily', 'rate' => 600, 'withhold_tax' => false]);
        $result = PayrollCalculator::compute($employee, [
            'days_worked' => 13,
            'overtime_hours' => 4,
            'night_diff_hours' => 2,
            'regular_holiday_worked' => 1,
            'regular_holiday_unworked' => 1,
            'special_holiday_worked' => 1,
            'late_minutes' => 30,
            'allowance' => 500,
            'cash_advance' => 1000,
        ], ['frequency' => 'semi_monthly', 'contribution_mode' => 'full']);

        $this->assertEqualsWithDelta(7800, $result['basic_pay'], 0.001);           // 13 x 600
        $this->assertEqualsWithDelta(375, $result['overtime_pay'], 0.001);         // 4 x 75 x 1.25
        $this->assertEqualsWithDelta(15, $result['night_diff_pay'], 0.001);        // 2 x 75 x 0.10
        $this->assertEqualsWithDelta(600 + 600 + 180, $result['holiday_pay'], 0.001);
        $this->assertEqualsWithDelta(37.5, $result['late_deduction'], 0.001);
        $this->assertEqualsWithDelta(7800 + 375 + 15 + 1380 + 500 - 37.5, $result['gross_pay'], 0.001);
        // monthly basis 600 x 26 = 15,600 -> MSC 15,500
        $this->assertEqualsWithDelta(775, $result['sss_ee'], 0.001);
        $this->assertEqualsWithDelta(390, $result['philhealth_ee'], 0.001);
        $this->assertEqualsWithDelta(200, $result['pagibig_ee'], 0.001);
        $this->assertEqualsWithDelta(0, $result['withholding_tax'], 0.001);
        $this->assertEqualsWithDelta(775 + 390 + 200 + 1000, $result['total_deductions'], 0.001);
    }

    public function test_withholding_tax_and_disabled_contributions(): void
    {
        $employee = $this->employee(['rate' => 60000, 'deduct_sss' => false, 'deduct_pagibig' => false, 'contribution_basis' => 50000]);
        $result = PayrollCalculator::compute($employee, [], ['frequency' => 'monthly', 'contribution_mode' => 'split']);

        $this->assertEqualsWithDelta(0, $result['sss_ee'], 0.001);
        $this->assertEqualsWithDelta(0, $result['pagibig_ee'], 0.001);
        $this->assertEqualsWithDelta(1250, $result['philhealth_ee'], 0.001); // 2.5% of declared 50,000
        // taxable 58,750 x 12 = 705,000 -> 22,500 + 20% x 305,000 = 83,500 / 12
        $this->assertEqualsWithDelta(6958.33, $result['withholding_tax'], 0.001);
    }

    public function test_none_mode_skips_contributions(): void
    {
        $result = PayrollCalculator::compute($this->employee(), [], ['frequency' => 'semi_monthly', 'contribution_mode' => 'none']);
        $this->assertEqualsWithDelta(0, $result['sss_ee'] + $result['philhealth_ee'] + $result['pagibig_ee'] + $result['sss_er'], 0.001);
    }

    public function test_working_days(): void
    {
        // Nov 1-15 2026: Nov 1 is a Sunday -> 2 Sundays, 2 Saturdays
        $start = Carbon::parse('2026-11-01');
        $end = Carbon::parse('2026-11-15');
        $this->assertSame(12, PayrollCalculator::workingDays($start, $end, 26));
        $this->assertSame(10, PayrollCalculator::workingDays($start, $end, 22));
    }
}
