import React, { useEffect, useState } from "react";
import { Modal, Button, Form, Row, Col } from "react-bootstrap";
import { useDispatch } from "react-redux";
import moment from "moment";
import { addToast } from "../../store/action/toastAction";
import { useT } from "../finance/financeShared";
import { payrollApi, toastError, FREQUENCIES, CONTRIBUTION_MODES } from "./payrollShared";

/** Suggest the current cut-off: 1-15 or 16-end of month (semi-monthly), the week, or the month. */
const suggestPeriod = (frequency) => {
    const today = moment();
    if (frequency === "monthly") {
        return { period_start: today.clone().startOf("month"), period_end: today.clone().endOf("month") };
    }
    if (frequency === "weekly") {
        return { period_start: today.clone().startOf("isoWeek"), period_end: today.clone().endOf("isoWeek") };
    }
    return today.date() <= 15
        ? { period_start: today.clone().startOf("month"), period_end: today.clone().date(15) }
        : { period_start: today.clone().date(16), period_end: today.clone().endOf("month") };
};

const periodForm = (frequency) => {
    const { period_start, period_end } = suggestPeriod(frequency);
    return {
        period_start: period_start.format("YYYY-MM-DD"),
        period_end: period_end.format("YYYY-MM-DD"),
        pay_date: period_end.format("YYYY-MM-DD"),
    };
};

const CreateRunModal = ({ show, options, onHide, onCreated }) => {
    const t = useT();
    const dispatch = useDispatch();
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (show) {
            setForm({ frequency: "semi_monthly", contribution_mode: "split", warehouse_id: "", notes: "", ...periodForm("semi_monthly") });
        }
    }, [show]);

    const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

    const changeFrequency = (e) => setForm({ ...form, frequency: e.target.value, ...periodForm(e.target.value) });

    const submit = (event) => {
        event.preventDefault();
        setSaving(true);
        payrollApi
            .post("runs", { ...form, warehouse_id: form.warehouse_id || null })
            .then((run) => {
                dispatch(addToast({ text: t("payroll.run.created") }));
                onCreated(run);
            })
            .catch(toastError(dispatch, t))
            .finally(() => setSaving(false));
    };

    return (
        <Modal show={show} onHide={onHide} centered>
            <Form onSubmit={submit}>
                <Modal.Header closeButton>
                    <Modal.Title>{t("payroll.run.new")}</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <Row className="g-4">
                        <Form.Group as={Col} md={6} controlId="new-run-1">
                            <Form.Label>{t("payroll.frequency")}</Form.Label>
                            <Form.Select value={form.frequency || ""} onChange={changeFrequency}>
                                {FREQUENCIES.map((f) => (
                                    <option key={f} value={f}>
                                        {t(`payroll.frequency.${f}`)}
                                    </option>
                                ))}
                            </Form.Select>
                        </Form.Group>
                        <Form.Group as={Col} md={6} controlId="new-run-2">
                            <Form.Label>{t("payroll.branch")}</Form.Label>
                            <Form.Select value={form.warehouse_id || ""} onChange={set("warehouse_id")}>
                                <option value="">{t("payroll.all-branches")}</option>
                                {options.warehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name}
                                    </option>
                                ))}
                            </Form.Select>
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="new-run-3">
                            <Form.Label>{t("payroll.period-start")}</Form.Label>
                            <Form.Control type="date" required value={form.period_start || ""} onChange={set("period_start")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="new-run-4">
                            <Form.Label>{t("payroll.period-end")}</Form.Label>
                            <Form.Control type="date" required min={form.period_start} value={form.period_end || ""} onChange={set("period_end")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="new-run-5">
                            <Form.Label>{t("payroll.pay-date")}</Form.Label>
                            <Form.Control type="date" required value={form.pay_date || ""} onChange={set("pay_date")} />
                        </Form.Group>
                        <Form.Group as={Col} md={12} controlId="new-run-6">
                            <Form.Label>{t("payroll.contributions")}</Form.Label>
                            <Form.Select value={form.contribution_mode || ""} onChange={set("contribution_mode")}>
                                {CONTRIBUTION_MODES.map((m) => (
                                    <option key={m} value={m}>
                                        {t(`payroll.contribution-mode.${m}`)}
                                    </option>
                                ))}
                            </Form.Select>
                            <Form.Text>{t("payroll.contribution-mode-hint")}</Form.Text>
                        </Form.Group>
                        <Form.Group as={Col} md={12} controlId="new-run-7">
                            <Form.Label>{t("payroll.notes")}</Form.Label>
                            <Form.Control as="textarea" rows={2} maxLength={2000} value={form.notes || ""} onChange={set("notes")} />
                        </Form.Group>
                    </Row>
                    <div className="text-gray-600 small mt-4">{t("payroll.run.new-hint")}</div>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={onHide}>
                        {t("globally.cancel-btn")}
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {t("payroll.run.create")}
                    </Button>
                </Modal.Footer>
            </Form>
        </Modal>
    );
};

export default CreateRunModal;
