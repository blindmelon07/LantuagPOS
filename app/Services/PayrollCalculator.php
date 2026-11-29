<?php

namespace App\Services;

use Carbon\Carbon;
use Carbon\CarbonPeriod;

/**
 * Philippine payroll computation. Pure: no database access, so it can be unit tested.
 *
 * Rates (verify against the latest SSS / PhilHealth / Pag-IBIG / BIR circulars):
 *  - SSS (2025 schedule): 15% of Monthly Salary Credit, employee 5% / employer 10%,
 *    MSC from 5,000 to 35,000 in 500 steps; employer EC 10 (MSC < 15,000) or 30.
 *  - PhilHealth: 5% of monthly basic salary (floor 10,000, ceiling 100,000), shared 50/50.
 *  - Pag-IBIG: employee 1% (salary <= 1,500) or 2%, employer 2%, on salary up to 10,000.
 *  - Withholding tax: TRAIN annual table (2023 onwards), using the annualized method.
 *  - Premiums: overtime +25%, night differential +10%, regular holiday worked +100%,
 *    special non-working day worked +30%; unworked regular holidays are paid for
 *    daily/hourly employees (monthly salary already includes them).
 */
class PayrollCalculator
{
    const SSS_MIN_MSC = 5000;
    const SSS_MAX_MSC = 35000;
    const SSS_EE_RATE = 0.05;
    const SSS_ER_RATE = 0.10;

    const PHILHEALTH_RATE = 0.05;
    const PHILHEALTH_FLOOR = 10000;
    const PHILHEALTH_CEILING = 100000;

    const PAGIBIG_MAX_BASE = 10000;

    const OVERTIME_PREMIUM = 1.25;
    const NIGHT_DIFF_PREMIUM = 0.10;
    const REGULAR_HOLIDAY_PREMIUM = 1.00;
    const SPECIAL_HOLIDAY_PREMIUM = 0.30;

    /** [upper limit, base tax, rate on excess over previous limit] */
    const TAX_BRACKETS = [
        [250000, 0, 0],
        [400000, 0, 0.15],
        [800000, 22500, 0.20],
        [2000000, 102500, 0.25],
        [8000000, 402500, 0.30],
        [PHP_FLOAT_MAX, 2202500, 0.35],
    ];

    public static function periodsPerYear(string $frequency): int
    {
        return match ($frequency) {
            'weekly' => 52,
            'monthly' => 12,
            default => 24, // semi_monthly
        };
    }

    /** Share of a month's contributions deducted on one run. */
    public static function contributionFactor(string $frequency, string $mode): float
    {
        return match ($mode) {
            'full' => 1.0,
            'none' => 0.0,
            default => 12 / self::periodsPerYear($frequency),
        };
    }

    /** @return array{daily: float, hourly: float} */
    public static function rates(array $employee): array
    {
        $rate = (float) $employee['rate'];
        $hoursPerDay = max((float) ($employee['hours_per_day'] ?? 8), 0.5);
        $daysPerMonth = max((float) ($employee['work_days_per_month'] ?? 26), 1);

        $daily = match ($employee['pay_type']) {
            'monthly' => $rate / $daysPerMonth,
            'hourly' => $rate * $hoursPerDay,
            default => $rate,
        };

        return ['daily' => $daily, 'hourly' => $daily / $hoursPerDay];
    }

    /** Monthly salary used for government contributions. */
    public static function contributionBasis(array $employee): float
    {
        if (! empty($employee['contribution_basis'])) {
            return (float) $employee['contribution_basis'];
        }
        $daysPerMonth = (float) ($employee['work_days_per_month'] ?? 26);

        return $employee['pay_type'] === 'monthly'
            ? (float) $employee['rate']
            : self::rates($employee)['daily'] * $daysPerMonth;
    }

    /** @return array{msc: float, ee: float, er: float, ec: float} monthly amounts */
    public static function sss(float $monthly): array
    {
        $msc = round($monthly / 500) * 500;
        $msc = min(max($msc, self::SSS_MIN_MSC), self::SSS_MAX_MSC);

        return [
            'msc' => $msc,
            'ee' => $msc * self::SSS_EE_RATE,
            'er' => $msc * self::SSS_ER_RATE,
            'ec' => $msc < 15000 ? 10.0 : 30.0,
        ];
    }

    /** @return array{ee: float, er: float} monthly amounts */
    public static function philhealth(float $monthly): array
    {
        $base = min(max($monthly, self::PHILHEALTH_FLOOR), self::PHILHEALTH_CEILING);
        $premium = round($base * self::PHILHEALTH_RATE, 2);
        $ee = round($premium / 2, 2);

        return ['ee' => $ee, 'er' => round($premium - $ee, 2)];
    }

    /** @return array{ee: float, er: float} monthly amounts */
    public static function pagibig(float $monthly): array
    {
        $base = min($monthly, self::PAGIBIG_MAX_BASE);

        return [
            'ee' => $base * ($monthly <= 1500 ? 0.01 : 0.02),
            'er' => $base * 0.02,
        ];
    }

    public static function annualTax(float $annualTaxable): float
    {
        $previousLimit = 0;
        foreach (self::TAX_BRACKETS as [$limit, $base, $rate]) {
            if ($annualTaxable <= $limit) {
                return $base + max($annualTaxable - $previousLimit, 0) * $rate;
            }
            $previousLimit = $limit;
        }

        return 0;
    }

