
const invoiceFile = document.getElementById("invoiceFile");
const purchaseFile = document.getElementById("purchaseFile");
const invoiceName = document.getElementById("invoiceName");
const purchaseName = document.getElementById("purchaseName");
const verifyButton = document.getElementById("verifyButton");
const verificationMessage = document.getElementById("verificationMessage");

const resultsSection = document.getElementById("resultsSection");
const overallStatus = document.getElementById("overallStatus");
const poTotal = document.getElementById("poTotal");
const invoiceTotal = document.getElementById("invoiceTotal");
const differenceAmount = document.getElementById("differenceAmount");
const poDetailsBody = document.getElementById("poDetailsBody");
const invoiceDetailsBody = document.getElementById("invoiceDetailsBody");
const comparisonBody = document.getElementById("comparisonBody");
const resultMessage = document.getElementById("resultMessage");
const downloadReportButton = document.getElementById("downloadReportButton");

const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

const historyTotal = document.getElementById("historyTotal");
const historyVerified = document.getElementById("historyVerified");
const historyDiscrepancies = document.getElementById("historyDiscrepancies");
const historyDifference = document.getElementById("historyDifference");
const historyTableBody = document.getElementById("historyTableBody");
const historyMessage = document.getElementById("historyMessage");
const refreshHistoryButton = document.getElementById("refreshHistoryButton");

const riskTotalSuppliers = document.getElementById("riskTotalSuppliers");
const riskHighSuppliers = document.getElementById("riskHighSuppliers");
const riskMediumSuppliers = document.getElementById("riskMediumSuppliers");
const riskLowSuppliers = document.getElementById("riskLowSuppliers");
const supplierRiskTableBody = document.getElementById("supplierRiskTableBody");
const supplierRiskMessage = document.getElementById("supplierRiskMessage");
const refreshSupplierRiskButton = document.getElementById("refreshSupplierRiskButton");

const API_URL = "http://127.0.0.1:8000";

let latestVerificationData = null;
let activeHistoryRecord = null;
let pdfY = 15;

const detailFieldNames = {
    document_number: "Document Number",
    document_date: "Document Date",
    supplier: "Supplier Name",
    supplier_gstin: "Supplier GSTIN",
    buyer: "Buyer Name",
    buyer_gstin: "Buyer GSTIN",
    po_reference: "PO Reference",
    product: "Product Description",
    quantity: "Quantity",
    unit_price: "Unit Price",
    subtotal: "Subtotal",
    gst: "GST",
    grand_total: "Grand Total"
};

function formatCurrency(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "₹0.00";
    }

    return "₹" + number.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function formatFieldValue(key, value) {
    if (value === null || value === undefined || value === "") {
        return "Not available";
    }

    if (["unit_price", "subtotal", "gst", "grand_total"].includes(key)) {
        return formatCurrency(value);
    }

    return String(value);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}

function showMessage(message, type = "info") {
    verificationMessage.textContent = message;
    verificationMessage.className = "verification-message " + type;
}

function resetResults() {
    latestVerificationData = null;
    resultsSection.hidden = true;

    poDetailsBody.innerHTML = "";
    invoiceDetailsBody.innerHTML = "";
    comparisonBody.innerHTML = "";
}

function validateFile(file) {
    if (!file) {
        return "Please select both PDF documents.";
    }

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        return "Only PDF files are supported.";
    }

    if (file.size > 10 * 1024 * 1024) {
        return "File size must be less than 10 MB.";
    }

    return null;
}

function updateFileName(input, display) {
    input.addEventListener("change", () => {
        const file = input.files[0];

        if (!file) {
            display.textContent = "No file selected";
            return;
        }

        const error = validateFile(file);

        if (error) {
            display.textContent = error;
            input.value = "";
            return;
        }

        display.textContent = file.name;
        resetResults();
        showMessage("");
    });
}

