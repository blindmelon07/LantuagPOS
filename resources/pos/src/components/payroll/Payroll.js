import React, { useCallback, useEffect, useState } from "react";
import { Card, Table, Button, Form } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import MasterLayout from "../MasterLayout";
import TabTitle from "../../shared/tab-title/TabTitle";
import TopProgressBar from "../../shared/components/loaders/TopProgressBar";
import { addToast } from "../../store/action/toastAction";
import { toastType } from "../../constants";
import { useT, useMoney, Loading, EmptyRow } from "../finance/financeShared";
import { payrollApi, toastError, StatusBadge, ConfirmModal } from "./payrollShared";
import EmployeeModal from "./EmployeeModal";
import CreateRunModal from "./CreateRunModal";

const TABS = ["runs", "employees"];

/* ---------------------------------------------------------------- runs */
const Runs = ({ runs, money, t, onOpen, onNew }) => (
    <Card className="border-0 shadow-sm">
        <Card.Header className="border-0 pt-5 d-flex justify-content-between align-items-center">
            <h3 className="mb-0">{t("payroll.tab.runs")}</h3>
            <Button size="sm" onClick={onNew}>
                {t("payroll.run.new")}
            </Button>
        </Card.Header>
        <Card.Body className="pt-0">
            <Table responsive hover className="align-middle mb-0">
                <thead>
                    <tr className="text-gray-600">
                        <th>{t("payroll.reference")}</th>
                        <th>{t("payroll.period")}</th>
                        <th>{t("payroll.pay-date")}</th>
                        <th>{t("payroll.branch")}</th>
                        <th className="text-end">{t("payroll.employees")}</th>
                        <th className="text-end">{t("payroll.gross")}</th>
                        <th className="text-end">{t("payroll.net")}</th>
                        <th>{t("payroll.status")}</th>
                    </tr>
                </thead>
                <tbody>
                    {runs.length === 0 ? (
                        <EmptyRow colSpan={8} text={t("payroll.run.none")} />
                    ) : (
                        runs.map((r) => (
                            <tr key={r.id} role="button" onClick={() => onOpen(r.id)}>
                                <td className="fw-bold text-primary">{r.reference}</td>
                                <td>
                                    {r.period_start} – {r.period_end}
                                    <div className="text-gray-500 small">{t(`payroll.frequency.${r.frequency}`)}</div>
                                </td>
                                <td>{r.pay_date}</td>
                                <td>{r.warehouse?.name || t("payroll.all-branches")}</td>
                                <td className="text-end">{r.employee_count}</td>
                                <td className="text-end text-nowrap">{money(r.gross_pay)}</td>
                                <td className="text-end fw-bolder">{money(r.net_pay)}</td>
                                <td>
                                    <StatusBadge status={r.status} t={t} />
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </Table>
        </Card.Body>
    </Card>
);

/* ---------------------------------------------------------------- employees */
const Employees = ({ employees, money, t, onAdd, onEdit, onDelete }) => {
    const [showInactive, setShowInactive] = useState(false);
    const list = employees.filter((e) => showInactive || e.status);
    return (
        <Card className="border-0 shadow-sm">
            <Card.Header className="border-0 pt-5 d-flex flex-wrap gap-3 justify-content-between align-items-center">
                <h3 className="mb-0">{t("payroll.tab.employees")}</h3>
                <div className="d-flex align-items-center gap-4">
                    <Form.Check type="switch" id="show-inactive" label={t("payroll.employee.show-inactive")} checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
                    <Button size="sm" onClick={onAdd}>
                        {t("payroll.employee.add")}
                    </Button>
                </div>
            </Card.Header>
            <Card.Body className="pt-0">
                <Table responsive className="align-middle mb-0">
                    <thead>
                        <tr className="text-gray-600">
                            <th>{t("payroll.employee")}</th>
                            <th>{t("payroll.employee.position")}</th>
                            <th>{t("payroll.branch")}</th>
                            <th>{t("payroll.employee.pay-type")}</th>
                            <th className="text-end">{t("payroll.rate")}</th>
                            <th>{t("payroll.employee.deductions")}</th>
                            <th />
                        </tr>
                    </thead>
                    <tbody>
                        {list.length === 0 ? (
                            <EmptyRow colSpan={7} text={t("payroll.employee.none")} />
                        ) : (
                            list.map((e) => (
                                <tr key={e.id} className={e.status ? "" : "text-gray-500"}>
                                    <td>
                                        <div className="fw-bold">{e.full_name}</div>
                                        <div className="text-gray-500 small">
                                            {e.employee_code || ""} {!e.status && <span className="badge bg-light text-gray-600 ms-1">{t("payroll.employee.inactive")}</span>}
                                        </div>
                                    </td>
                                    <td>{e.position || "—"}</td>
                                    <td>{e.warehouse?.name || "—"}</td>
                                    <td>{t(`payroll.pay-type.${e.pay_type}`)}</td>
                                    <td className="text-end">
                                        {money(e.rate)}
                                        <span className="text-gray-500 small"> / {t(`payroll.per.${e.pay_type}`)}</span>
                                    </td>
                                    <td className="small text-gray-600">
                                        {[e.deduct_sss && "SSS", e.deduct_philhealth && "PhilHealth", e.deduct_pagibig && "Pag-IBIG", e.withhold_tax && t("payroll.tax")].filter(Boolean).join(", ") || "—"}
                                    </td>
                                    <td className="text-end text-nowrap">
                                        <Button size="sm" variant="light-primary" className="me-2" onClick={() => onEdit(e)}>
                                            {t("globally.edit-btn")}
                                        </Button>
                                        <Button size="sm" variant="light-danger" onClick={() => onDelete(e)}>
                                            {t("globally.delete.tooltip.label")}
                                        </Button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </Table>
            </Card.Body>
        </Card>
    );
};

/* ---------------------------------------------------------------- page */
const Payroll = () => {
    const t = useT();
    const money = useMoney();
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const [tab, setTab] = useState("runs");
    const [runs, setRuns] = useState(null);
    const [employees, setEmployees] = useState(null);
    const [options, setOptions] = useState({ warehouses: [], users: [] });
    const [editing, setEditing] = useState(null);
    const [creating, setCreating] = useState(false);
    const [confirm, setConfirm] = useState(null);
    const [busy, setBusy] = useState(false);

    const loadRuns = useCallback(() => payrollApi.get("runs").then(setRuns).catch(toastError(dispatch, t)), []); // eslint-disable-line react-hooks/exhaustive-deps
    const loadEmployees = useCallback(() => payrollApi.get("employees").then(setEmployees).catch(toastError(dispatch, t)), []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        loadRuns();
        loadEmployees();
        payrollApi.get("options").then(setOptions).catch(() => {});
    }, [loadRuns, loadEmployees]);

    const askDelete = (employee) =>
        setConfirm({
            title: t("payroll.employee.delete-title"),
            body: t("payroll.employee.delete-body", { name: employee.full_name }),
            ok: t("globally.delete.tooltip.label"),
            variant: "danger",
            action: () => {
                setBusy(true);
                payrollApi
                    .delete(`employees/${employee.id}`)
                    .then(() => {
                        dispatch(addToast({ text: t("payroll.employee.deleted") }));
                        loadEmployees();
                    })
                    .catch(toastError(dispatch, t))
                    .finally(() => {
                        setBusy(false);
                        setConfirm(null);
                    });
            },
        });

    const current = tab === "runs" ? runs : employees;

    return (
        <MasterLayout>
            <TopProgressBar />
            <TabTitle title={t("payroll.title")} />
            <div className="mb-5">
                <h1 className="mb-1">{t("payroll.title")}</h1>
                <div className="text-gray-600">{t("payroll.subtitle")}</div>
            </div>

            <div className="d-flex flex-wrap gap-2 mb-5" role="tablist">
                {TABS.map((key) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        className={`btn btn-sm ${tab === key ? "btn-primary" : "btn-outline-primary bg-white"}`}
                        onClick={() => setTab(key)}
                    >
                        {t(`payroll.tab.${key}`)}
                    </button>
                ))}
            </div>

            {!current ? (
                <Loading />
            ) : tab === "runs" ? (
                <Runs
                    runs={runs}
                    money={money}
                    t={t}
                    onOpen={(id) => navigate(`/app/user/payroll/${id}`)}
                    onNew={() => {
                        if (employees && !employees.some((e) => e.status)) {
                            dispatch(addToast({ text: t("payroll.run.need-employees"), type: toastType.ERROR }));
                            setTab("employees");
                            return;
                        }
                        setCreating(true);
                    }}
                />
            ) : (
                <Employees employees={employees} money={money} t={t} onAdd={() => setEditing({})} onEdit={setEditing} onDelete={askDelete} />
            )}

            <EmployeeModal
                employee={editing}
                options={options}
                onHide={() => setEditing(null)}
                onSaved={() => {
                    setEditing(null);
                    loadEmployees();
                }}
            />
            <CreateRunModal show={creating} options={options} onHide={() => setCreating(false)} onCreated={(run) => navigate(`/app/user/payroll/${run.id}`)} />
            <ConfirmModal confirm={confirm} busy={busy} cancelLabel={t("globally.cancel-btn")} onHide={() => setConfirm(null)} />
        </MasterLayout>
    );
};

export default Payroll;
