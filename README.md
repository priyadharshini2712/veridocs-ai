# VeriDocs AI

### Intelligent Business Document Verification Platform

VeriDocs AI is a web-based application that simplifies business document verification by comparing Purchase Orders and Invoices. It extracts important information, identifies inconsistencies, detects duplicate invoices, and maintains verification records to support accurate document processing.

## Features

- **PDF Document Processing:** Upload Purchase Orders and Invoices for verification.
- **Data Extraction:** Extract important information such as document numbers, supplier details, quantities, prices, GST, and totals.
- **Automated Comparison:** Compare extracted information between Purchase Orders and Invoices.
- **Discrepancy Detection:** Identify mismatches in document details and financial values.
- **Duplicate Invoice Detection:** Identify previously verified invoices using invoice numbers and supplier GSTIN.
- **Verification History:** Maintain and review previous verification records.
- **Detailed Verification Results:** View extracted information and field-by-field comparison results.
- **Supplier Risk Analysis:** Evaluate supplier discrepancy history using a risk scoring mechanism.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Python, FastAPI |
| PDF Processing | PyMuPDF |
| Database | SQLite |
| API Documentation | Swagger UI |

## Application Workflow

1. Upload a Purchase Order PDF and an Invoice PDF.
2. Extract relevant information from both documents.
3. Compare document fields and financial values.
4. Identify discrepancies and duplicate invoices.
5. Generate verification results.
6. Save verification records for future reference.
7. Review supplier risk information.

## Project Structure

```text
veridocs-ai/
├── backend/
│   └── main.py
├── index.html
├── style.css
├── script.js
├── requirements.txt
├── .gitignore
└── README.md
```

## Getting Started

### Prerequisites

- Python 3.11 or later
- Visual Studio Code
- Live Server extension

### Installation

**1. Clone the repository**

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd veridocs-ai
```

**2. Create a virtual environment**

```bash
cd backend
python -m venv venv
```

**3. Activate the virtual environment**

Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

**4. Install dependencies**

```powershell
pip install -r ../requirements.txt
```

**5. Start the backend server**

```powershell
uvicorn main:app --reload
```

The backend will be available at:

`http://127.0.0.1:8000`

### API Documentation

FastAPI provides interactive API documentation through Swagger UI.

`http://127.0.0.1:8000/docs`

### Run the Frontend

Open the project folder in Visual Studio Code and launch `index.html` using the Live Server extension.

## Verification Logic

The application compares extracted Purchase Order and Invoice information to identify matching fields and discrepancies.

Supplier risk scores are calculated from historical invoice verification results:

- **Low Risk:** Discrepancy score below 25%.
- **Medium Risk:** Discrepancy score from 25% to below 60%.
- **High Risk:** Discrepancy score of 60% or above.

These scores are historical discrepancy indicators and do not independently establish fraudulent activity.

## Development Status

**Version 1.0 – Core MVP**

The core document verification workflow, duplicate invoice detection, verification history, and supplier risk analysis have been implemented.

AI-assisted document extraction, deployment, and additional enhancements are planned for future releases.

## Future Improvements

- AI-assisted document information extraction
- Extraction confidence scoring
- User authentication and access management
- Advanced reporting and analytics
- Cloud deployment

## Project Goal

To make business document verification more efficient, consistent, and reliable by reducing manual comparison efforts and highlighting important discrepancies.

---

**VeriDocs AI – Intelligent Business Document Verification.**