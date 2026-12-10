
import os
import fitz
import re
import sqlite3
import json

from datetime import datetime
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware


app = FastAPI(
    title="VeriDocs AI",
    description="Intelligent Business Document Verification Platform",
    version="4.1.0"
)


frontend_url = os.getenv("FRONTEND_URL")

allowed_origins = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:5501",
    "http://localhost:5501"
]

if frontend_url:
    allowed_origins.append(frontend_url.rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)


DATABASE = os.getenv(
    "DATABASE_PATH",
    os.path.join(os.path.dirname(__file__), "veridocs_history.db")
)


def get_connection():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS verification_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            purchase_order_filename TEXT NOT NULL,
            invoice_filename TEXT NOT NULL,
            overall_status TEXT NOT NULL,
            difference_amount REAL NOT NULL,
            verification_date TEXT NOT NULL,
            result_json TEXT NOT NULL
        )
    """)

    connection.commit()
    connection.close()


initialize_database()


def extract_pdf_text(pdf_content):
    try:
        document = fitz.open(stream=pdf_content, filetype="pdf")
        extracted_text = ""

        for page_number, page in enumerate(document, start=1):
            extracted_text += f"\n--- Page {page_number} ---\n"
            extracted_text += page.get_text()

        document.close()
        return extracted_text

    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Unable to read PDF. Please upload a valid PDF."
        )


def extract_field(pattern, text):
    match = re.search(pattern, text, re.IGNORECASE | re.DOTALL)
    return match.group(1).strip() if match else None


def extract_next_line(text, label):
    lines = [line.strip() for line in text.splitlines() if line.strip()]

    for index, line in enumerate(lines):
        if line.casefold() == label.casefold():
            if index + 1 < len(lines):
                return lines[index + 1]

    return None


def clean_amount(value):
    if not value:
        return None

    return float(value.replace(",", ""))


def extract_document_details(text, document_type):
    if document_type == "purchase_order":
        document_number = extract_field(
            r"PO Number\s+PO Date\s+Expected Delivery\s+Currency\s+([A-Z0-9-]+)",
            text
        )

        document_date = extract_field(
            r"PO Number\s+PO Date\s+Expected Delivery\s+Currency\s+[A-Z0-9-]+\s+(\d{2}-[A-Za-z]{3}-\d{4})",
            text
        )

        po_reference = document_number
        supplier_name = extract_next_line(text, "Supplier")
        buyer_name = extract_next_line(text, "Buyer")

        gstin_values = re.findall(
            r"GSTIN\s*[:\-]?\s*([0-9A-Z]{15})",
            text,
            re.IGNORECASE
        )

        buyer_gstin = gstin_values[0] if len(gstin_values) > 0 else None
        supplier_gstin = gstin_values[1] if len(gstin_values) > 1 else None

    else:
        document_number = extract_field(
            r"Invoice Number\s+Invoice Date\s+PO Reference\s+Currency\s+([A-Z0-9-]+)",
            text
        )

        document_date = extract_field(
            r"Invoice Number\s+Invoice Date\s+PO Reference\s+Currency\s+[A-Z0-9-]+\s+[A-Z0-9-]+\s+(\d{2}-[A-Za-z]{3}-\d{4})",
            text
        )

        po_reference = extract_field(
            r"PO Reference\s+Currency\s+[A-Z0-9-]+\s+[A-Z0-9-]+\s+([A-Z0-9-]+)",
            text
        )

        supplier_name = extract_next_line(text, "Seller")
        buyer_name = extract_next_line(text, "Bill To")

        gstin_values = re.findall(
            r"GSTIN\s*[:\-]?\s*([0-9A-Z]{15})",
            text,
            re.IGNORECASE
        )

        supplier_gstin = gstin_values[0] if len(gstin_values) > 0 else None
        buyer_gstin = gstin_values[1] if len(gstin_values) > 1 else None

    product_description = extract_field(
        r"Line Total\s+1\s+(.+?)\s+\d+\s+[₹I][\d,]+\.\d{2}",
        text
    )

    quantity = extract_field(
        r"Line Total\s+1\s+.*?\s+(\d+)\s+[₹I][\d,]+\.\d{2}",
        text
    )

    unit_price = extract_field(
        r"Line Total\s+1\s+.*?\s+\d+\s+[₹I]([\d,]+\.\d{2})",
        text
    )

    subtotal = extract_field(
        r"Subtotal\s+[₹I]([\d,]+\.\d{2})",
        text
    )

    gst = extract_field(
        r"GST\s*\(18%\)\s+[₹I]([\d,]+\.\d{2})",
        text
    )

    grand_total = extract_field(
        r"Grand Total\s+[₹I]([\d,]+\.\d{2})",
        text
    )

    return {
        "document_type": document_type,
        "document_number": document_number,
        "document_date": document_date,
        "po_reference": po_reference,
        "supplier_name": supplier_name,
        "buyer_name": buyer_name,
        "supplier_gstin": supplier_gstin,
        "buyer_gstin": buyer_gstin,
        "product_description": product_description,
        "quantity": int(quantity) if quantity else None,
        "unit_price": clean_amount(unit_price),
        "subtotal": clean_amount(subtotal),
        "gst": clean_amount(gst),
        "grand_total": clean_amount(grand_total),
        "supplier": supplier_name,
        "buyer": buyer_name,
        "product": product_description
    }


def compare_documents(po, invoice):
    fields = [
        ("Supplier Name", "supplier_name"),
        ("Buyer Name", "buyer_name"),
        ("Supplier GSTIN", "supplier_gstin"),
        ("Buyer GSTIN", "buyer_gstin"),
        ("Quantity", "quantity"),
        ("Unit Price", "unit_price"),
        ("Subtotal", "subtotal"),
        ("GST", "gst"),
        ("Grand Total", "grand_total")
    ]

    comparison = {}
    differences = []

    for label, field in fields:
        po_value = po[field]
        invoice_value = invoice[field]

        status = "MATCH" if po_value == invoice_value else "MISMATCH"

        comparison[field] = {
            "purchase_order": po_value,
            "invoice": invoice_value,
            "status": status
        }

        differences.append({
            "field": label,
            "po_value": po_value,
            "invoice_value": invoice_value,
            "status": status
        })

    difference = round(
        invoice["grand_total"] - po["grand_total"],
        2
    )

    overall_status = (
        "VERIFIED"
        if all(item["status"] == "MATCH" for item in comparison.values())
        else "DISCREPANCY_FOUND"
    )

    return {
        "comparison": comparison,
        "differences": differences,
        "grand_total_difference": difference,
        "overall_status": overall_status
    }


def find_duplicate_invoice(invoice_number, supplier_gstin):
    if not invoice_number or not supplier_gstin:
        return None

    connection = get_connection()

    records = connection.execute(
        """
        SELECT id, invoice_filename, verification_date, result_json
        FROM verification_history
        ORDER BY id DESC
        """
    ).fetchall()

    connection.close()

    current_number = str(invoice_number).strip().casefold()
    current_gstin = str(supplier_gstin).strip().casefold()

    for record in records:
        try:
            saved_result = json.loads(record["result_json"])
            saved_invoice = saved_result.get("invoice", {})

            saved_number = str(
                saved_invoice.get("document_number") or ""
            ).strip().casefold()

            saved_gstin = str(
                saved_invoice.get("supplier_gstin") or ""
            ).strip().casefold()

            if (
                saved_number == current_number
                and saved_gstin == current_gstin
            ):
                return {
                    "record_id": record["id"],
                    "invoice_filename": record["invoice_filename"],
                    "verification_date": record["verification_date"]
                }

        except (json.JSONDecodeError, TypeError):
            continue

    return None


def save_verification_history(
    po_filename,
    invoice_filename,
    result
):
    connection = get_connection()

    verification_date = datetime.now().isoformat(timespec="seconds")

    status = result["overall_status"]
    difference = result["verification_result"]["grand_total_difference"]

    cursor = connection.execute(
        """
        INSERT INTO verification_history (
            purchase_order_filename,
            invoice_filename,
            overall_status,
            difference_amount,
            verification_date,
            result_json
        )
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            po_filename,
            invoice_filename,
            status,
            difference,
            verification_date,
            json.dumps(result)
        )
    )

    record_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return record_id, verification_date


