# Accounting Structure Analysis

## Inspection Status

**Status: BLOCKED - the folder is an empty archive template, and no authoritative accounting source package or accompanying workbook is present.**

This analysis was prepared before implementation, as required. No Mrs. Dalel Elleuch ZIP, workbook, PDF, Word document, accounting chart, journal structure, or other accounting source material was found in the project workspace.

The existing source folder `Saudi_Invoice_Archive_2026/` is a directory template containing:

- `README.txt`: "2026 Saudi invoice archive folder template. Use the accompanying Excel workbook for file naming and invoice control."
- 13 accounting/archive category folders:
  - `00_ADMIN`
  - `01_PURCHASES`
  - `02_SALES`
  - `03_CREDIT_NOTES`
  - `04_BANK`
  - `05_CASH_EXPENSES`
  - `06_TAX_VAT`
  - `07_ZAKAT`
  - `08_FIXED_ASSETS`
  - `09_INVENTORY`
  - `10_PAYROLL`
  - `11_ACCOUNTING_EXPORTS`
  - `99_EXCEPTIONS`
- Monthly `2026` subfolders under categories where records are expected.

The referenced Excel workbook is not present, and no ZIP, PDF, Word, CSV, or XLS/XLSX source files exist anywhere in the folder.

The folder structure does not by itself provide chart-of-accounts codes, journal rules, VAT classifications, report formulas, or accounting classifications. It is only a suggested organization for future archived documents.

## Existing Project Architecture

- Frontend: React 19 with Vite
- UI: Tailwind CSS 4 and Lucide React
- State: Zustand
- Persistence: browser IndexedDB through `idb`
- Document processing: PDF.js, Tesseract OCR, optional Gemini extraction
- Current domain: invoice/document audit workspace
- Existing entities: projects/groups, team members, documents, file blobs
- Existing controls: upload, duplicate detection, manual review/verification, filtering, sorting, pagination, settings, backup/restore
- Authentication: none; team-member selection is not a security boundary
- Backend: none

The application is currently a client-only IndexedDB application. It is not a server-backed accounting system and does not provide cross-device or role-based authorization.

## Existing Invoice and Finance Logic

The following logic exists in application settings and invoice auditing code:

- Currency label
- VAT rate setting
- Rounding tolerance
- Saudi VAT-number length and regular-expression setting
- OCR language and extraction settings
- Invoice HT, VAT, and TTC totals
- VAT and TTC reconciliation
- Duplicate detection by SHA-256 hash or invoice/supplier/amount
- Accounting period derived from invoice date
- Group/project assignment
- Team-member attribution

These values are implementation settings or current UI behavior. They must not be represented as Mrs. Dalel Elleuch's authoritative chart of accounts or accounting classifications until the source package is provided and reviewed.

## Files Discovered

### Source/archive materials

- `Saudi_Invoice_Archive_2026/README.txt`
- `Saudi_Invoice_Archive_2026/*/2026/*` empty category/month directory structure

No accompanying Excel workbook or accounting source document was found.

### Existing accounting-related application files

- `src/constants/auditConstants.js`
- `src/engine/auditEngine.js`
- `src/engine/workspaceData.js`
- `src/store/useAppStore.js`
- `src/db/indexedDb.js`
- `src/pages/AuditWorkspacePage.jsx`
- `src/exports/pdfReport.js`
- `src/exports/backupExport.js`

## Structures Identified

No trainer chart of accounts or journal structure was available to inspect. The only identified structures are existing application entities:

- Projects/groups
- Team members
- Invoice/document records
- Original file blobs
- Duplicate and audit status classifications
- Accounting periods

## Account Codes and Classifications

No account codes, parent-child account hierarchy, debit/credit rules, journal definitions, customer/supplier ledgers, or financial statement classifications were found. They cannot be invented.

## Formulas and Calculation Rules

The existing invoice audit code calculates or validates:

- `expected VAT = HT * configured VAT rate`
- `effective VAT rate = VAT / HT`
- `computed TTC = HT + VAT`
- VAT and TTC differences using the configured rounding tolerance

These are existing application rules, not confirmed trainer accounting rules.

## Relationships

Existing relationships:

- A document belongs to one project/group.
- A document is attributed to one team member when selected.
- A document may contain an original file blob.
- Documents are grouped by accounting period and project.
- Duplicate relationships point to an earlier matching document.

No accounting relationships could be verified from trainer materials.

## Proposed Integration

Once the source package is available:

1. Preserve and isolate it as a reference source.
2. Extract and inventory every workbook, CSV, PDF, Word, and nested file.
3. Import only structures present in the source documents.
4. Map source fields to existing groups/projects and new accounting entities.
5. Add validated chart-of-accounts and journal models to persistence.
6. Add source-backed import review and conflict detection.
7. Integrate accounting views into the existing React dashboard.
8. Preserve the existing invoice audit functionality.

## Blockers and Required Confirmation

1. Mrs. Dalel Elleuch's ZIP or extracted accounting package is missing.
2. The Excel workbook referenced by `Saudi_Invoice_Archive_2026/README.txt` is missing.
3. The chart of accounts has not been provided or located.
4. Supported journals and journal coding have not been provided.
5. Debit/credit account mapping rules are unknown.
6. Customer and supplier account requirements are unknown.
7. VAT rates and VAT return rules must be confirmed from source documents.
8. Supported financial reports are unknown.
9. Server/database and authentication architecture requirements are unknown.
10. The 15% VAT setting is existing application configuration and is not confirmed as trainer-source logic.
