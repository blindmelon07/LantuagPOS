import React, { useEffect, useState } from "react";
import { Modal, Button, Form, Row, Col, Table } from "react-bootstrap";
import { useDispatch } from "react-redux";
import { useT, useMoney } from "../finance/financeShared";
import { payrollApi, toastError } from "./payrollShared";

const ATTENDANCE = {
    daily: ["days_worked"],
    hourly: ["hours_worked"],
    monthly: ["absent_days"],
};
const COMMON_ATTENDANCE = ["late_minutes", "overtime_hours", "night_diff_hours", "regular_holiday_worked", "special_holiday_worked"];
const EARNINGS = ["allowance", "other_earnings"];
const DEDUCTIONS = ["cash_advance", "loan_deduction", "other_deductions"];

/** Breakdown of a computed payslip, shared with the printed payslip. */
export const PayslipBreakdown = ({ p, money, t }) => {
    const row = (label, value, { negative, bold } = {}) =>
        value || bold ? (
            <tr className={bold ? "fw-bolder" : ""}>
                <td>{label}</td>
                <td className={`text-end ${negative ? "text-danger" : ""}`}>{negative ? `(${money(value)})` : money(value)}</td>
            </tr>
        ) : null;
    return (
        <Row className="g-4">
            <Col md={6}>
                <Table size="sm" className="mb-0">
                    <thead>
                        <tr className="text-gray-600">
                            <th colSpan={2}>{t("payroll.earnings")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {row(t("payroll.basic-pay"), p.basic_pay, { bold: true })}
                        {row(t("payroll.absence-deduction"), p.absence_deduction, { negative: true })}
                        {row(t("payroll.late-deduction"), p.late_deduction, { negative: true })}
                        {row(t("payroll.overtime-pay"), p.overtime_pay)}
                        {row(t("payroll.night-diff-pay"), p.night_diff_pay)}
                        {row(t("payroll.holiday-pay"), p.holiday_pay)}
                        {row(t("payroll.input.other_earnings"), p.other_earnings)}
                        {row(t("payroll.input.allowance"), p.allowance)}
                        {row(t("payroll.gross"), p.gross_pay, { bold: true })}
                    </tbody>
                </Table>
            </Col>
            <Col md={6}>
                <Table size="sm" className="mb-0">
                    <thead>
                        <tr className="text-gray-600">
                            <th colSpan={2}>{t("payroll.deductions")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {row("SSS", p.sss_ee)}
                        {row("PhilHealth", p.philhealth_ee)}
                        {row("Pag-IBIG", p.pagibig_ee)}
                        {row(t("payroll.withholding-tax"), p.withholding_tax)}
                        {row(t("payroll.input.cash_advance"), p.cash_advance)}
                        {row(t("payroll.input.loan_deduction"), p.loan_deduction)}
                        {row(t("payroll.input.other_deductions"), p.other_deductions)}
                        {row(t("payroll.total-deductions"), p.total_deductions, { bold: true })}
                        <tr className="fw-bolder fs-5" style={{ borderTop: "2px solid #e4e6ef" }}>
                            <td>{t("payroll.net")}</td>
                            <td className={`text-end ${p.net_pay < 0 ? "text-danger" : "text-success"}`}>{money(p.net_pay)}</td>
                        </tr>
                    </tbody>
                </Table>
            </Col>
        </Row>
    );
};

/** Enter attendance and adjustments for one employee in a draft run. */
const PayslipModal = ({ runId, payslip, editable, onHide, onSaved }) => {
    const t = useT();
    const money = useMoney();
    const dispatch = useDispatch();
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (payslip) {
            const values = { notes: payslip.notes || "" };
            [...Object.values(ATTENDANCE).flat(), ...COMMON_ATTENDANCE, "regular_holiday_unworked", ...EARNINGS, ...DEDUCTIONS].forEach((k) => {
                values[k] = payslip[k] ?? 0;
            });
            setForm(values);
        }
    }, [payslip]);

    if (!payslip) return null;

    const attendance = [...ATTENDANCE[payslip.pay_type], ...(payslip.pay_type === "monthly" ? [] : ["regular_holiday_unworked"]), ...COMMON_ATTENDANCE];

    const field = (key) => (
        <Form.Group as={Col} md={4} key={key} controlId={`payslip-${key}`}>
            <Form.Label className="small">{t(`payroll.input.${key}`)}</Form.Label>
            <Form.Control
                type="number"
                min="0"
                step={key === "late_minutes" ? "1" : "0.01"}
                disabled={!editable}
                value={form[key] ?? 0}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
        </Form.Group>
    );

    const submit = (event) => {
        event.preventDefault();
        setSaving(true);
        const body = { ...form };
        Object.keys(body).forEach((k) => {
            if (k !== "notes") body[k] = body[k] === "" ? 0 : Number(body[k]);
        });
        payrollApi
            .put(`runs/${runId}/payslips/${payslip.id}`, body)
            .then((run) => onSaved(run, payslip.id))
            .catch(toastError(dispatch, t))
            .finally(() => setSaving(false));
    };

    return (
        <Modal show onHide={onHide} centered size="lg">
            <Form onSubmit={submit}>
                <Modal.Header closeButton>
                    <Modal.Title>
                        {payslip.employee_name}
                        <div className="text-gray-600 fs-7 fw-normal">
                            {t(`payroll.pay-type.${payslip.pay_type}`)} · {money(payslip.rate)} / {t(`payroll.per.${payslip.pay_type}`)} · {t("payroll.daily-rate")} {money(payslip.daily_rate)} ·{" "}
                            {t("payroll.hourly-rate")} {money(payslip.hourly_rate)}
                        </div>
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <h6 className="text-gray-700 mb-3">{t("payroll.attendance")}</h6>
                    <Row className="g-3 mb-5">{attendance.map(field)}</Row>
                    <h6 className="text-gray-700 mb-3">{t("payroll.adjustments")}</h6>
                    <Row className="g-3 mb-5">
                        {EARNINGS.map(field)}
                        {DEDUCTIONS.map(field)}
                        <Col md={12}>
                            <Form.Label className="small">{t("payroll.notes")}</Form.Label>
                            <Form.Control disabled={!editable} maxLength={1000} value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                        </Col>
                    </Row>
                    <div className="bg-light rounded p-4">
                        <div className="text-gray-600 small mb-2">{editable ? t("payroll.payslip.saved-figures") : t("payroll.payslip.figures")}</div>
                        <PayslipBreakdown p={payslip} money={money} t={t} />
                    </div>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={onHide}>
                        {editable ? t("globally.cancel-btn") : t("payroll.close")}
                    </Button>
                    {editable && (
                        <Button type="submit" disabled={saving}>
                            {t("payroll.payslip.save")}
                        </Button>
                    )}
                </Modal.Footer>
            </Form>
        </Modal>
    );
};

export default PayslipModal;