@app.get("/")
def home():
    return {
        "message": "Welcome to VeriDocs AI!",
        "status": "Backend is running successfully",
        "version": "4.1.0"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "project": "VeriDocs AI"
    }


@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a PDF file only."
        )

    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded PDF is empty."
        )

    extracted_text = extract_pdf_text(content)

    return {
        "filename": file.filename,
        "extracted_text": extracted_text,
        "message": "PDF uploaded and text extracted successfully!"
    }


@app.post("/compare-documents")
async def compare_documents_api(
    purchase_order: UploadFile = File(...),
    invoice: UploadFile = File(...)
):
    if not purchase_order.filename or not purchase_order.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Purchase Order must be a PDF."
        )

    if not invoice.filename or not invoice.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Invoice must be a PDF."
        )

    po_content = await purchase_order.read()
    invoice_content = await invoice.read()

    if not po_content or not invoice_content:
        raise HTTPException(
            status_code=400,
            detail="Both PDF files are required."
        )

    if len(po_content) > 10 * 1024 * 1024 or len(invoice_content) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail="Each PDF must be smaller than 10 MB."
        )

    po_text = extract_pdf_text(po_content)
    invoice_text = extract_pdf_text(invoice_content)

    po_details = extract_document_details(
        po_text,
        "purchase_order"
    )

    invoice_details = extract_document_details(
        invoice_text,
        "invoice"
    )

    required_fields = [
        "document_number",
        "po_reference",
        "supplier_name",
        "buyer_name",
        "supplier_gstin",
        "buyer_gstin",
        "quantity",
        "unit_price",
        "subtotal",
        "gst",
        "grand_total"
    ]

    if any(po_details[field] is None for field in required_fields):
        raise HTTPException(
            status_code=422,
            detail={
                "message": "Could not extract all required Purchase Order fields.",
                "extracted_details": po_details
            }
        )

    if any(invoice_details[field] is None for field in required_fields):
        raise HTTPException(
            status_code=422,
            detail={
                "message": "Could not extract all required Invoice fields.",
                "extracted_details": invoice_details
            }
        )

    if invoice_details["po_reference"] != po_details["document_number"]:
        raise HTTPException(
            status_code=422,
            detail="Invoice PO reference does not match Purchase Order number."
        )

    duplicate_record = find_duplicate_invoice(
        invoice_details["document_number"],
        invoice_details["supplier_gstin"]
    )

    if duplicate_record:
        return {
            "duplicate_invoice": True,
            "overall_status": "DUPLICATE_INVOICE",
            "message": (
                "Duplicate invoice detected! This invoice number "
                "from the same supplier has already been verified."
            ),
            "duplicate_record": duplicate_record,
            "invoice": invoice_details,
            "purchase_order": po_details
        }

    result = compare_documents(
        po_details,
        invoice_details
    )

    response_data = {
        "purchase_order": po_details,
        "invoice": invoice_details,
        "comparison": {
            "differences": result["differences"],
            "results": result["differences"],
            "overall_status": result["overall_status"],
            "grand_total_difference": result["grand_total_difference"]
        },
        "verification_result": result,
        "overall_status": result["overall_status"],
        "message": (
            "Document verification completed successfully."
            if result["overall_status"] == "VERIFIED"
            else "Discrepancies were identified. Please review the results."
        )
    }

    record_id, verification_date = save_verification_history(
        purchase_order.filename,
        invoice.filename,
        response_data
    )

    response_data["history_id"] = record_id
    response_data["verification_date"] = verification_date

    return response_data


