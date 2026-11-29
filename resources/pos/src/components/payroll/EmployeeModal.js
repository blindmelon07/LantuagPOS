import React, { useEffect, useState } from "react";
import { Modal, Button, Form, Row, Col } from "react-bootstrap";
import { useDispatch } from "react-redux";
import { addToast } from "../../store/action/toastAction";
import { useT } from "../finance/financeShared";
import { payrollApi, toastError, PAY_TYPES } from "./payrollShared";

const EMPTY = {
    employee_code: "",
    first_name: "",
    last_name: "",
    position: "",
    phone: "",
    email: "",
    address: "",
    hired_date: "",
    status: true,
    warehouse_id: "",
    user_id: "",
    pay_type: "daily",
    rate: "",
    work_days_per_month: 26,
    hours_per_day: 8,
    allowance: 0,
    contribution_basis: "",
    deduct_sss: true,
    deduct_philhealth: true,
    deduct_pagibig: true,
    withhold_tax: true,
    tin: "",
    sss_no: "",
    philhealth_no: "",
    pagibig_no: "",
    notes: "",
};

/** Add or edit an employee. `employee` = {} for a new one, null when closed. */
const EmployeeModal = ({ employee, options, onHide, onSaved }) => {
    const t = useT();
    const dispatch = useDispatch();
    const [form, setForm] = useState(EMPTY);
    const [saving, setSaving] = useState(false);
    const isEdit = !!employee?.id;

    useEffect(() => {
        if (employee) {
            const values = { ...EMPTY };
            Object.keys(EMPTY).forEach((key) => {
                if (employee[key] !== undefined && employee[key] !== null) values[key] = employee[key];
            });
            setForm(values);
        }
    }, [employee]);

    const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

    const submit = (event) => {
        event.preventDefault();
        setSaving(true);
        const body = {
            ...form,
            warehouse_id: form.warehouse_id || null,
            user_id: form.user_id || null,
            hired_date: form.hired_date || null,
            contribution_basis: form.contribution_basis || null,
            allowance: form.allowance || 0,
        };
        (isEdit ? payrollApi.put(`employees/${employee.id}`, body) : payrollApi.post("employees", body))
            .then(() => {
                dispatch(addToast({ text: t("payroll.employee.saved") }));
                onSaved();
            })
            .catch(toastError(dispatch, t))
            .finally(() => setSaving(false));
    };

    const rateLabel = t(`payroll.employee.rate.${form.pay_type}`);

    return (
        <Modal show={!!employee} onHide={onHide} centered size="lg">
            <Form onSubmit={submit}>
                <Modal.Header closeButton>
                    <Modal.Title>{isEdit ? t("payroll.employee.edit") : t("payroll.employee.add")}</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <h6 className="text-gray-700 mb-3">{t("payroll.employee.section.details")}</h6>
                    <Row className="g-4 mb-6">
                        <Form.Group as={Col} md={6} controlId="employee-1">
                            <Form.Label>{t("payroll.employee.first-name")}</Form.Label>
                            <Form.Control required maxLength={191} value={form.first_name} onChange={set("first_name")} />
                        </Form.Group>
                        <Form.Group as={Col} md={6} controlId="employee-2">
                            <Form.Label>{t("payroll.employee.last-name")}</Form.Label>
                            <Form.Control maxLength={191} value={form.last_name} onChange={set("last_name")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-3">
                            <Form.Label>{t("payroll.employee.code")}</Form.Label>
                            <Form.Control maxLength={50} value={form.employee_code} onChange={set("employee_code")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-4">
                            <Form.Label>{t("payroll.employee.position")}</Form.Label>
                            <Form.Control maxLength={191} value={form.position} onChange={set("position")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-5">
                            <Form.Label>{t("payroll.employee.hired-date")}</Form.Label>
                            <Form.Control type="date" value={form.hired_date} onChange={set("hired_date")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-6">
                            <Form.Label>{t("payroll.employee.phone")}</Form.Label>
                            <Form.Control maxLength={50} value={form.phone} onChange={set("phone")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-7">
                            <Form.Label>{t("payroll.employee.email")}</Form.Label>
                            <Form.Control type="email" maxLength={191} value={form.email} onChange={set("email")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-8">
                            <Form.Label>{t("payroll.branch")}</Form.Label>
                            <Form.Select value={form.warehouse_id || ""} onChange={set("warehouse_id")}>
                                <option value="">—</option>
                                {options.warehouses.map((w) => (
                                    <option key={w.id} value={w.id}>
                                        {w.name}
                                    </option>
                                ))}
                            </Form.Select>
                        </Form.Group>
                        <Form.Group as={Col} md={8} controlId="employee-9">
                            <Form.Label>{t("payroll.employee.address")}</Form.Label>
                            <Form.Control maxLength={1000} value={form.address} onChange={set("address")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-10">
                            <Form.Label>{t("payroll.employee.user")}</Form.Label>
                            <Form.Select value={form.user_id || ""} onChange={set("user_id")}>
                                <option value="">{t("payroll.employee.no-user")}</option>
                                {options.users.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name}
                                    </option>
                                ))}
                            </Form.Select>
                        </Form.Group>
                    </Row>

                    <h6 className="text-gray-700 mb-3">{t("payroll.employee.section.pay")}</h6>
                    <Row className="g-4 mb-6">
                        <Form.Group as={Col} md={4} controlId="employee-11">
                            <Form.Label>{t("payroll.employee.pay-type")}</Form.Label>
                            <Form.Select value={form.pay_type} onChange={set("pay_type")}>
                                {PAY_TYPES.map((p) => (
                                    <option key={p} value={p}>
                                        {t(`payroll.pay-type.${p}`)}
                                    </option>
                                ))}
                            </Form.Select>
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-12">
                            <Form.Label>{rateLabel}</Form.Label>
                            <Form.Control type="number" required min="0.01" step="0.01" value={form.rate} onChange={set("rate")} />
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-13">
                            <Form.Label>{t("payroll.employee.allowance")}</Form.Label>
                            <Form.Control type="number" min="0" step="0.01" value={form.allowance} onChange={set("allowance")} />
                            <Form.Text>{t("payroll.employee.allowance-hint")}</Form.Text>
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-14">
                            <Form.Label>{t("payroll.employee.days-per-month")}</Form.Label>
                            <Form.Control type="number" required min="1" max="31" step="0.01" value={form.work_days_per_month} onChange={set("work_days_per_month")} />
                            <Form.Text>{t("payroll.employee.days-per-month-hint")}</Form.Text>
                        </Form.Group>
                        <Form.Group as={Col} md={4} controlId="employee-15">
                            <Form.Label>{t("payroll.employee.hours-per-day")}</Form.Label>
                            <Form.Control type="number" required min="1" max="24" step="0.5" value={form.hours_per_day} onChange={set("hours_per_day")} />
                        </Form.Group>
                        <Col md={4} className="d-flex align-items-end">
                            <Form.Check type="switch" id="employee-status" label={t("payroll.employee.active")} checked={!!form.status} onChange={set("status")} />
                        </Col>
                    </Row>

                    <h6 className="text-gray-700 mb-3">{t("payroll.employee.section.government")}</h6>
                    <Row className="g-4">
                        <Form.Group as={Col} md={3} controlId="employee-16">
                            <Form.Label>{t("payroll.employee.tin")}</Form.Label>
                            <Form.Control maxLength={50} value={form.tin} onChange={set("tin")} />
                        </Form.Group>
                        <Form.Group as={Col} md={3} controlId="employee-17">
                            <Form.Label>{t("payroll.employee.sss-no")}</Form.Label>
                            <Form.Control maxLength={50} value={form.sss_no} onChange={set("sss_no")} />
                        </Form.Group>
                        <Form.Group as={Col} md={3} controlId="employee-18">
                            <Form.Label>{t("payroll.employee.philhealth-no")}</Form.Label>
                            <Form.Control maxLength={50} value={form.philhealth_no} onChange={set("philhealth_no")} />
                        </Form.Group>
                        <Form.Group as={Col} md={3} controlId="employee-19">
                            <Form.Label>{t("payroll.employee.pagibig-no")}</Form.Label>
                            <Form.Control maxLength={50} value={form.pagibig_no} onChange={set("pagibig_no")} />
                        </Form.Group>
                        <Col md={12} className="d-flex flex-wrap gap-6">
                            <Form.Check type="checkbox" id="deduct-sss" label={t("payroll.employee.deduct-sss")} checked={!!form.deduct_sss} onChange={set("deduct_sss")} />
                            <Form.Check type="checkbox" id="deduct-philhealth" label={t("payroll.employee.deduct-philhealth")} checked={!!form.deduct_philhealth} onChange={set("deduct_philhealth")} />
                            <Form.Check type="checkbox" id="deduct-pagibig" label={t("payroll.employee.deduct-pagibig")} checked={!!form.deduct_pagibig} onChange={set("deduct_pagibig")} />
                            <Form.Check type="checkbox" id="withhold-tax" label={t("payroll.employee.withhold-tax")} checked={!!form.withhold_tax} onChange={set("withhold_tax")} />
                        </Col>
                        <Form.Group as={Col} md={6} controlId="employee-20">
                            <Form.Label>{t("payroll.employee.contribution-basis")}</Form.Label>
                            <Form.Control type="number" min="0" step="0.01" value={form.contribution_basis} placeholder={t("payroll.employee.contribution-basis-placeholder")} onChange={set("contribution_basis")} />
                            <Form.Text>{t("payroll.employee.contribution-basis-hint")}</Form.Text>
                        </Form.Group>
                        <Form.Group as={Col} md={6} controlId="employee-21">
                            <Form.Label>{t("payroll.notes")}</Form.Label>
                            <Form.Control as="textarea" rows={2} maxLength={2000} value={form.notes} onChange={set("notes")} />
                        </Form.Group>
                    </Row>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={onHide}>
                        {t("globally.cancel-btn")}
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {t("globally.save-btn")}
                    </Button>
                </Modal.Footer>
            </Form>
        </Modal>
    );
};

export default EmployeeModal;
