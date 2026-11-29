import React, { useEffect, useState } from "react";
import { Modal, Button, Form } from "react-bootstrap";
import { useDispatch } from "react-redux";
import moment from "moment";
import { addToast } from "../../store/action/toastAction";
import { useT, useMoney } from "../finance/financeShared";
import { payrollApi, toastError } from "./payrollShared";

/** Mark an approved run as paid and optionally post it as a "Salaries and Wages" expense. */
const PayModal = ({ run, show, options, onHide, onPaid }) => {
    const t = useT();
    const money = useMoney();
    const dispatch = useDispatch();
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (show && run) {
            setForm({
                paid_date: moment().format("YYYY-MM-DD"),
                record_expense: true,
                warehouse_id: run.warehouse_id || options.warehouses[0]?.id || "",
            });
        }
    }, [show, run, options]);

    const submit = (event) => {
        event.preventDefault();
        setSaving(true);
        payrollApi
            .post(`runs/${run.id}/pay`, { ...form, warehouse_id: form.warehouse_id || null })
            .then((updated) => {
                dispatch(addToast({ text: t("payroll.run.paid") }));
                onPaid(updated);
            })
            .catch(toastError(dispatch, t))
            .finally(() => setSaving(false));
    };

    if (!run) return null;
    const cost = Number(run.gross_pay) + Number(run.employer_contributions);

    return (
        <Modal show={show} onHide={onHide} centered>
            <Form onSubmit={submit}>
                <Modal.Header closeButton>
                    <Modal.Title>{t("payroll.run.mark-paid")}</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <div className="bg-light rounded p-4 mb-5">
                        <div className="d-flex justify-content-between">
                            <span>{t("payroll.net-to-employees")}</span>
                            <span className="fw-bolder">{money(run.net_pay)}</span>
                        </div>
                        <div className="d-flex justify-content-between text-gray-600 small mt-1">
                            <span>{t("payroll.labor-cost")}</span>
                            <span>{money(cost)}</span>
                        </div>
                    </div>
                    <Form.Label>{t("payroll.paid-date")}</Form.Label>
                    <Form.Control type="date" required className="mb-4" value={form.paid_date || ""} onChange={(e) => setForm({ ...form, paid_date: e.target.value })} />
                    <Form.Check
                        type="checkbox"
                        id="record-expense"
                        className="mb-3"
                        label={t("payroll.record-expense")}
                        checked={!!form.record_expense}
                        onChange={(e) => setForm({ ...form, record_expense: e.target.checked })}
                    />
                    {form.record_expense && (
                        <>
                            <Form.Label>{t("payroll.expense-branch")}</Form.Label>
                            <Form.Select required value={form.warehouse_id || ""} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })}>
                                <option value="" disabled>
                                    —
                                </option>
                                {options.warehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name}
                                    </option>
                                ))}
                            </Form.Select>
                            <Form.Text>{t("payroll.record-expense-hint", { amount: money(cost) })}</Form.Text>
                        </>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={onHide}>
                        {t("globally.cancel-btn")}
                    </Button>
                    <Button type="submit" variant="success" disabled={saving}>
                        {t("payroll.run.mark-paid")}
                    </Button>
                </Modal.Footer>
            </Form>
        </Modal>
    );
};

export default PayModal;
