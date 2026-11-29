import React, { useCallback, useEffect, useState } from "react";
import { Card, Col, Row, Table, Button, Modal, Form } from "react-bootstrap";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import MasterLayout from "../MasterLayout";
import TabTitle from "../../shared/tab-title/TabTitle";
import TopProgressBar from "../../shared/components/loaders/TopProgressBar";
import { addToast } from "../../store/action/toastAction";
import { useT, useMoney, StatCard, Loading } from "../finance/financeShared";
import { payrollApi, toastError, StatusBadge, ConfirmModal, CONTRIBUTION_MODES } from "./payrollShared";
import PayslipModal from "./PayslipModal";
import PayModal from "./PayModal";
import PayslipPrint from "./PayslipPrint";

const TOTAL = { borderTop: "2px solid #e4e6ef" };
const num = (v) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

/** Pay date / contribution mode / notes of a draft run. */
const RunSettingsModal = ({ run, show, onHide, onSaved }) => {
    const t = useT();
    const dispatch = useDispatch();
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (show) setForm({ pay_date: run.pay_date, contribution_mode: run.contribution_mode, notes: run.notes || "" });
    }, [show, run]);

    const submit = (event) => {
        event.preventDefault();
        setSaving(true);
        payrollApi
            .put(`runs/${run.id}`, form)
            .then((updated) => {
                dispatch(addToast({ text: t("payroll.run.updated") }));
                onSaved(updated);
            })
            .catch(toastError(dispatch, t))
            .finally(() => setSaving(false));
    };

    return (
        <Modal show={show} onHide={onHide} centered>
            <Form onSubmit={submit}>
                <Modal.Header closeButton>
                    <Modal.Title>{t("payroll.run.settings")}</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <Form.Label>{t("payroll.pay-date")}</Form.Label>
                    <Form.Control type="date" required className="mb-4" value={form.pay_date || ""} onChange={(e) => setForm({ ...form, pay_date: e.target.value })} />
                    <Form.Label>{t("payroll.contributions")}</Form.Label>
                    <Form.Select value={form.contribution_mode || ""} onChange={(e) => setForm({ ...form, contribution_mode: e.target.value })}>
                        {CONTRIBUTION_MODES.map((m) => (
                            <option key={m} value={m}>
                                {t(`payroll.contribution-mode.${m}`)}
                            </option>
                        ))}
                    </Form.Select>
                    <Form.Text className="d-block mb-4">{t("payroll.contribution-mode-hint")}</Form.Text>
                    <Form.Label>{t("payroll.notes")}</Form.Label>
                    <Form.Control as="textarea" rows={2} maxLength={2000} value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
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

const AddEmployeeModal = ({ run, show, onHide, onAdded }) => {
    const t = useT();
    const dispatch = useDispatch();
    const [employees, setEmployees] = useState([]);
    const [employeeId, setEmployeeId] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!show) return;
        setEmployeeId("");
        const included = new Set(run.payslips.map((p) => p.employee_id));
        payrollApi
            .get("employees", { status: 1 })
            .then((list) => setEmployees(list.filter((e) => !included.has(e.id))))
            .catch(toastError(dispatch, t));
    }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

    const submit = (event) => {
        event.preventDefault();
        setSaving(true);
        payrollApi
            .post(`runs/${run.id}/employees`, { employee_id: employeeId })
            .then(onAdded)
            .catch(toastError(dispatch, t))
            .finally(() => setSaving(false));
    };

    return (
        <Modal show={show} onHide={onHide} centered>
            <Form onSubmit={submit}>
                <Modal.Header closeButton>
                    <Modal.Title>{t("payroll.run.add-employee")}</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {employees.length === 0 ? (
                        <div className="text-gray-600">{t("payroll.run.everyone-included")}</div>
                    ) : (
                        <Form.Select required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                            <option value="" disabled>
                                —
                            </option>
                            {employees.map((e) => (
                                <option key={e.id} value={e.id}>
                                    {e.full_name} {e.position ? `· ${e.position}` : ""}
                                </option>
                            ))}
                        </Form.Select>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={onHide}>
                        {t("globally.cancel-btn")}
                    </Button>
                    <Button type="submit" disabled={saving || !employeeId}>
                        {t("payroll.run.add")}
                    </Button>
                </Modal.Footer>
            </Form>
        </Modal>
    );
};

const PayrollRunDetail = () => {
    const t = useT();
    const money = useMoney();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { id } = useParams();
    const [run, setRun] = useState(null);
    const [options, setOptions] = useState({ warehouses: [], users: [] });
    const [editingId, setEditingId] = useState(null);
    const [printing, setPrinting] = useState(null);
    const [modal, setModal] = useState(null); // settings | add | pay
    const [confirm, setConfirm] = useState(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => payrollApi.get(`runs/${id}`).then(setRun).catch(toastError(dispatch, t)), [id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        load();
        payrollApi.get("options").then(setOptions).catch(() => {});
    }, [load]);

    if (!run) {
        return (
            <MasterLayout>
                <TopProgressBar />
                <Loading />
            </MasterLayout>
        );
    }

    const isDraft = run.status === "draft";
    const editingPayslip = run.payslips.find((p) => p.id === editingId) || null;

    /** Runs an action that returns the updated run. */
    const act = (request, message, after) => {
        setBusy(true);
        request()
            .then((result) => {
                if (message) dispatch(addToast({ text: message }));
                if (after) after(result);
                else setRun(result);
            })
            .catch(toastError(dispatch, t))
            .finally(() => {
                setBusy(false);
                setConfirm(null);
            });
    };

    const ask = (key, variant, action) =>
        setConfirm({ title: t(`payroll.confirm.${key}.title`), body: t(`payroll.confirm.${key}.body`), ok: t(`payroll.confirm.${key}.ok`), variant, action });

    const approve = () => ask("approve", "primary", () => act(() => payrollApi.post(`runs/${run.id}/approve`), t("payroll.run.approved")));
    const reopen = () => ask(run.status === "paid" ? "reopen-paid" : "reopen", "warning", () => act(() => payrollApi.post(`runs/${run.id}/reopen`), t("payroll.run.reopened")));
    const recalculate = () => ask("recalculate", "primary", () => act(() => payrollApi.post(`runs/${run.id}/recalculate`), t("payroll.run.recalculated")));
    const remove = () =>
        ask("delete", "danger", () =>
            act(
                () => payrollApi.delete(`runs/${run.id}`),
                t("payroll.run.deleted"),
                () => navigate("/app/user/payroll")
            )
        );
    const removePayslip = (p) =>
        setConfirm({
            title: t("payroll.confirm.remove-payslip.title"),
            body: t("payroll.confirm.remove-payslip.body", { name: p.employee_name }),
            ok: t("payroll.confirm.remove-payslip.ok"),
            variant: "danger",
            action: () => act(() => payrollApi.delete(`runs/${run.id}/payslips/${p.id}`), null),
        });

    const totals = run.totals;
    const attendance = (p) => {
        if (p.pay_type === "daily") return `${num(p.days_worked)} ${t("payroll.days")}`;
        if (p.pay_type === "hourly") return `${num(p.hours_worked)} ${t("payroll.hours")}`;
        return p.absent_days > 0 ? `${num(p.absent_days)} ${t("payroll.absent")}` : t("payroll.full-period");
    };
    const otherDeductions = (p) => Number(p.cash_advance) + Number(p.loan_deduction) + Number(p.other_deductions);

    return (
        <MasterLayout>
            <TopProgressBar />
            <TabTitle title={`${t("payroll.title")} ${run.reference}`} />

            <div className="mb-3">
                <Link to="/app/user/payroll" className="text-gray-600">
                    ← {t("payroll.back")}
                </Link>
            </div>
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-5">
                <div>
                    <h1 className="mb-1 d-flex align-items-center gap-3">
                        {run.reference} <StatusBadge status={run.status} t={t} />
                    </h1>
                    <div className="text-gray-600">
                        {run.period_start} – {run.period_end} · {t(`payroll.frequency.${run.frequency}`)} · {run.warehouse?.name || t("payroll.all-branches")}
                    </div>
                    <div className="text-gray-600">
                        {t("payroll.pay-date")}: {run.pay_date} · {t("payroll.contributions")}: {t(`payroll.contribution-mode.${run.contribution_mode}`)}
                    </div>
                    {run.notes && <div className="text-gray-600 small mt-1">{run.notes}</div>}
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <Button variant="outline-primary" className="bg-white" size="sm" onClick={() => setPrinting(run.payslips)} disabled={run.payslips.length === 0}>
                        {t("payroll.payslip.print-all")}
                    </Button>
                    {isDraft && (
                        <>
                            <Button variant="outline-primary" className="bg-white" size="sm" onClick={() => setModal("settings")}>
                                {t("payroll.run.settings")}
                            </Button>
                            <Button variant="outline-primary" className="bg-white" size="sm" onClick={() => setModal("add")}>
                                {t("payroll.run.add-employee")}
                            </Button>
                            <Button variant="outline-primary" className="bg-white" size="sm" onClick={recalculate}>
                                {t("payroll.run.recalculate")}
                            </Button>
                            <Button variant="outline-danger" className="bg-white" size="sm" onClick={remove}>
                                {t("globally.delete.tooltip.label")}
                            </Button>
                            <Button size="sm" onClick={approve} disabled={run.payslips.length === 0}>
                                {t("payroll.run.approve")}
                            </Button>
                        </>
                    )}
                    {!isDraft && (
                        <Button variant="outline-warning" className="bg-white" size="sm" onClick={reopen}>
                            {t("payroll.run.reopen")}
                        </Button>
                    )}
                    {run.status === "approved" && (
                        <Button variant="success" size="sm" onClick={() => setModal("pay")}>
                            {t("payroll.run.mark-paid")}
                        </Button>
                    )}
                </div>
            </div>

            {run.status === "paid" && (
                <div className="alert alert-success py-3">
                    {t("payroll.run.paid-on", { date: (run.paid_at || "").slice(0, 10) })}
                    {run.expense_id ? ` ${t("payroll.run.expense-posted")}` : ""}
                </div>
            )}
            {isDraft && <div className="alert alert-light border py-3 text-gray-700">{t("payroll.run.draft-hint")}</div>}

            <Row className="g-4 mb-5">
                <Col xs={6} xl>
                    <StatCard title={t("payroll.employees")} value={run.employee_count} />
                </Col>
                <Col xs={6} xl>
                    <StatCard title={t("payroll.gross")} value={money(run.gross_pay)} />
                </Col>
                <Col xs={6} xl>
                    <StatCard title={t("payroll.total-deductions")} value={money(run.total_deductions)} />
                </Col>
                <Col xs={6} xl>
                    <StatCard title={t("payroll.net")} value={<span className="text-success">{money(run.net_pay)}</span>} />
                </Col>
                <Col xs={12} xl>
                    <StatCard title={t("payroll.employer-share")} value={money(run.employer_contributions)} sub={t("payroll.employer-share-hint")} />
                </Col>
            </Row>

            <Card className="border-0 shadow-sm mb-5">
                <Card.Body>
                    <Table responsive hover className="align-middle mb-0">
                        <thead>
                            <tr className="text-gray-600">
                                <th>{t("payroll.employee")}</th>
                                <th>{t("payroll.attendance")}</th>
                                <th className="text-end">{t("payroll.gross")}</th>
                                <th className="text-end">SSS</th>
                                <th className="text-end">PhilHealth</th>
                                <th className="text-end">Pag-IBIG</th>
                                <th className="text-end">{t("payroll.tax")}</th>
                                <th className="text-end">{t("payroll.other")}</th>
                                <th className="text-end">{t("payroll.net")}</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {run.payslips.map((p) => (
                                <tr key={p.id}>
                                    <td>
                                        <div className="fw-bold">{p.employee_name}</div>
                                        <div className="text-gray-500 small">
                                            {t(`payroll.pay-type.${p.pay_type}`)} · {money(p.rate)}
                                        </div>
                                    </td>
                                    <td className="small">
                                        {attendance(p)}
                                        {p.overtime_hours > 0 && <div className="text-gray-500">OT {num(p.overtime_hours)}h</div>}
                                    </td>
                                    <td className="text-end text-nowrap">{money(p.gross_pay)}</td>
                                    <td className="text-end text-nowrap">{money(p.sss_ee)}</td>
                                    <td className="text-end text-nowrap">{money(p.philhealth_ee)}</td>
                                    <td className="text-end text-nowrap">{money(p.pagibig_ee)}</td>
                                    <td className="text-end text-nowrap">{money(p.withholding_tax)}</td>
                                    <td className="text-end text-nowrap">{money(otherDeductions(p))}</td>
                                    <td className={`text-end text-nowrap fw-bolder ${p.net_pay < 0 ? "text-danger" : ""}`}>{money(p.net_pay)}</td>
                                    <td className="text-end text-nowrap">
                                        <Button size="sm" variant={isDraft ? "primary" : "light-primary"} className="me-2" onClick={() => setEditingId(p.id)}>
                                            {isDraft ? t("payroll.payslip.enter") : t("payroll.payslip.view")}
                                        </Button>
                                        <Button size="sm" variant="light" className="me-2" onClick={() => setPrinting([p])}>
                                            {t("accounting.print")}
                                        </Button>
                                        {isDraft && (
                                            <Button size="sm" variant="light-danger" onClick={() => removePayslip(p)} aria-label={t("payroll.confirm.remove-payslip.ok")}>
                                                ×
                                            </Button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            <tr className="fw-bolder" style={TOTAL}>
                                <td colSpan={2}>{t("payroll.total")}</td>
                                <td className="text-end text-nowrap">{money(run.gross_pay)}</td>
                                <td className="text-end text-nowrap">{money(totals.sss_ee)}</td>
                                <td className="text-end text-nowrap">{money(totals.philhealth_ee)}</td>
                                <td className="text-end text-nowrap">{money(totals.pagibig_ee)}</td>
                                <td className="text-end text-nowrap">{money(totals.withholding_tax)}</td>
                                <td className="text-end text-nowrap">{money(run.total_deductions - totals.sss_ee - totals.philhealth_ee - totals.pagibig_ee - totals.withholding_tax)}</td>
                                <td className="text-end text-nowrap">{money(run.net_pay)}</td>
                                <td />
                            </tr>
                        </tbody>
                    </Table>
                </Card.Body>
            </Card>

            <Card className="border-0 shadow-sm">
                <Card.Header className="border-0 pt-5">
                    <h3 className="mb-0">{t("payroll.remittance")}</h3>
                </Card.Header>
                <Card.Body className="pt-0">
                    <Table responsive className="align-middle mb-0">
                        <thead>
                            <tr className="text-gray-600">
                                <th />
                                <th className="text-end">{t("payroll.employee-share")}</th>
                                <th className="text-end">{t("payroll.employer-share")}</th>
                                <th className="text-end">{t("payroll.total")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {[
                                ["SSS", totals.sss_ee, totals.sss_er],
                                ["PhilHealth", totals.philhealth_ee, totals.philhealth_er],
                                ["Pag-IBIG", totals.pagibig_ee, totals.pagibig_er],
                                [t("payroll.withholding-tax"), totals.withholding_tax, 0],
                            ].map(([label, ee, er]) => (
                                <tr key={label}>
                                    <td>{label}</td>
                                    <td className="text-end text-nowrap">{money(ee)}</td>
                                    <td className="text-end">{er ? money(er) : "—"}</td>
                                    <td className="text-end fw-bold">{money(ee + er)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                    <div className="text-gray-500 small mt-3">{t("payroll.rates-note")}</div>
                </Card.Body>
            </Card>

            <PayslipModal
                runId={run.id}
                payslip={editingPayslip}
                editable={isDraft}
                onHide={() => setEditingId(null)}
                onSaved={(updated) => {
                    setRun(updated);
                    setEditingId(null);
                    dispatch(addToast({ text: t("payroll.payslip.saved") }));
                }}
            />
            <RunSettingsModal
                run={run}
                show={modal === "settings"}
                onHide={() => setModal(null)}
                onSaved={(updated) => {
                    setRun(updated);
                    setModal(null);
                }}
            />
            <AddEmployeeModal
                run={run}
                show={modal === "add"}
                onHide={() => setModal(null)}
                onAdded={(updated) => {
                    setRun(updated);
                    setModal(null);
                }}
            />
            <PayModal
                run={run}
                show={modal === "pay"}
                options={options}
                onHide={() => setModal(null)}
                onPaid={(updated) => {
                    setRun(updated);
                    setModal(null);
                }}
            />
            <PayslipPrint run={run} payslips={printing} onHide={() => setPrinting(null)} />
            <ConfirmModal confirm={confirm} busy={busy} cancelLabel={t("globally.cancel-btn")} onHide={() => setConfirm(null)} />
        </MasterLayout>
    );
};

export default PayrollRunDetail;