@app.get("/history")
def get_verification_history():
    connection = get_connection()

    records = connection.execute(
        """
        SELECT
            id,
            purchase_order_filename,
            invoice_filename,
            overall_status,
            difference_amount,
            verification_date
        FROM verification_history
        ORDER BY id DESC
        """
    ).fetchall()

    connection.close()

    return {
        "total_records": len(records),
        "history": [dict(record) for record in records]
    }


@app.get("/history/{record_id}")
def get_verification_record(record_id: int):
    connection = get_connection()

    record = connection.execute(
        """
        SELECT *
        FROM verification_history
        WHERE id = ?
        """,
        (record_id,)
    ).fetchone()

    connection.close()

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Verification record not found."
        )

    result = dict(record)
    result["result"] = json.loads(result.pop("result_json"))

    return result


@app.get("/supplier-risk")
def get_supplier_risk():
    connection = get_connection()

    records = connection.execute(
        """
        SELECT result_json
        FROM verification_history
        ORDER BY id DESC
        """
    ).fetchall()

    connection.close()

    suppliers = {}

    for record in records:
        try:
            result = json.loads(record["result_json"])
            invoice = result.get("invoice", {})

            supplier_name = invoice.get("supplier_name")
            supplier_gstin = invoice.get("supplier_gstin")

            if not supplier_gstin:
                continue

            if supplier_gstin not in suppliers:
                suppliers[supplier_gstin] = {
                    "supplier_name": supplier_name,
                    "supplier_gstin": supplier_gstin,
                    "total_invoices": 0,
                    "verified_invoices": 0,
                    "discrepancy_invoices": 0
                }

            supplier = suppliers[supplier_gstin]
            supplier["total_invoices"] += 1

            status = result.get("overall_status")

            if status == "VERIFIED":
                supplier["verified_invoices"] += 1
            elif status == "DISCREPANCY_FOUND":
                supplier["discrepancy_invoices"] += 1

        except (json.JSONDecodeError, TypeError):
            continue

    supplier_reports = []

    for supplier in suppliers.values():
        total = supplier["total_invoices"]
        discrepancies = supplier["discrepancy_invoices"]

        risk_score = round((discrepancies / total) * 100)

        if risk_score >= 60:
            risk_level = "HIGH"
        elif risk_score >= 25:
            risk_level = "MEDIUM"
        else:
            risk_level = "LOW"

        supplier["risk_score"] = risk_score
        supplier["risk_level"] = risk_level
        supplier["discrepancy_rate"] = round(
            (discrepancies / total) * 100,
            2
        )

        supplier_reports.append(supplier)

    return {
        "total_suppliers": len(supplier_reports),
        "supplier_risk_reports": supplier_reports
    }