updateFileName(invoiceFile, invoiceName);
updateFileName(purchaseFile, purchaseName);

function createDetailRows(data) {
    let html = "";

    Object.entries(detailFieldNames).forEach(([key, label]) => {
        const value = data?.[key];

        if (value !== undefined && value !== null && value !== "") {
            html += `
                <tr>
                    <td>${escapeHTML(label)}</td>
                    <td>${escapeHTML(formatFieldValue(key, value))}</td>
                </tr>
            `;
        }
    });

    return html || `<tr><td colspan="2">No details available.</td></tr>`;
}

function createComparisonRow(item) {
    const status = String(item.status || "UNKNOWN").toUpperCase();

    let statusClass = "status-review";

    if (status === "MATCH") {
        statusClass = "status-match";
    } else if (status === "MISMATCH") {
        statusClass = "status-mismatch";
    }

    return `
        <tr>
            <td>${escapeHTML(item.field || item.label || "Field")}</td>
            <td>${escapeHTML(item.po_value ?? "Not available")}</td>
            <td>${escapeHTML(item.invoice_value ?? "Not available")}</td>
            <td>
                <span class="${statusClass}">${escapeHTML(status)}</span>
            </td>
        </tr>
    `;
}

function displayResults(data) {
    latestVerificationData = data;

    const po = data.purchase_order || {};
    const invoice = data.invoice || {};
    const comparison = data.comparison || {};
    const differences = comparison.differences || [];

    const poAmount = Number(po.grand_total || 0);
    const invoiceAmount = Number(invoice.grand_total || 0);

    differenceAmount.textContent = formatCurrency(
        Math.abs(invoiceAmount - poAmount)
    );

    poTotal.textContent = formatCurrency(poAmount);
    invoiceTotal.textContent = formatCurrency(invoiceAmount);

    const status = String(
        data.overall_status ||
        comparison.overall_status ||
        "REVIEW_REQUIRED"
    ).toUpperCase();

    overallStatus.textContent = status.replaceAll("_", " ");
    overallStatus.className = "status-badge";

    if (status === "MATCH" || status === "VERIFIED") {
        overallStatus.classList.add("status-match");
    } else if (status === "DISCREPANCY_FOUND" || status === "MISMATCH") {
        overallStatus.classList.add("status-mismatch");
    } else {
        overallStatus.classList.add("status-review");
    }

    poDetailsBody.innerHTML = createDetailRows(po);
    invoiceDetailsBody.innerHTML = createDetailRows(invoice);

    const comparisonItems = differences.length
        ? differences
        : (comparison.results || []);

    comparisonBody.innerHTML = comparisonItems.length
        ? comparisonItems.map(createComparisonRow).join("")
        : `<tr><td colspan="4">No comparison details available.</td></tr>`;

    resultMessage.textContent =
        data.message ||
        comparison.message ||
        (status === "VERIFIED"
            ? "All compared document fields match."
            : "Differences were identified. Please review the extracted information.");

    resultsSection.hidden = false;

    resultsSection.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

function showDuplicateWarning(data) {
    const invoice = data.invoice || {};
    const duplicateRecord = data.duplicate_record || {};

    verificationMessage.className = "verification-message error";

    verificationMessage.innerHTML = `
        <div class="duplicate-warning-content">
            <strong>⚠ DUPLICATE INVOICE DETECTED</strong>

            <p>${escapeHTML(data.message || "This invoice has already been verified.")}</p>

            <p><strong>Invoice Number:</strong>
            ${escapeHTML(invoice.document_number || "Not available")}</p>

            <p><strong>Supplier:</strong>
            ${escapeHTML(invoice.supplier_name || invoice.supplier || "Not available")}</p>

            <p><strong>Supplier GSTIN:</strong>
            ${escapeHTML(invoice.supplier_gstin || "Not available")}</p>

            <p><strong>Existing Record ID:</strong>
            #${escapeHTML(duplicateRecord.record_id || "Not available")}</p>

            <button type="button" id="viewPreviousVerificationButton"
                class="history-view-button">
                View Previous Verification
            </button>
        </div>
    `;

    const previousButton = document.getElementById("viewPreviousVerificationButton");

    if (previousButton && duplicateRecord.record_id) {
        previousButton.addEventListener("click", () => {
            viewHistoryDetails(duplicateRecord.record_id, previousButton);
        });
    }

    verificationMessage.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

async function verifyDocuments() {
    const invoice = invoiceFile.files[0];
    const purchaseOrder = purchaseFile.files[0];

    const invoiceError = validateFile(invoice);
    const purchaseError = validateFile(purchaseOrder);

    if (invoiceError || purchaseError) {
        showMessage(invoiceError || purchaseError, "error");
        return;
    }

    resetResults();

    const formData = new FormData();

    formData.append("purchase_order", purchaseOrder);
    formData.append("invoice", invoice);

    verifyButton.disabled = true;
    verifyButton.textContent = "Verifying Documents...";

    showMessage("Uploading and analysing your documents. Please wait...", "info");

    try {
        const response = await fetch(`${API_URL}/compare-documents`, {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : data.message || "Document verification failed."
            );
        }

        if (data.duplicate_invoice === true) {
            showDuplicateWarning(data);
            return;
        }

        displayResults(data);

        showMessage(
            "Document verification completed successfully.",
            "success"
        );

        loadVerificationHistory();
        loadSupplierRisk();

    } catch (error) {
        showMessage(
            error.message || "Unable to connect to the backend. Please check your server.",
            "error"
        );
    } finally {
        verifyButton.disabled = false;
        verifyButton.innerHTML = 'Verify Documents <span>→</span>';
    }
}

verifyButton.addEventListener("click", verifyDocuments);

function getStatusClass(status) {
    const normalized = String(status || "").toUpperCase();

    if (["VERIFIED", "MATCH"].includes(normalized)) {
        return "status-match";
    }

    if (["DISCREPANCY_FOUND", "MISMATCH"].includes(normalized)) {
        return "status-mismatch";
    }

    return "status-review";
}

function createHistoryModal() {
    if (document.getElementById("historyDetailsModal")) {
        return;
    }

    const style = document.createElement("style");

    style.textContent = `
        .history-details-modal {
            position: fixed;
            inset: 0;
            z-index: 9999;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(16, 42, 67, 0.72);
            backdrop-filter: blur(5px);
        }

        .history-details-modal.active {
            display: flex;
        }

        .history-details-content {
            width: 100%;
            max-width: 950px;
            max-height: 90vh;
            overflow-y: auto;
            background: #ffffff;
            border-radius: 16px;
            padding: 28px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
        }

        .history-details-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 15px;
            margin-bottom: 22px;
            padding-bottom: 18px;
            border-bottom: 1px solid #D9E2EC;
        }

        .history-details-header h2 {
            color: #102A43;
            margin: 0 0 7px;
        }

        .history-details-header p {
            color: #627D98;
            margin: 0;
        }

        .history-details-close {
            border: none;
            background: #F0F4F8;
            color: #102A43;
            width: 38px;
            height: 38px;
            border-radius: 50%;
            font-size: 22px;
            cursor: pointer;
            flex-shrink: 0;
        }

        .history-details-status {
            display: inline-block;
            padding: 7px 13px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 700;
            margin-bottom: 20px;
        }

        .history-details-section {
            margin-top: 24px;
        }

        .history-details-section h3 {
            color: #102A43;
            margin-bottom: 13px;
        }

        .history-details-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 18px;
        }

        .history-detail-card {
            min-width: 0;
            border: 1px solid #D9E2EC;
            border-radius: 12px;
            padding: 17px;
        }

        .history-detail-card h4 {
            color: #087E8B;
            margin: 0 0 12px;
        }

        .history-detail-card table,
        .history-details-comparison {
            width: 100%;
            border-collapse: collapse;
        }

        .history-detail-card td,
        .history-details-comparison th,
        .history-details-comparison td {
            padding: 10px 8px;
            border-bottom: 1px solid #D9E2EC;
            text-align: left;
            font-size: 13px;
            overflow-wrap: anywhere;
        }

        .history-detail-card td:first-child {
            color: #627D98;
            font-weight: 600;
        }

        .history-details-comparison th {
            background: #F0F4F8;
            color: #102A43;
        }

        .history-details-explanation {
            background: #F0F4F8;
            border-left: 4px solid #087E8B;
            padding: 16px;
            border-radius: 8px;
            color: #243B53;
            line-height: 1.6;
        }

        .history-modal-actions {
            display: flex;
            justify-content: flex-end;
            margin-top: 24px;
            padding-top: 18px;
            border-top: 1px solid #D9E2EC;
        }

        .history-modal-download {
            border: none;
            background: #087E8B;
            color: white;
            padding: 12px 18px;
            border-radius: 8px;
            cursor: pointer;
            font-size: 14px;
            font-weight: 600;
        }

        .history-modal-download:hover {
            background: #06636D;
        }

        .history-view-button {
            border: none;
            background: #087E8B;
            color: white;
            padding: 8px 13px;
            border-radius: 7px;
            cursor: pointer;
            font-size: 12px;
            font-weight: 600;
            white-space: nowrap;
        }

        .history-view-button:hover {
            background: #06636D;
        }

        .history-view-button:disabled {
            opacity: 0.6;
            cursor: wait;
        }

        @media (max-width: 650px) {
            .history-details-content {
                padding: 18px;
            }

            .history-details-grid {
                grid-template-columns: 1fr;
            }

            .history-details-comparison {
                min-width: 600px;
            }
        }
    `;

    document.head.appendChild(style);

    const modal = document.createElement("div");

    modal.id = "historyDetailsModal";
    modal.className = "history-details-modal";

    modal.innerHTML = `
        <div class="history-details-content">
            <div class="history-details-header">
                <div>
                    <h2>Verification Details</h2>
                    <p id="historyModalSubtitle">Saved verification record</p>
                </div>

                <button type="button" class="history-details-close"
                    id="historyModalClose" aria-label="Close">×</button>
            </div>

            <div id="historyModalBody">
                Loading verification details...
            </div>

            <div class="history-modal-actions">
                <button type="button" id="downloadHistoryReportButton"
                    class="history-modal-download">
                    ↓ Download PDF Report
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById("historyModalClose").addEventListener(
        "click",
        closeHistoryModal
    );

    document.getElementById("downloadHistoryReportButton").addEventListener(
        "click",
        () => {
            if (activeHistoryRecord) {
                downloadVerificationReport(activeHistoryRecord);
            }
        }
    );

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeHistoryModal();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeHistoryModal();
        }
    });
}

function closeHistoryModal() {
    const modal = document.getElementById("historyDetailsModal");

    if (modal) {
        modal.classList.remove("active");
    }

    activeHistoryRecord = null;
}

function displayHistoryDetails(record) {
    const result = record.result || {};

    const po = result.purchase_order || {};
    const invoice = result.invoice || {};
    const comparison = result.comparison || {};

    const status = String(
        result.overall_status ||
        record.overall_status ||
        comparison.overall_status ||
        "REVIEW_REQUIRED"
    ).toUpperCase();

    const differences = comparison.differences || [];
    const comparisonItems = differences.length
        ? differences
        : (comparison.results || []);

    const poRows = createDetailRows(po);
    const invoiceRows = createDetailRows(invoice);

    const comparisonRows = comparisonItems.length
        ? comparisonItems.map(createComparisonRow).join("")
        : `<tr><td colspan="4">No comparison details available.</td></tr>`;

    const poAmount = Number(po.grand_total || 0);
    const invoiceAmount = Number(invoice.grand_total || 0);

    const explanation = result.message ||
        comparison.message ||
        "Please review the extracted information before making an approval decision.";

    document.getElementById("historyModalSubtitle").textContent =
        `Record #${record.id} · ${record.purchase_order_filename || "Purchase Order"} · ${record.invoice_filename || "Invoice"}`;

    document.getElementById("historyModalBody").innerHTML = `
        <span class="history-details-status ${getStatusClass(status)}">
            ${escapeHTML(status.replaceAll("_", " "))}
        </span>

        <div class="history-details-grid">
            <div class="history-detail-card">
                <h4>Purchase Order Summary</h4>
                <p>Document Total: <strong>${formatCurrency(poAmount)}</strong></p>
            </div>

            <div class="history-detail-card">
                <h4>Invoice Summary</h4>
                <p>Document Total: <strong>${formatCurrency(invoiceAmount)}</strong></p>
            </div>
        </div>

        <div class="history-details-section">
            <h3>Extracted Document Information</h3>

            <div class="history-details-grid">
                <div class="history-detail-card">
                    <h4>Purchase Order Details</h4>
                    <table><tbody>${poRows}</tbody></table>
                </div>

                <div class="history-detail-card">
                    <h4>Invoice Details</h4>
                    <table><tbody>${invoiceRows}</tbody></table>
                </div>
            </div>
        </div>

        <div class="history-details-section">
            <h3>Field-by-Field Comparison</h3>

            <div style="overflow-x:auto;">
                <table class="history-details-comparison">
                    <thead>
                        <tr>
                            <th>Field</th>
                            <th>Purchase Order</th>
                            <th>Invoice</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>${comparisonRows}</tbody>
                </table>
            </div>
        </div>

        <div class="history-details-section">
            <h3>Verification Explanation</h3>
            <div class="history-details-explanation">
                ${escapeHTML(explanation)}
            </div>
        </div>
    `;

    const downloadButton = document.getElementById("downloadHistoryReportButton");

    if (downloadButton) {
        downloadButton.hidden = false;
    }
}

async function viewHistoryDetails(recordId, button) {
    createHistoryModal();

    const modal = document.getElementById("historyDetailsModal");
    const modalBody = document.getElementById("historyModalBody");
    const downloadButton = document.getElementById("downloadHistoryReportButton");

    modal.classList.add("active");
    modalBody.textContent = "Loading verification details...";
    activeHistoryRecord = null;

    if (downloadButton) {
        downloadButton.hidden = true;
    }

    if (button) {
        button.disabled = true;
        button.textContent = "Loading...";
    }

    try {
        const response = await fetch(
            `${API_URL}/history/${encodeURIComponent(recordId)}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Unable to load verification details.");
        }

        if (!data.result) {
            throw new Error("Saved verification result is not available for this record.");
        }

        activeHistoryRecord = data;
        displayHistoryDetails(data);

    } catch (error) {
        modalBody.innerHTML = `
            <div class="history-details-explanation">
                ${escapeHTML(error.message)}
            </div>
        `;
    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = button.id === "viewPreviousVerificationButton"
                ? "View Previous Verification"
                : "View Details";
        }
    }
}

async function loadVerificationHistory() {
    if (!historyTableBody) {
        return;
    }

    historyTableBody.innerHTML = `
        <tr><td colspan="7">Loading verification history...</td></tr>
    `;

    if (historyMessage) {
        historyMessage.textContent = "";
    }

    try {
        const response = await fetch(`${API_URL}/history`);

        if (!response.ok) {
            throw new Error("Unable to load verification history.");
        }

        const data = await response.json();
        const records = data.history || [];

        const total = records.length;

        const verified = records.filter(record =>
            ["VERIFIED", "MATCH"].includes(
                String(record.overall_status || "").toUpperCase()
            )
        ).length;

        const discrepancies = records.filter(record =>
            ["DISCREPANCY_FOUND", "MISMATCH"].includes(
                String(record.overall_status || "").toUpperCase()
            )
        ).length;

        const totalDifference = records.reduce((sum, record) => {
            return sum + Math.abs(Number(record.difference_amount || 0));
        }, 0);

        if (historyTotal) historyTotal.textContent = total;
        if (historyVerified) historyVerified.textContent = verified;
        if (historyDiscrepancies) historyDiscrepancies.textContent = discrepancies;
        if (historyDifference) historyDifference.textContent = formatCurrency(totalDifference);

        if (records.length === 0) {
            historyTableBody.innerHTML = `
                <tr><td colspan="7">No verification records found.</td></tr>
            `;
            return;
        }

        historyTableBody.innerHTML = records.map(record => {
            const status = String(record.overall_status || "UNKNOWN").toUpperCase();
            const statusClass = getStatusClass(status);

            const date = record.verification_date
                ? new Date(record.verification_date).toLocaleString("en-IN")
                : "Not available";

            return `
                <tr>
                    <td>${escapeHTML(record.id)}</td>
                    <td>${escapeHTML(record.purchase_order_filename)}</td>
                    <td>${escapeHTML(record.invoice_filename)}</td>
                    <td>
                        <span class="${statusClass}">
                            ${escapeHTML(status.replaceAll("_", " "))}
                        </span>
                    </td>
                    <td>${formatCurrency(Math.abs(Number(record.difference_amount || 0)))}</td>
                    <td>${escapeHTML(date)}</td>
                    <td>
                        <button type="button"
                            class="history-view-button"
                            data-record-id="${escapeHTML(record.id)}">
                            View Details
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

    } catch (error) {
        historyTableBody.innerHTML = `
            <tr><td colspan="7">Unable to load history. Please check your backend server.</td></tr>
        `;

        if (historyMessage) {
            historyMessage.textContent = error.message;
        }
    }
}

if (historyTableBody) {
    historyTableBody.addEventListener("click", event => {
        const button = event.target.closest(".history-view-button");

        if (!button) {
            return;
        }

        viewHistoryDetails(button.dataset.recordId, button);
    });
}

if (refreshHistoryButton) {
    refreshHistoryButton.addEventListener("click", loadVerificationHistory);
}

function getRiskClass(level) {
    const normalized = String(level || "").toUpperCase();

    if (normalized === "HIGH") {
        return "risk-high";
    }

    if (normalized === "MEDIUM") {
        return "risk-medium";
    }

    return "risk-low";
}

function getRiskScore(value) {
    const score = Number(value);

    if (!Number.isFinite(score)) {
        return 0;
    }

    return Math.min(100, Math.max(0, score));
}

async function loadSupplierRisk() {
    if (!supplierRiskTableBody) {
        return;
    }

    supplierRiskTableBody.innerHTML = `
        <tr><td colspan="6">Loading supplier risk analysis...</td></tr>
    `;

    if (supplierRiskMessage) {
        supplierRiskMessage.textContent = "";
    }

    try {
        const response = await fetch(`${API_URL}/supplier-risk`);

        if (!response.ok) {
            throw new Error("Unable to load supplier risk analysis.");
        }

        const data = await response.json();
        const suppliers = data.supplier_risk_reports || [];

        const high = suppliers.filter(supplier =>
            String(supplier.risk_level || "").toUpperCase() === "HIGH"
        ).length;

        const medium = suppliers.filter(supplier =>
            String(supplier.risk_level || "").toUpperCase() === "MEDIUM"
        ).length;

        const low = suppliers.filter(supplier =>
            String(supplier.risk_level || "").toUpperCase() === "LOW"
        ).length;

        if (riskTotalSuppliers) riskTotalSuppliers.textContent = suppliers.length;
        if (riskHighSuppliers) riskHighSuppliers.textContent = high;
        if (riskMediumSuppliers) riskMediumSuppliers.textContent = medium;
        if (riskLowSuppliers) riskLowSuppliers.textContent = low;

        if (suppliers.length === 0) {
            supplierRiskTableBody.innerHTML = `
                <tr>
                    <td colspan="6">No supplier risk data available. Verify documents to generate supplier risk reports.</td>
                </tr>
            `;
            return;
        }

        supplierRiskTableBody.innerHTML = suppliers.map(supplier => {
            const level = String(supplier.risk_level || "LOW").toUpperCase();
            const riskClass = getRiskClass(level);
            const score = getRiskScore(supplier.risk_score);

            return `
                <tr>
                    <td>${escapeHTML(supplier.supplier_name || "Unknown Supplier")}</td>
                    <td>${escapeHTML(supplier.supplier_gstin || "Not available")}</td>
                    <td>${escapeHTML(supplier.total_invoices ?? 0)}</td>
                    <td>${escapeHTML(supplier.discrepancy_invoices ?? 0)}</td>
                    <td>
                        <div class="risk-score-cell">
                            <strong>${score.toFixed(0)}/100</strong>
                            <div class="risk-score-track">
                                <div class="risk-score-fill ${riskClass}"
                                    style="width: ${score}%"></div>
                            </div>
                        </div>
                    </td>
                    <td>
                        <span class="risk-level-badge ${riskClass}">
                            ${escapeHTML(level)}
                        </span>
                    </td>
                </tr>
            `;
        }).join("");

    } catch (error) {
        supplierRiskTableBody.innerHTML = `
            <tr><td colspan="6">Unable to load supplier risk analysis. Please check your backend server.</td></tr>
        `;

        if (supplierRiskMessage) {
            supplierRiskMessage.textContent = error.message;
        }
    }
}

if (refreshSupplierRiskButton) {
    refreshSupplierRiskButton.addEventListener("click", loadSupplierRisk);
}

function addPdfText(doc, text, options = {}) {
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;
    const fontSize = options.fontSize || 10;
    const lineHeight = options.lineHeight || 6;
    const maxWidth = doc.internal.pageSize.getWidth() - margin * 2;

    doc.setFontSize(fontSize);

    const lines = doc.splitTextToSize(String(text ?? ""), maxWidth);

    lines.forEach(line => {
        if (pdfY + lineHeight > pageHeight - margin) {
            doc.addPage();
            pdfY = margin;
        }

        doc.text(line, margin, pdfY);
        pdfY += lineHeight;
    });

    if (options.gap) {
        pdfY += options.gap;
    }
}

function addPdfHeading(doc, heading) {
    pdfY += 3;

    addPdfText(doc, heading, {
        fontSize: 13,
        lineHeight: 8,
        gap: 2
    });
}

function addPdfRow(doc, label, value) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 15;
    const availableWidth = pageWidth - margin * 2;

    doc.setFontSize(9);

    const labelLines = doc.splitTextToSize(String(label), availableWidth * 0.32);
    const valueLines = doc.splitTextToSize(
        String(value ?? "Not available"),
        availableWidth * 0.63
    );

    const lineCount = Math.max(labelLines.length, valueLines.length);
    const rowHeight = lineCount * 5 + 3;

    if (pdfY + rowHeight > doc.internal.pageSize.getHeight() - margin) {
        doc.addPage();
        pdfY = margin;
    }

    doc.setFont("helvetica", "bold");
    doc.text(labelLines, margin, pdfY);

    doc.setFont("helvetica", "normal");
    doc.text(valueLines, margin + availableWidth * 0.35, pdfY);

    pdfY += rowHeight;
}

function addPdfDetails(doc, title, data) {
    addPdfHeading(doc, title);

    Object.entries(detailFieldNames).forEach(([key, label]) => {
        if (data?.[key] !== undefined && data?.[key] !== null) {
            addPdfRow(
                doc,
                label,
                formatFieldValue(key, data[key]).replace("₹", "INR ")
            );
        }
    });
}

function downloadVerificationReport(record = null) {
    const source = record?.result || latestVerificationData;

    if (!source) {
        alert("Please verify your documents or open a saved verification record first.");
        return;
    }

    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert("PDF library could not load. Please refresh the page and try again.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    const po = source.purchase_order || {};
    const invoice = source.invoice || {};
    const comparison = source.comparison || {};

    const differences = comparison.differences || comparison.results || [];

    const status = String(
        source.overall_status ||
        record?.overall_status ||
        comparison.overall_status ||
        "REVIEW_REQUIRED"
    ).toUpperCase();

    pdfY = 18;

    doc.setFont("helvetica", "bold");

    addPdfText(doc, "VERIDOCS AI", {
        fontSize: 20,
        lineHeight: 10
    });

    doc.setFont("helvetica", "normal");

    addPdfText(doc, "DOCUMENT VERIFICATION REPORT", {
        fontSize: 12,
        lineHeight: 8,
        gap: 2
    });

    addPdfText(doc, "Generated: " + new Date().toLocaleString("en-IN"), {
        fontSize: 9,
        gap: 3
    });

    if (record) {
        addPdfRow(doc, "Record ID", record.id);
        addPdfRow(doc, "Purchase Order File", record.purchase_order_filename);
        addPdfRow(doc, "Invoice File", record.invoice_filename);
    }

    addPdfHeading(doc, "VERIFICATION SUMMARY");

    addPdfRow(doc, "Overall Status", status.replaceAll("_", " "));

    addPdfRow(
        doc,
        "Purchase Order Total",
        formatCurrency(po.grand_total).replace("₹", "INR ")
    );

    addPdfRow(
        doc,
        "Invoice Total",
        formatCurrency(invoice.grand_total).replace("₹", "INR ")
    );

    const difference = Math.abs(
        Number(invoice.grand_total || 0) - Number(po.grand_total || 0)
    );

    addPdfRow(
        doc,
        "Total Difference",
        formatCurrency(difference).replace("₹", "INR ")
    );

    addPdfDetails(doc, "PURCHASE ORDER DETAILS", po);
    addPdfDetails(doc, "INVOICE DETAILS", invoice);

    addPdfHeading(doc, "FIELD-BY-FIELD COMPARISON");

    if (differences.length) {
        differences.forEach(item => {
            addPdfRow(
                doc,
                item.field || item.label || "Field",
                `PO: ${item.po_value ?? "Not available"} | Invoice: ${item.invoice_value ?? "Not available"} | Status: ${item.status || "Unknown"}`
            );
        });
    } else {
        addPdfText(doc, "No comparison details available.");
    }

    addPdfHeading(doc, "VERIFICATION EXPLANATION");

    addPdfText(
        doc,
        source.message ||
        comparison.message ||
        "Please review the comparison results before making an approval decision.",
        {
            fontSize: 10,
            lineHeight: 6,
            gap: 3
        }
    );

    addPdfText(doc, "Generated by VeriDocs AI", {
        fontSize: 9,
        gap: 2
    });

    const recordNumber = record?.id ? `Record_${record.id}` : "New";
    doc.save(`VeriDocs_Verification_Report_${recordNumber}_${Date.now()}.pdf`);
}

if (downloadReportButton) {
    downloadReportButton.addEventListener("click", () => {
        downloadVerificationReport();
    });
}

if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
        navLinks.classList.toggle("active");

        const isExpanded = navLinks.classList.contains("active");

        menuToggle.setAttribute("aria-expanded", String(isExpanded));
    });

    navLinks.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => {
            navLinks.classList.remove("active");
            menuToggle.setAttribute("aria-expanded", "false");
        });
    });
}

loadVerificationHistory();
loadSupplierRisk();
