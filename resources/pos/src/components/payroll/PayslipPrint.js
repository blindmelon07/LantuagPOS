import React, { useRef } from "react";
import { Modal, Button } from "react-bootstrap";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";
import { useT, useMoney } from "../finance/financeShared";
import { PayslipBreakdown } from "./PayslipModal";

const num = (v) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const PayslipSheet = ({ p, run, company, money, t }) => (
    <div className="payslip-sheet p-6 mb-6 border rounded" style={{ pageBreakAfter: "always", breakAfter: "page" }}>
        <div className="d-flex justify-content-between align-items-start mb-4">
            <div>
                <div className="fs-3 fw-bolder">{company}</div>
                <div className="text-gray-600">{t("payroll.payslip")}</div>
            </div>
            <div className="text-end small">
                <div className="fw-bold">{run.reference}</div>
                <div>
                    {t("payroll.period")}: {run.period_start} – {run.period_end}
                </div>
                <div>
                    {t("payroll.pay-date")}: {run.pay_date}
                </div>
            </div>
        </div>
        <div className="d-flex justify-content-between border-top border-bottom py-3 mb-4 small">
            <div>
                <div className="fw-bolder fs-6">{p.employee_name}</div>
                <div className="text-gray-600">{p.position || ""}</div>
            </div>
            <div className="text-end">
                <div>
                    {t(`payroll.pay-type.${p.pay_type}`)}: {money(p.rate)} / {t(`payroll.per.${p.pay_type}`)}
                </div>
                <div className="text-gray-600">
                    {p.pay_type === "daily" && `${t("payroll.input.days_worked")}: ${num(p.days_worked)}`}
                    {p.pay_type === "hourly" && `${t("payroll.input.hours_worked")}: ${num(p.hours_worked)}`}
                    {p.pay_type === "monthly" && `${t("payroll.input.absent_days")}: ${num(p.absent_days)}`}
                    {p.overtime_hours > 0 && ` · ${t("payroll.input.overtime_hours")}: ${num(p.overtime_hours)}`}
                    {p.late_minutes > 0 && ` · ${t("payroll.input.late_minutes")}: ${p.late_minutes}`}
                </div>
            </div>
        </div>
        <PayslipBreakdown p={p} money={money} t={t} />
        {p.notes && <div className="small text-gray-600 mt-3">{p.notes}</div>}
        <div className="d-flex justify-content-between mt-10 small">
            <div className="border-top pt-2" style={{ width: "40%" }}>
                {t("payroll.prepared-by")}
            </div>
            <div className="border-top pt-2" style={{ width: "40%" }}>
                {t("payroll.received-by")}
            </div>
        </div>
    </div>
);

/** Preview and print one payslip or all payslips of a run. `payslips` = array or null when closed. */
const PayslipPrint = ({ run, payslips, onHide }) => {
    const t = useT();
    const money = useMoney();
    const ref = useRef();
    const { frontSetting } = useSelector((state) => state);
    const company = frontSetting?.value?.store_name || frontSetting?.value?.company_name || "";
    const handlePrint = useReactToPrint({ content: () => ref.current, documentTitle: `${run?.reference || "payslip"}` });

    return (
        <Modal show={!!payslips} onHide={onHide} centered size="xl" scrollable>
            <Modal.Header closeButton>
                <Modal.Title>{t("payroll.payslip.print")}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <div ref={ref} className="p-2">
                    {payslips?.map((p) => (
                        <PayslipSheet key={p.id} p={p} run={run} company={company} money={money} t={t} />
                    ))}
                </div>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={onHide}>
                    {t("payroll.close")}
                </Button>
                <Button onClick={handlePrint}>{t("accounting.print")}</Button>
            </Modal.Footer>
        </Modal>
    );
};

export default PayslipPrint;