    public static function withholdingTax(float $periodTaxable, string $frequency): float
    {
        $periods = self::periodsPerYear($frequency);

        return self::annualTax($periodTaxable * $periods) / $periods;
    }

    /**
     * Working days in a period for pre-filling attendance:
     * Monday-Saturday for 6-day-week employees (>= 24 days/month), otherwise Monday-Friday.
     */
    public static function workingDays(Carbon $start, Carbon $end, float $workDaysPerMonth): int
    {
        $sixDayWeek = $workDaysPerMonth >= 24;
        $days = 0;
        foreach (CarbonPeriod::create($start, $end) as $day) {
            if ($day->isSunday() || (! $sixDayWeek && $day->isSaturday())) {
                continue;
            }
            $days++;
        }

        return $days;
    }

    /**
     * Compute a payslip.
     *
     * @param  array  $employee  pay_type, rate, work_days_per_month, hours_per_day, contribution_basis,
     *                           deduct_sss, deduct_philhealth, deduct_pagibig, withhold_tax
     * @param  array  $inputs  Payslip::INPUT_FIELDS
     * @param  array  $run  frequency, contribution_mode
     * @return array Payslip::COMPUTED_FIELDS
     */
    public static function compute(array $employee, array $inputs, array $run): array
    {
        $in = fn (string $key) => max((float) ($inputs[$key] ?? 0), 0);
        $frequency = $run['frequency'];
        $periods = self::periodsPerYear($frequency);
        ['daily' => $daily, 'hourly' => $hourly] = self::rates($employee);
        $payType = $employee['pay_type'];

        // Earnings
        $absence = 0;
        $holidayPay = $in('regular_holiday_worked') * $daily * self::REGULAR_HOLIDAY_PREMIUM
            + $in('special_holiday_worked') * $daily * self::SPECIAL_HOLIDAY_PREMIUM;

        if ($payType === 'monthly') {
            $basic = (float) $employee['rate'] * 12 / $periods;
            $absence = min($in('absent_days') * $daily, $basic);
        } else {
            $basic = $payType === 'hourly' ? $in('hours_worked') * $hourly : $in('days_worked') * $daily;
            $holidayPay += $in('regular_holiday_unworked') * $daily;
        }

        $overtime = $in('overtime_hours') * $hourly * self::OVERTIME_PREMIUM;
        $nightDiff = $in('night_diff_hours') * $hourly * self::NIGHT_DIFF_PREMIUM;
        $late = $in('late_minutes') / 60 * $hourly;
        $allowance = $in('allowance');

        $basic = round($basic, 2);
        $holidayPay = round($holidayPay, 2);
        $overtime = round($overtime, 2);
        $nightDiff = round($nightDiff, 2);
        $late = round($late, 2);
        $absence = round($absence, 2);

        $gross = max(round($basic + $holidayPay + $overtime + $nightDiff + $in('other_earnings') + $allowance - $late - $absence, 2), 0);

        // Government contributions (monthly amounts scaled to this run)
        $factor = self::contributionFactor($frequency, $run['contribution_mode'] ?? 'split');
        $basis = self::contributionBasis($employee);
        $sss = ! empty($employee['deduct_sss']) ? self::sss($basis) : ['ee' => 0, 'er' => 0, 'ec' => 0];
        $philhealth = ! empty($employee['deduct_philhealth']) ? self::philhealth($basis) : ['ee' => 0, 'er' => 0];
        $pagibig = ! empty($employee['deduct_pagibig']) ? self::pagibig($basis) : ['ee' => 0, 'er' => 0];

        $sssEe = round($sss['ee'] * $factor, 2);
        $philhealthEe = round($philhealth['ee'] * $factor, 2);
        $pagibigEe = round($pagibig['ee'] * $factor, 2);

        // Allowance is treated as non-taxable (de minimis); contributions are deductible.
        $taxable = max(round($gross - $allowance - $sssEe - $philhealthEe - $pagibigEe, 2), 0);
        $tax = ! empty($employee['withhold_tax']) ? round(self::withholdingTax($taxable, $frequency), 2) : 0;

        $totalDeductions = round($sssEe + $philhealthEe + $pagibigEe + $tax + $in('cash_advance') + $in('loan_deduction') + $in('other_deductions'), 2);

        return [
            'daily_rate' => round($daily, 4),
            'hourly_rate' => round($hourly, 4),
            'basic_pay' => $basic,
            'overtime_pay' => $overtime,
            'night_diff_pay' => $nightDiff,
            'holiday_pay' => $holidayPay,
            'late_deduction' => $late,
            'absence_deduction' => $absence,
            'gross_pay' => $gross,
            'taxable_income' => $taxable,
            'sss_ee' => $sssEe,
            'philhealth_ee' => $philhealthEe,
            'pagibig_ee' => $pagibigEe,
            'withholding_tax' => $tax,
            'total_deductions' => $totalDeductions,
            'net_pay' => round($gross - $totalDeductions, 2),
            'sss_er' => round($sss['er'] * $factor, 2),
            'sss_ec' => round($sss['ec'] * $factor, 2),
            'philhealth_er' => round($philhealth['er'] * $factor, 2),
            'pagibig_er' => round($pagibig['er'] * $factor, 2),
        ];
    }
}
