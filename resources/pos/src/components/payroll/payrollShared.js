import React from "react";
import { Modal, Button } from "react-bootstrap";
import apiConfig from "../../config/apiConfig";
import { addToast } from "../../store/action/toastAction";
import { toastType } from "../../constants";

/** Shared helpers for the Payroll screens. */

export const payrollApi = {
    get: (url, params = {}) => apiConfig.get(`payroll/${url}`, { params }).then((r) => r.data.data),
    post: (url, body = {}) => apiConfig.post(`payroll/${url}`, body).then((r) => r.data.data),
    put: (url, body = {}) => apiConfig.put(`payroll/${url}`, body).then((r) => r.data.data),
    delete: (url) => apiConfig.delete(`payroll/${url}`).then((r) => r.data),
};

/** Dispatches an error toast with the server's message. */
export const toastError = (dispatch, t) => (err) =>
    dispatch(addToast({ text: err?.response?.data?.message || t("payroll.failed"), type: toastType.ERROR }));

export const STATUS_BADGE = {
    draft: "bg-light-warning text-warning",
    approved: "bg-light-primary text-primary",
    paid: "bg-light-success text-success",
};

export const StatusBadge = ({ status, t }) => <span className={`badge ${STATUS_BADGE[status] || "bg-light"}`}>{t(`payroll.status.${status}`)}</span>;

export const PAY_TYPES = ["daily", "monthly", "hourly"];
export const FREQUENCIES = ["semi_monthly", "monthly", "weekly"];
export const CONTRIBUTION_MODES = ["split", "full", "none"];

/** `confirm` = { title, body, ok, variant, action } or null when closed. */
export const ConfirmModal = ({ confirm, cancelLabel, onHide, busy }) => (
    <Modal show={!!confirm} onHide={onHide} centered>
        <Modal.Header closeButton>
            <Modal.Title>{confirm?.title}</Modal.Title>
        </Modal.Header>
        <Modal.Body>{confirm?.body}</Modal.Body>
        <Modal.Footer>
            <Button variant="secondary" onClick={onHide}>
                {cancelLabel}
            </Button>
            <Button variant={confirm?.variant || "primary"} onClick={() => confirm?.action()} disabled={busy}>
                {confirm?.ok}
            </Button>
        </Modal.Footer>
    </Modal>
);
