# APNA SCHOOL Management System — Complete Project & Database Reference

> **Edition:** Version 3.0 Crystal Glass Edition (Offline-First Realtime Edition) | **2026–2027**  
> **Developed by:** Mohamed Fazil Pasha, Manjunatha K, Rohan Bhushan  
> **Under the guidance of:** **Dr. Kavitha H** — Siddaganga Institute of Technology  

---

## Table of Contents

1. [Project Overview & Tech Stack](#1-project-overview--tech-stack)
2. [Complete File & Module Inventory](#2-complete-file--module-inventory)
3. [System Architecture](#3-system-architecture)
4. [Database Architecture (Full Deep-Dive)](#4-database-architecture-full-deep-dive)
   - [4.1 Dual-Tier Storage Overview](#41-dual-tier-storage-overview)
   - [4.2 IndexedDB Object Stores Catalog (All 23 Stores)](#42-indexeddb-object-stores-catalog-all-23-stores)
   - [4.3 Entity-Relationship Diagram (ERD)](#43-entity-relationship-diagram-erd)
   - [4.4 Supabase PostgreSQL Schema, RLS, Realtime & RPCs](#44-supabase-postgresql-schema-rls-realtime--rpcs)
   - [4.5 DB Wrapper API & Internal Helpers (`js/db.js`)](#45-db-wrapper-api--internal-helpers-jsdbjs)
   - [4.6 Schema Validation & Grading Engine (`js/schema.js`)](#46-schema-validation--grading-engine-jsschemajs)
   - [4.7 Audit Logging (`auditLog`)](#47-audit-logging-auditlog)
   - [4.8 Seed Data Blueprint & Demo Accounts (`js/seed.js`)](#48-seed-data-blueprint--demo-accounts-jsseedjs)
5. [End-to-End Application Flows](#5-end-to-end-application-flows)
   - [5.1 App Startup, Offline-First Sync & Realtime Flow](#51-app-startup-offline-first-sync--realtime-flow)
   - [5.2 Authentication, Login Auto-Seed & RBAC Flow](#52-authentication-login-auto-seed--rbac-flow)
   - [5.3 Global Reset & Multi-Device Epoch Flow](#53-global-reset--multi-device-epoch-flow)
   - [5.4 Academic & Operational Module Flows](#54-academic--operational-module-flows)
6. [Design System & UI Layer](#6-design-system--ui-layer)
7. [Deployment (GitHub Pages) & Local Running](#7-deployment-github-pages--local-running)
8. [Observed Technical Notes & Caveats](#8-observed-technical-notes--caveats)

---

## 1. Project Overview & Tech Stack

**APNA SCHOOL** is a zero-build, multi-role educational administration web platform built with vanilla HTML5, CSS3, and modular browser JavaScript. It combines a **Crystal Glass UI** with an **offline-first IndexedDB database** synchronized bi-directionally with **Supabase PostgreSQL + Realtime**.

| Layer | Technology / Implementation |
|---|---|
| **Frontend Markup** | 31 static HTML5 pages (public portal, login, 5 role dashboards, management & self-service views) |
| **Styling & Theme** | Custom CSS Design System (`css/tokens.css`, `css/styles.css`) with Light/Dark mode (`[data-theme="dark"]`) |
| **Client Logic** | Modular ES6+ scripts loaded globally via `window.*` (`DB`, `Sync`, `Auth`, `Schema`, `Seed`, `Utils`, `Subjects`, `Receipts`, `MarksCard`, `Exports`) |
| **Local Database** | Browser `IndexedDB` (`ApnaSchoolDB`, version `3`, 23 object stores) |
| **Cloud Backend & Realtime** | Supabase (`js/vendor/supabase.min.js` + `js/supabase-config.js`) — 21 JSONB tables + `sync_meta` + PostgreSQL RPCs + `supabase_realtime` |
| **Cross-Tab Sync** | `BroadcastChannel('apna_school_sync')` + `apna:sync-updated` / `apna:sync-status` custom DOM events |
| **Authentication & Security** | Role-Based Access Control (RBAC) in `js/auth.js`, Web Crypto API `SHA-256` password hashing, `sessionStorage` session (`apna_school_session`), HTML escaping (`Utils.escapeHtml`) |
| **Reporting & Exports** | Native Print/PDF templates (`MarksCard`, `Receipts`, `Exports.toPDF`), CSV & Excel XML (`Exports.toCSV`, `Exports.toExcel`), JSON full backup (`DB.exportAll`), `jsPDF` + `jspdf-autotable` in `developer-dashboard.html` |
| **CI/CD Hosting** | GitHub Actions workflow (`.github/workflows/static.yml`) deploying static root `.` to GitHub Pages on push to `main` |

---

## 2. Complete File & Module Inventory

### 2.1 JavaScript Modules (`js/`)

| File | Global Object / Purpose | Key Responsibilities |
|---|---|---|
| `js/vendor/supabase.min.js` | `window.supabase` | Bundled Supabase JS client SDK (offline-safe local vendor copy) |
| `js/supabase-config.js` | `window.SUPABASE_CONFIG` | Supabase project URL, public `anonKey`, and 21-entry `storeToTable` map |
| `js/sync.js` | `window.Sync` | Outbox queue (`_syncQueue`), batch RPC push (`sync_push_batch`), incremental pull (`pullChanges`), reset epoch sync (`reset_all_data`), Supabase Realtime listener, `BroadcastChannel`, floating `#apnaSyncBadge` |
| `js/db.js` | `window.DB` | IndexedDB v3 wrapper (`ApnaSchoolDB`), CRUD + audit logging + sync enqueueing, `_internal` bypass methods, `cascadeDelete`, `exportAll`/`importAll`, `generateId`, `generateReceiptNumber` |
| `js/auth.js` | `window.Auth` | `SHA-256` hashing via `crypto.subtle`, `login`, `logout`, `currentUser`, `requireAuth`, `requireRole`, `redirectToDashboard`, `createUser`, `updatePassword`, `deleteUser`, `getUsers` |
| `js/schema.js` | `window.Schema` | 12 declarative entity schemas, `validate()`, `applyDefaults()`, `calculateGrade()`, `calculateMarksStats()` |
| `js/seed.js` | `window.Seed` | Idempotent demo data seeding (`populateAll()`, `reset()`) wrapped in `Sync.runBatch()` |
| `js/utils.js` | `window.Utils` | Formatting (`formatDate`, `formatCurrency`), toast notifications (`showToast`), confirm modals (`confirm`), `escapeHtml`, `resolveStudentId`, `guard`, `confirmAndResetDatabase` |
| `js/subjects.js` | Page script (`subjects.html`) | Dynamic CRUD for `subjects`, `subjectAssignments`, `assessmentTypes`; auto-bootstraps default `academicYears`, `classes`, `sections` if empty |
| `js/receipts.js` | `window.Receipts` | Fee payment receipt creation (`createReceipt`), verification (`verifyReceipt`), cancellation & balance reversal (`cancelReceipt`), canvas barcode (`generateBarcode`), printable HTML receipt (`generate`, `print`) |
| `js/marks-card.js` | `window.MarksCard` | Aggregates student marks across assessments/subjects, computes grades via `Schema.calculateGrade`, generates deterministic canvas QR (`generateQRCode`), renders printable marks card |
| `js/exports.js` | `window.Exports` | Client-side exports: `toCSV`, `toExcel` (SpreadsheetML `.xls`), `toPDF` (print window), plus domain exporters (`exportStudents`, `exportFaculty`, `exportAttendance`, `exportMarks`, `exportFees`) |
| `js/admin.js` | `window.Admin` | Standalone admin statistics/aggregation helper (`loadStats`, `getTodayAttendanceRate`, `getFeesSummary`, `getClassWiseStats`, `getLowAttendanceStudents`, `getPendingFeesStudents`) |
| `js/student.js` | Global functions | Standalone student CRUD helper (`loadStudents`, `saveStudent`, `deleteStudent`, `filterStudents`, `exportToPDF`) |

### 2.2 HTML Pages (31 Files)

#### Public Pages (No Auth Required)
- `index.html` — School landing page, hero carousel, stats counters, role login shortcuts, and **Seed Demo Data** button.
- `about.html` — School overview, milestones, leadership team (`Dr. Sharma`, `Mrs. Gupta`, `Mr. Reddy`, `Ms. Nair`), and stats.
- `facilities.html`, `clubs.html`, `events.html`, `gallery.html` — Informational pages for campus facilities, student clubs, events, and filterable gallery.
- `contact.html` — Contact details, embedded Google Map (Tumakuru, Karnataka), and inquiry form.
- `login.html` — 5-role selector (`admin`, `faculty`, `student`, `parent`, `developer`), auto-sync & auto-seed on first visit, post-reset notice (`?reset=1`), and demo credential reference card.
- `verify-receipt.html` — Public fee receipt verification lookup by receipt number (`SCH/YYYY/NNNNNN`) using `Receipts.verifyReceipt()` and full receipt preview.

#### Role Dashboards & Management Pages
| Page | Allowed Roles (`Auth.requireRole`) | Primary IndexedDB Stores Used |
|---|---|---|
| `admin-dashboard.html` | `['admin', 'developer']` | `users`, `students`, `faculty`, `subjects`, `classes`, `attendance`, `fees` |
| `faculty-dashboard.html` | `'faculty'` | `faculty`, `students`, `subjects` |
| `student-dashboard.html` | `'student'` | `students`, `classes`, `attendance`, `marks`, `fees`, `circulars`, `timetable`, `subjects`, `subjectAssignments`, `assessmentTypes` |
| `parent-dashboard.html` | `'parent'` | `students`, `attendance`, `marks`, `fees`, `circulars` |
| `developer-dashboard.html` | `'developer'` | `users`, `students`, `classes`, all stores via `DB.getStats()`, `DB.exportAll()`, `Seed.populateAll()`, `Utils.confirmAndResetDatabase()`, jsPDF credential export |
| `students.html` | `['admin', 'developer']` | `students`, `classes`, `sections`, `users`, `fees`, `marks` (via `MarksCard`) |
| `faculty.html` | `['admin', 'developer']` | `faculty`, `subjects`, `users` |
| `subjects.html` | `['admin', 'faculty', 'developer']` (via `js/subjects.js`) | `academicYears`, `classes`, `sections`, `subjects`, `subjectAssignments`, `assessmentTypes`, `faculty` |
| `attendance.html` | `['admin', 'faculty', 'developer']` | `classes`, `sections`, `students`, `attendance` |
| `marks.html` | `['admin', 'faculty', 'developer']` | `classes`, `subjects`, `students`, `marks` |
| `fees.html` | `['admin', 'developer']` | `fees`, `students`, `classes`, `feeReceipts` (via `Receipts`) |
| `timetable.html` | `['admin', 'faculty', 'developer']` | `classes`, `subjects`, `faculty`, `timetable` |
| `circulars.html` | Authenticated (`Auth.requireAuth()` / role-aware UI) | `circulars` |
| `settings.html` | `'admin'` | `users`, `classes`, `settings`, plus full backup/restore/reset |
| `dev-docs.html` | `['admin', 'developer']` | `students` (architecture/docs page with live team & edition info) |

#### Student & Parent Self-Service Views
- `student-attendance.html` (`['student', 'parent']`) — Monthly calendar & attendance stats from `attendance`.
- `student-marks.html` (`['student', 'parent']`) — Subject-wise marks & grades from `marks`, `subjects`.
- `student-fees.html` (`['student', 'parent']`) — Fee summary & payment history from `fees`.
- `student-timetable.html` (`['student', 'parent']`) — Weekly schedule from `timetable`, `students`, `classes`, `subjects`.
- `student-messages.html` (Authenticated) — Targeted notices & circulars from `circulars`.

### 2.3 Stylesheets, Assets, Workflows & Supabase
- `css/tokens.css` — CSS custom properties (`:root` + `[data-theme="dark"]`).
- `css/styles.css` — Global components, glass panels, sidebar/navbar layouts, tables, modals, badges, toasts, animations.
- `images/` — `classroom.png`, `sports.png`, `activities.png`.
- `.github/workflows/static.yml` — GitHub Pages deploy workflow.
- `supabase/config.toml` — Local Supabase CLI configuration.
- `supabase/migrations/20261214000001_apna_school_sync.sql` — Remote PostgreSQL schema, RLS, Realtime, and RPC migration.

---

## 3. System Architecture

### 3.1 High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph UI["Presentation Layer (31 HTML5 Pages + Crystal Glass CSS)"]
        Pages["Dashboards & Modules<br/>(Admin, Faculty, Student, Parent, Dev, Public)"]
        Badge["#apnaSyncBadge<br/>(Realtime / Offline / Pending Indicator)"]
    end

    subgraph AuthLayer["Security & Session Layer"]
        Auth["js/auth.js (Auth)<br/>Web Crypto SHA-256 + RBAC"]
        Sess["sessionStorage<br/>('apna_school_session')"]
    end

    subgraph DomainLayer["Domain, Validation & Reporting Modules"]
        Schema["js/schema.js (Schema)"]
        Seed["js/seed.js (Seed)"]
        Biz["Subjects / Receipts / MarksCard / Exports / Utils"]
    end

    subgraph DataLayer["Offline-First Data & Sync Core"]
        DB["js/db.js (DB)<br/>ApnaSchoolDB (IndexedDB v3)"]
        Queue["_syncQueue & _syncMeta<br/>(Local Outbox + Epoch/Cursor)"]
        Sync["js/sync.js (Sync)<br/>Batch Flush, Pull, Conflict LWW"]
        BC["BroadcastChannel<br/>('apna_school_sync')"]
    end

    subgraph Cloud["Supabase Cloud Backend"]
        PG["PostgreSQL (21 JSONB Tables + sync_meta)"]
        RPC["RPCs: sync_push_batch() & reset_all_data()"]
        RT["Supabase Realtime (postgres_changes)"]
    end

    Pages --> Auth
    Auth <--> Sess
    Pages --> DomainLayer
    DomainLayer --> DB
    Pages --> DB
    DB --> Queue
    DB <--> Sync
    Queue <--> Sync
    Sync <--> BC
    Sync --> Badge
    Sync -->|"Push Outbox (Batch 150)"| RPC
    RPC --> PG
    PG -->|"Incremental Pull (Page 1000)"| Sync
    PG --> RT
    RT -->|"Live WebSocket Events"| Sync
```

### 3.2 Script Initialization Order
Every synced application page loads scripts in a strict dependency order:
1. `js/vendor/supabase.min.js` — Exposes `window.supabase`.
2. `js/supabase-config.js` — Defines `window.SUPABASE_CONFIG` (`url`, `anonKey`, `storeToTable`).
3. `js/sync.js` — Defines `window.Sync`.
4. `js/db.js` — Defines `window.DB` and registers `DOMContentLoaded` -> `DB.ready()`, which automatically calls `window.Sync.init()` once IndexedDB opens.
5. `js/auth.js`, `js/utils.js`, and optional domain scripts (`js/schema.js`, `js/seed.js`, `js/subjects.js`, `js/receipts.js`, `js/marks-card.js`, `js/exports.js`).

---

## 4. Database Architecture (Full Deep-Dive)

### 4.1 Dual-Tier Storage Overview

APNA SCHOOL uses an **Offline-First Local-Primary + Cloud-Replicated** database architecture:

- **Primary Runtime Store (Browser):** `IndexedDB` database named **`ApnaSchoolDB`**, schema **`version: 3`**. All UI reads (`get`, `getAll`, `getByIndex`, `query`, `count`) execute locally against IndexedDB for instant response even when completely offline.
- **Mutation Outbox & Metadata:** Every local write (`add`, `update`, `delete`, `clear`, `logAudit`) writes to IndexedDB first and synchronously/immediately enqueues a coalesced upsert or tombstone delete into **`_syncQueue`** (keyed by `${storeName}::${recordId}`).
- **Remote Cloud Database (Supabase):** Project `https://wvwfscusnwhqxywvmeet.supabase.co` hosts **21 mirrored PostgreSQL tables** plus **`public.sync_meta`**. All 21 domain tables store normalized metadata columns (`id`, `updated_at`, `deleted_at`) alongside a flexible **`data JSONB`** payload containing the full client record.
- **Conflict Resolution:** **Last-Write-Wins (LWW)** based on ISO-8601 `updatedAt` / `updated_at` timestamps, enforced both client-side in `Sync.applyRemoteRow()` and server-side in `public.sync_push_batch()`.

---

### 4.2 IndexedDB Object Stores Catalog (All 23 Stores)

`DB.stores` in `js/db.js` defines **21 application/system stores** and **2 internal sync stores** (`_syncQueue`, `_syncMeta`). All secondary indexes are created with `{ unique: false }`.

#### A. Core Authentication & System Stores

| Store Name | Supabase Table | `keyPath` | IndexedDB Indexes | Audit Trigger | Record Fields & Purpose |
|---|---|---|---|---|---|
| `users` | `users` | `id` | `username`, `role`, `linkedId` | Delete (if `userId`) | `id`, `username`, `passwordHash` (SHA-256 hex), `name`, `role` (`admin` \| `faculty` \| `student` \| `parent` \| `developer`), `linkedId` (links to `students.id` or `faculty.id`), `email`, `createdAt`, `updatedAt`, `createdBy` |
| `settings` | `settings` | `key` | *(none)* | Delete (if `userId`) | Key-value school config (`key`: `'schoolName'`, `'schoolAddress'`, `'schoolPhone'`, `'schoolEmail'`, `'academicYear'`, `'attendanceThreshold'`, `'passingMarks'`, `'principalName'`, `'systemVersion'`, `value`, `updatedAt`) |
| `auditLog` | `audit_log` | `id` | `action`, `userId`, `entityType`, `entityId`, `timestamp` | *(never self-audited)* | `id` (`audit_*`), `action` (`CREATE` \| `UPDATE` \| `DELETE`), `userId`, `entityType` (store name), `entityId`, `oldData` (JSON string or `null`), `newData` (JSON string or `null`), `timestamp`, `updatedAt`, `ipAddress` (`'client'`) |
| `pdfTemplates` | `pdf_templates` | `id` | `type`, `name` | Delete (if `userId`) | Reserved store for custom PDF export templates (`id`, `type`, `name`, template metadata) |

#### B. Academic Structure Stores

| Store Name | Supabase Table | `keyPath` | IndexedDB Indexes | Primary Fields & Relationships |
|---|---|---|---|---|
| `academicYears` | `academic_years` | `id` | `year`, `isCurrent` | `id` (e.g., `ay_2024`), `year` (`YYYY-YY`, e.g., `'2024-25'`), `name`, `startDate`, `endDate`, `isCurrent` (boolean) |
| `classes` | `classes` | `id` | `name`, `academicYearId` | `id` (e.g., `cls_8`, `cls_9`, `cls_10`), `name` (`'Class 10'`), `grade` (`1–12`), `academicYearId` -> `academicYears.id`, `capacity` (default `40`) |
| `sections` | `sections` | `id` | `name`, `classId` | `id` (e.g., `sec_10a`), `name` (`'A'`, `'B'`), `classId` -> `classes.id`, `classTeacherId` -> `faculty.id` (optional) |

#### C. People Stores

| Store Name | Supabase Table | `keyPath` | IndexedDB Indexes | Audit Trigger | Primary Fields & Relationships |
|---|---|---|---|---|---|
| `students` | `students` | `id` | `rollNo`, `classId`, `sectionId`, `name`, `academicYearId` | `CREATE`, `UPDATE`, `DELETE` | `id` (`stu_*`), `name`, `rollNo`, `classId` -> `classes.id`, `sectionId` -> `sections.id`, `academicYearId` -> `academicYears.id`, `dob`, `gender` (`Male` \| `Female` \| `Other`), `guardianName`, `guardianPhone`, `guardianEmail`, `address`, `bloodGroup`, `admissionDate`, `photoUrl`, `status` (`Active` \| `Inactive` \| `Transferred` \| `Graduated`) |
| `faculty` | `faculty` | `id` | `email`, `name`, `department` | `CREATE`, `UPDATE`, `DELETE` | `id` (`fac_*`), `name`, `email`, `username`, `phone`, `department`, `designation`, `qualification`, `joiningDate`, `subjects` (array), `assignedClasses` (array), `status` (`Active` \| `Inactive` \| `On Leave`) |

#### D. Curriculum, Assessments & Marks Stores

| Store Name | Supabase Table | `keyPath` | IndexedDB Indexes | Audit Trigger | Primary Fields & Relationships |
|---|---|---|---|---|---|
| `subjects` | `subjects` | `id` | `name`, `code`, `facultyId`, `classId` | Delete (if `userId`) | `id` (`sub_*`), `name`, `code`, `icon` (emoji), `description`, `credits`, `isElective` (boolean) |
| `subjectAssignments` | `subject_assignments` | `id` | `subjectId`, `facultyId`, `classId`, `sectionId`, `academicYearId` | Delete (if `userId`) | `id`, `subjectId` -> `subjects.id`, `facultyId` -> `faculty.id`, `classId` -> `classes.id`, `sectionId` -> `sections.id` (nullable = all sections), `academicYearId` -> `academicYears.id` |
| `assessmentTypes` | `assessment_types` | `id` | `name`, `subjectId`, `maxMarks` | Delete (if `userId`) | `id` (`asmt_*`), `name` (`Unit Test 1`, `Mid-Term`, `Unit Test 2`, `Final Exam`), `subjectId` -> `subjects.id`, `academicYearId` -> `academicYears.id`, `maxMarks`, `weightage` (`0–100`), `examDate`, `order` |
| `marks` | `marks` | `id` | `studentId`, `subjectId`, `assessmentId`, `academicYearId` | `CREATE`, `UPDATE`, `DELETE` | `id`, `studentId` -> `students.id`, `subjectId` -> `subjects.id`, `assessmentId` -> `assessmentTypes.id`, `academicYearId` -> `academicYears.id`, `marksObtained`, `maxMarks`, `grade`, `remarks`, `enteredBy`, `verifiedBy`, `isAbsent` |
| `marksHistory` | `marks_history` | `id` | `marksId`, `modifiedBy`, `modifiedAt` | Delete (if `userId`) | `id`, `marksId` -> `marks.id`, `modifiedBy`, `modifiedAt` (store defined for granular grade edit history) |

#### E. Attendance, Finance, Communication & Scheduling Stores

| Store Name | Supabase Table | `keyPath` | IndexedDB Indexes | Audit Trigger | Primary Fields & Relationships |
|---|---|---|---|---|---|
| `attendance` | `attendance` | `id` | `studentId`, `date`, `classId`, `sectionId` | Delete (if `userId`) | `id`, `studentId` -> `students.id`, `date` (`YYYY-MM-DD`), `status` (`present` \| `absent`), `classId` -> `classes.id`, `sectionId` -> `sections.id`, `markedBy`, `markedAt` |
| `feeStructure` | `fee_structure` | `id` | `classId`, `academicYearId`, `feeType` | Delete (if `userId`) | `id`, `classId` -> `classes.id`, `academicYearId` -> `academicYears.id`, `feeType` (`Tuition` \| `Transport` \| `Lab` \| `Library` \| `Sports` \| `Exam` \| `Other`), `amount`, `dueDate`, `description` |
| `fees` | `fees` | `id` | `studentId`, `status`, `dueDate`, `academicYearId` | `CREATE`, `UPDATE`, `DELETE` | `id` (`fee_${studentId}` or generated), `studentId` -> `students.id`, `academicYearId` -> `academicYears.id`, `totalAmount`, `paidAmount`, `balance`, `status` (`Paid` \| `Partial` \| `Pending`), `dueDate`, `lastPaymentDate`, `breakdown` (array), `payments` (array) |
| `feeReceipts` | `fee_receipts` | `id` | `receiptNumber`, `studentId`, `feeId`, `date`, `status` | `CREATE`, `DELETE` | `id`, `receiptNumber` (`SCH/YYYY/NNNNNN`), `studentId` -> `students.id`, `feeId` -> `fees.id`, `amount`, `paymentMode` (`Cash` \| `Cheque` \| `Online` \| `Card` \| `UPI`), `paymentDate`, `transactionId`, `status` (`Valid` \| `Cancelled` \| `Pending`), `remarks`, `collectedBy`, `verificationCode` (`VRF-...`), `cancelledBy`, `cancelledAt`, `cancelReason` |
| `circulars` | `circulars` | `id` | `type`, `priority`, `publishedAt`, `expiresAt`, `targetRoles` | Delete (if `userId`) | `id`, `title`, `content`, `type` (`Announcement` \| `Notice` \| `Event` \| `Holiday` \| `Exam` \| `Fee`), `priority` (`Low` \| `Normal` \| `High` \| `Urgent`), `targetRoles` (array, e.g., `['all']` or `['parent','student']`), `targetClasses` (array), `publishedAt`, `expiresAt`, `attachmentUrl`, `publishedBy` |
| `notifications` | `notifications` | `id` | `userId`, `type`, `isRead`, `createdAt` | Delete (if `userId`) | `id`, `userId` -> `users.id`, `type`, `isRead`, `createdAt` |
| `timetable` | `timetable` | `id` | `classId`, `sectionId`, `day`, `academicYearId` | Delete (if `userId`) | `id` (`tt_${classId}_${sectionId}_${day}`), `classId` -> `classes.id`, `sectionId` -> `sections.id`, `day` (`Monday`–`Saturday`), `academicYearId` -> `academicYears.id`, `periods` (array of `{ period, time, subjectId, topic }`) |

#### F. Internal Offline Sync Stores (Local-Only, Never Pushed to Supabase)

| Store Name | `keyPath` | Indexes | Purpose & Fields |
|---|---|---|---|
| `_syncQueue` | `id` | `storeName`, `recordId`, `updatedAt` | Outbox queue keyed as `${storeName}::${recordId}`. Fields: `id`, `storeName`, `table`, `recordId`, `op` (`'upsert'` \| `'delete'`), `data` (cloned payload or `{ id }` / `{ key }` tombstone), `updatedAt`, `deletedAt`, `queuedAt` |
| `_syncMeta` | `key` | *(none)* | Sync watermarks & flags: `lastPullAt` (ISO timestamp cursor), `resetEpoch` (numeric epoch synced from `sync_meta`), `pendingReset` (boolean queued when offline reset happens) |

---

### 4.3 Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    ACADEMIC_YEARS ||--o{ CLASSES : "scopes"
    ACADEMIC_YEARS ||--o{ STUDENTS : "enrolled_in"
    ACADEMIC_YEARS ||--o{ SUBJECT_ASSIGNMENTS : "year"
    ACADEMIC_YEARS ||--o{ ASSESSMENT_TYPES : "year"
    ACADEMIC_YEARS ||--o{ MARKS : "year"
    ACADEMIC_YEARS ||--o{ FEES : "year"
    ACADEMIC_YEARS ||--o{ FEE_STRUCTURE : "year"
    ACADEMIC_YEARS ||--o{ TIMETABLE : "year"

    CLASSES ||--o{ SECTIONS : "has"
    CLASSES ||--o{ STUDENTS : "contains"
    CLASSES ||--o{ SUBJECT_ASSIGNMENTS : "taught_in"
    CLASSES ||--o{ ATTENDANCE : "class"
    CLASSES ||--o{ FEE_STRUCTURE : "priced_for"
    CLASSES ||--o{ TIMETABLE : "scheduled_for"

    SECTIONS ||--o{ STUDENTS : "assigned_to"
    SECTIONS ||--o{ SUBJECT_ASSIGNMENTS : "section"
    SECTIONS ||--o{ ATTENDANCE : "section"
    SECTIONS ||--o{ TIMETABLE : "section"

    FACULTY ||--o{ SUBJECT_ASSIGNMENTS : "teaches"
    FACULTY ||--o| SECTIONS : "class_teacher"
    FACULTY ||--o| USERS : "linkedId"

    SUBJECTS ||--o{ SUBJECT_ASSIGNMENTS : "assigned"
    SUBJECTS ||--o{ ASSESSMENT_TYPES : "evaluated_by"
    SUBJECTS ||--o{ MARKS : "scored_in"

    ASSESSMENT_TYPES ||--o{ MARKS : "assessment"
    MARKS ||--o{ MARKS_HISTORY : "revisions"

    STUDENTS ||--o{ USERS : "linkedId (student & parent)"
    STUDENTS ||--o{ MARKS : "earns"
    STUDENTS ||--o{ ATTENDANCE : "recorded_for"
    STUDENTS ||--o{ FEES : "billed"
    STUDENTS ||--o{ FEE_RECEIPTS : "paid_by"

    FEES ||--o{ FEE_RECEIPTS : "settled_by"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ AUDIT_LOG : "actor"
```

---

### 4.4 Supabase PostgreSQL Schema, RLS, Realtime & RPCs

Defined in `supabase/migrations/20261214000001_apna_school_sync.sql`:

#### 1. Uniform Table Structure (All 21 Domain Tables)
Every table in `['users', 'academic_years', 'classes', 'sections', 'students', 'faculty', 'subjects', 'subject_assignments', 'assessment_types', 'marks', 'marks_history', 'attendance', 'fee_structure', 'fees', 'fee_receipts', 'circulars', 'notifications', 'timetable', 'settings', 'audit_log', 'pdf_templates']` has:
```sql
CREATE TABLE IF NOT EXISTS public.<table> (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);
```
- **Indexes per table:**
  - `idx_<table>_updated_at` on `(updated_at)` — speeds up incremental pulls (`gte('updated_at', since)`).
  - `idx_<table>_deleted_at` partial index on `(deleted_at) WHERE deleted_at IS NOT NULL` — speeds up tombstone queries.
- **Realtime & Replication:**
  - `ALTER TABLE public.<table> REPLICA IDENTITY FULL;` (includes full `old` and `new` row payloads for `DELETE` / `UPDATE` events).
  - Added to publication `supabase_realtime`.
- **Row Level Security (RLS):**
  - RLS enabled on all 21 tables with policy `"Allow anon all <table>"` (`FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)`).

#### 2. `public.sync_meta` Table
- Columns: `id TEXT PRIMARY KEY`, `reset_epoch BIGINT NOT NULL DEFAULT 0`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- Seeded with single row `id = 'global'`, `reset_epoch = 0`.
- RLS enabled with read policy `"Allow anon read sync_meta"` (`FOR SELECT TO anon, authenticated USING (true)`).
- Added to `supabase_realtime` with `REPLICA IDENTITY FULL`.

#### 3. Server-Side RPCs (`SECURITY DEFINER`)
1. **`public.sync_push_batch(items JSONB) RETURNS JSONB`**
   - Validates `items` is a JSON array and checks every `item->>'table'` against the explicit 21-table `allowed_tables` array (throws `Invalid sync table` otherwise).
   - Performs atomic upsert with Last-Write-Wins guard:
     ```sql
     INSERT INTO public.%I (id, data, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE
     SET data = EXCLUDED.data,
         updated_at = EXCLUDED.updated_at,
         deleted_at = EXCLUDED.deleted_at
     WHERE public.%I.updated_at <= EXCLUDED.updated_at;
     ```
   - Returns `{ "applied": <int>, "skipped": <int> }`. Granted to `anon, authenticated`.

2. **`public.reset_all_data() RETURNS BIGINT`**
   - Atomically executes `TRUNCATE TABLE` across all 21 domain tables.
   - Increments `public.sync_meta.reset_epoch = reset_epoch + 1` where `id = 'global'`.
   - Returns the new `reset_epoch` (`BIGINT`), triggering connected clients to clear local IndexedDB caches and redirect logged-in tabs to `login.html?reset=1`. Granted to `anon, authenticated`.

---

### 4.5 DB Wrapper API & Internal Helpers (`js/db.js`)

| Method | Behavior & Sync/Audit Side Effects |
|---|---|
| `DB.ready()` | Coalesces `indexedDB.open('ApnaSchoolDB', 3)` via `_readyPromise`. On `onupgradeneeded`, creates missing stores & non-unique indexes. On `onsuccess`, triggers `window.Sync.init()` once. |
| `DB.add(storeName, data, userId)` | Generates `id` (unless `settings`), sets `createdAt`, `updatedAt`, `createdBy`. Writes to IndexedDB. Logs `CREATE` audit if `userId` and store in `['students', 'faculty', 'marks', 'fees', 'feeReceipts']`. Enqueues `'upsert'` into `_syncQueue` (unless internal store). |
| `DB.get(storeName, id)` / `DB.getAll(storeName)` | Delegates to `_getInternal` / `_getAllInternal` (read-only IndexedDB transactions). |
| `DB.getByIndex(storeName, indexName, value)` | Uses `store.index(indexName).getAll(value)` for fast indexed lookups. |
| `DB.query(storeName, conditions)` | Fetches `getAll(storeName)` and filters in-memory by exact key match or array inclusion (`Array.isArray(value)`). |
| `DB.update(storeName, data, userId)` | Reads `oldData` if `userId` provided, sets `updatedAt` & `updatedBy`, calls `_putInternal`, logs `UPDATE` audit for `['students', 'faculty', 'marks', 'fees']`, enqueues `'upsert'` in `_syncQueue`. |
| `DB.delete(storeName, id, userId)` | Reads `oldData` if `userId` provided, calls `_deleteInternal`, logs `DELETE` audit (for any store if `oldData` existed), enqueues `'delete'` tombstone in `_syncQueue`. |
| `DB.cascadeDelete(storeName, id, relations, userId)` | Iterates `relations` (`{ store, foreignKey }`), deletes matching children via `getByIndex` + `delete`, then deletes parent. |
| `DB.clear(storeName)` | If non-internal store and `Sync` is present, snapshots existing IDs, clears store locally, and runs `Sync.runBatch()` to enqueue `'delete'` tombstones for every removed record. |
| `DB.clearAll({ remote = true })` | When `remote !== false` and `Sync` exists, invokes `Sync.resetRemoteAndLocal()`. Otherwise clears local data stores & `_syncQueue` only. |
| `DB.exportAll()` / `DB.importAll(data)` | Exports all 21 `dataStoreNames()` with `_exportedAt` and `_version`; imports inside `Sync.runBatch()` calling `DB.update()` per record. |
| `DB.generateId(prefix)` | `${prefix}_${Date.now().toString(36)}_${random6}` |
| `DB.generateReceiptNumber()` | Counts existing `feeReceipts` matching current `/YYYY/` and returns `SCH/YYYY/NNNNNN` (6-digit zero-padded). |
| `DB.getStats()` / `DB.count(storeName)` | Counts records across all 21 `dataStoreNames()` or a single store. |
| `DB.getCurrentAcademicYear()` | Returns `academicYears` record where `isCurrent === true`, falling back to `years[0]`. |
| `DB.validateReference(storeName, id)` | Boolean check whether `DB.get(storeName, id)` exists. |
| `DB._getInternal`, `_getAllInternal`, `_putInternal`, `_deleteInternal`, `_clearInternal`, `_countInternal` | Low-level IndexedDB primitives used by `Sync` to apply remote pulls/realtime updates without re-triggering `_syncQueue` (prevents infinite sync echo loops). |

---

### 4.6 Schema Validation & Grading Engine (`js/schema.js`)

`Schema` defines **12 entity schemas** with field types (`string`, `number`, `email`, `date`, `boolean`, `enum`, `array`), `required`, `minLength`, `maxLength`, `min`, `max`, `pattern`, `values`, and `defaults()` factories:
- `academicYear` (`year` regex `/^\d{4}-\d{2}$/`)
- `class` (`grade` `1..12`, default `capacity: 40`)
- `section` (default `name: 'A'`)
- `student` (`name` minLength 2, `gender` enum, `guardianPhone` regex `/^\+?[\d\s-]{10,}$/`, `status` enum default `'Active'`)
- `faculty` (default `designation: 'Teacher'`, `status: 'Active'`)
- `subject` (default `icon: '📚'`, `credits: 1`, `isElective: false`)
- `subjectAssignment`
- `assessmentType` (`maxMarks >= 1`, `weightage 0..100`)
- `marks` (`marksObtained >= 0`, default `isAbsent: false`)
- `feeStructure` (`feeType` enum: `Tuition`, `Transport`, `Lab`, `Library`, `Sports`, `Exam`, `Other`)
- `feeReceipt` (`paymentMode` enum: `Cash`, `Cheque`, `Online`, `Card`, `UPI`; `status` enum: `Valid`, `Cancelled`, `Pending`)
- `circular` (`type` enum: `Announcement`, `Notice`, `Event`, `Holiday`, `Exam`, `Fee`; `priority` enum: `Low`, `Normal`, `High`, `Urgent`)

**Grading Scale (`Schema.calculateGrade(percentage)`):**
- `≥ 90%`: `A+` (Outstanding) | `≥ 80%`: `A` (Excellent) | `≥ 70%`: `B+` (Very Good) | `≥ 60%`: `B` (Good) | `≥ 50%`: `C+` (Above Average) | `≥ 40%`: `C` (Average) | `≥ 33%`: `D` (Pass) | `< 33%`: `F` (Fail).

---

### 4.7 Audit Logging (`auditLog`)

`DB.logAudit(action, userId, entityType, entityId, oldData, newData)` creates an immutable-style snapshot entry storing serialized JSON (`oldData`, `newData`), `action` (`CREATE`, `UPDATE`, `DELETE`), actor `userId`, `timestamp`, and `updatedAt`. It writes via `_putInternal('auditLog', ...)` and enqueues `auditLog` to Supabase (`audit_log`). `DB.getAuditHistory(entityType, entityId)` returns entries sorted newest-first.

---

### 4.8 Seed Data Blueprint & Demo Accounts (`js/seed.js`)

`Seed.populateAll()` uses a singleton `_seedingPromise` lock, skips if `users > 0 && classes > 0`, supports upgrading `v1 -> v2` enterprise stores if `users > 0 && classes === 0`, and otherwise executes a full seed inside `Sync.runBatch()`:

| Store Seeded | Seeded Data Summary |
|---|---|
| `academicYears` | 2 records: `ay_2024` (`2024-25`, `isCurrent: true`), `ay_2023` (`2023-24`) |
| `classes` | 3 classes: `cls_8` (Class 8), `cls_9` (Class 9), `cls_10` (Class 10) |
| `sections` | 6 sections: `A` & `B` for Classes 8, 9, and 10 (`sec_8a`..`sec_10b`) |
| `subjects` | 9 subjects: Mathematics (`sub_math`), Science (`sub_science`), English (`sub_english`), Social Studies (`sub_social`), Hindi (`sub_hindi`), Computer Science (`sub_computer`, elective), Physics (`sub_physics`), Chemistry (`sub_chemistry`), Biology (`sub_biology`) |
| `assessmentTypes` | 36 records (4 per subject: `Unit Test 1` [25, 10%], `Mid-Term` [50, 30%], `Unit Test 2` [25, 10%], `Final Exam` [100, 50%]) |
| `users` | 3 base accounts (`admin`, `principal`, `dev`) + 15 student accounts + 15 parent accounts + 5 faculty accounts = **38 users total** |
| `students` | 15 students (`stu_001`–`stu_015`): 5 in Class 9A (`20249A001`–`005`), 5 in Class 10A (`202410A001`–`005`), 5 in Class 10B (`202410B001`–`005`) |
| `faculty` | 5 faculty (`fac_001`–`fac_005`): Rajesh Kumar, Priya Sharma, Suresh Reddy, Lakshmi Nair, Anil Gupta |
| `subjectAssignments` | 10 faculty-to-subject-to-class mappings across Classes 9 and 10 |
| `fees` & `feeReceipts` | 15 fee records (`fee_stu_001`–`fee_stu_015`, ₹24,500 total each; randomized Paid/Partial/Pending) + `Valid` `feeReceipts` for any fee with `paidAmount > 0` |
| `attendance` | Last 30 calendar days excluding weekends (~20–22 weekdays × 15 students, ~90% present rate) |
| `marks` | 540 records (15 students × 36 assessments, randomized 45%–95% of `maxMarks`) |
| `circulars` | 4 sample notices (`Exam`, `Holiday`, `Fee`, `Event`) |
| `timetable` | 18 records (3 class-sections × 6 days Monday–Saturday, 4 periods/day) |
| `settings` | 9 school configuration keys |

#### Demo Login Credentials (from `login.html` & `js/seed.js`)
| Role | Username | Password | `linkedId` |
|---|---|---|---|
| **Admin** | `admin` (or `principal`) | `admin123` (or `principal123`) | `null` |
| **Developer** | `dev` | `dev123` | `null` |
| **Faculty** | `rajesh_t` (also `priya_t`, `suresh_t`, `lakshmi_t`, `anil_t`) | `faculty123` | `fac_001`–`fac_005` |
| **Student** | `aarav_s` (also `${firstName}_s` for all 15 students) | `student123` | `stu_001`–`stu_015` |
| **Parent** | `sharma_p1` (also `${lastName}_p${1..15}`) | `parent123` | `stu_001`–`stu_015` |

---

## 5. End-to-End Application Flows

### 5.1 App Startup, Offline-First Sync & Realtime Flow

```mermaid
sequenceDiagram
    participant Page as HTML Page
    participant DB as DB (IndexedDB v3)
    participant Sync as Sync Engine
    participant SB as Supabase (RPC / Tables / Realtime)
    participant Tab as Other Tabs (BroadcastChannel)

    Page->>DB: DOMContentLoaded -> DB.ready()
    DB->>DB: Open ApnaSchoolDB v3 (create 23 stores if needed)
    DB->>Sync: Sync.init()
    Sync->>Tab: Subscribe BroadcastChannel('apna_school_sync')
    Sync->>Sync: Attach online/offline listeners & render #apnaSyncBadge
    alt Browser is Online
        Sync->>SB: connectRealtime() on channel 'apna-school-realtime'
        Sync->>SB: syncNow() -> processPendingReset()
        Sync->>SB: checkRemoteResetEpoch() (sync_meta.reset_epoch)
        Sync->>SB: flushQueue() -> rpc('sync_push_batch') in batches of 150
        Sync->>SB: pullChanges() (since lastPullAt - 30s, page size 1000)
        SB-->>Sync: Return remote rows
        Sync->>DB: _putInternal / _deleteInternal (bypass _syncQueue)
        Sync->>Page: Dispatch 'apna:sync-updated' & 'apna:sync-status'
    else Browser is Offline
        Sync->>Page: Status = 'offline', writes accumulate in _syncQueue
    end
    Note over Sync,SB: Background retryTimer flushes _syncQueue every 15s when online
```

**Conflict & Echo Protection Rules:**
- **Remote Echo Prevention:** Remote pulls and realtime `postgres_changes` events call `DB._putInternal` / `DB._deleteInternal`, never `DB.update` / `DB.delete`.
- **Pending Local Mutation Guard:** Before applying a remote row, `Sync.applyRemoteRow()` checks `_syncQueue` for `${storeName}::${recordId}`; if a newer local outbox mutation exists (`pending.updatedAt > remoteUpdatedMs`), the remote row is skipped until the local change flushes.
- **Clock-Skew Buffer:** Incremental pulls subtract 30 seconds (`30000 ms`) from `lastPullAt` so updates near the boundary are never missed.

---

### 5.2 Authentication, Login Auto-Seed & RBAC Flow

```mermaid
flowchart TD
    A["Open login.html"] --> B{"Already logged in?<br/>Auth.isLoggedIn()"}
    B -->|Yes| C["Auth.redirectToDashboard(user.role)"]
    B -->|No| D["ensureDemoData(): DB.ready() + Sync.syncNow()"]
    D --> E{"DB.count('users') === 0?"}
    E -->|Yes & ?reset=1| F["Show #resetNotice banner (await manual Seed click)"]
    E -->|Yes & normal| G["Auto-run Seed.populateAll()"]
    E -->|No| H["Ready for Login"]
    F --> H
    G --> H
    H --> I["Submit username + password + selectedRole"]
    I --> J["Auth.login(): SHA-256 via crypto.subtle.digest()"]
    J --> K{"Match in DB 'users'<br/>username + passwordHash + role?"}
    K -->|No| L["Display error banner"]
    K -->|Yes| M["Save JSON session in sessionStorage['apna_school_session']"]
    M --> C
```

- **Page Guarding:** Protected pages invoke `Auth.requireRole([...])` on load. If unauthenticated, redirects to `login.html`; if authenticated with an unauthorized role, redirects to that user's own dashboard (`admin-dashboard.html`, `faculty-dashboard.html`, `student-dashboard.html`, `parent-dashboard.html`, or `developer-dashboard.html`).
- **Student/Parent Scope Enforcement:** Self-service pages use `Utils.resolveStudentId(user)` so `student` logins are locked to `user.linkedId`, while `parent` / staff can resolve via `?id=` or `user.linkedId`.

---

### 5.3 Global Reset & Multi-Device Epoch Flow

1. Admin/Developer triggers `Utils.confirmAndResetDatabase()` (via `settings.html` or `developer-dashboard.html`).
2. `DB.clearAll({ remote: true })` calls `Sync.resetRemoteAndLocal()`, which clears all 21 local IndexedDB stores and `_syncQueue`.
3. **If online:** Calls `client.rpc('reset_all_data')`, truncates all 21 Supabase tables, increments `sync_meta.reset_epoch`, stores new `resetEpoch` locally, clears `lastPullAt`, broadcasts `{ type: 'reset' }` on `BroadcastChannel`, clears `sessionStorage`, and redirects to `login.html?reset=1`.
4. **If offline (or RPC fails):** Persists `{ key: 'pendingReset', value: true }` in `_syncMeta`; as soon as any online `syncNow()` or `flushQueue()` runs, `processPendingReset()` executes `reset_all_data()` remotely before pushing/pulling data.
5. **Other Devices:** Receive `sync_meta` Realtime `postgres_changes` or detect `remoteEpoch > localEpoch` during `checkRemoteResetEpoch()`, automatically wiping their local IndexedDB cache and redirecting logged-in users to `login.html?reset=1`.

---

### 5.4 Academic & Operational Module Flows

1. **Student Lifecycle (`students.html`):** Admin/Developer creates a student -> auto-provisions `student` (`rollNo` / `student123`) and `parent` (`p_<rollNo>` / `parent123`) accounts in `users`, plus default ₹24,500 `fees` record. Deleting cascades user accounts and fee records. Integrates directly with `MarksCard.generate()` / `print()` and `Exports.exportStudents()`.
2. **Faculty & Subject Assignment (`faculty.html`, `subjects.html`, `js/subjects.js`):** Faculty CRUD creates `faculty` records + `users` login (`faculty123`). `subjects.js` manages dynamic `subjects`, links faculty + class + section + academic year in `subjectAssignments`, and configures weighted `assessmentTypes` per subject.
3. **Attendance Flow (`attendance.html` -> `student-attendance.html`):** Faculty/Admin selects Class, Section, and Date -> loads enrolled `students` and existing `attendance` -> toggles Present/Absent (bulk tools: Mark All, Invert, Random) -> saves to `attendance`. Student/Parent pages visualize monthly calendars and percentages.
4. **Marks & Marks Card Flow (`marks.html`, `js/marks-card.js` -> `student-marks.html`):** Staff selects Class & Subject -> enters scores per assessment -> `Schema.calculateGrade()` assigns grade/status -> saves to `marks`. `MarksCard.generateMarksCardHTML()` aggregates all assessments per subject, generates a deterministic QR code on `<canvas>`, and opens a printable Marks Card with `MC-YYYY-XXXX-XXXX` verification code.
5. **Fee Collection & Public Receipt Verification (`fees.html`, `js/receipts.js` -> `verify-receipt.html`):** Admin/Developer records partial/full payment (`Cash`, `Cheque`, `Online`, `Card`, `UPI`) -> `Receipts.createReceipt()` generates `SCH/YYYY/NNNNNN` + `VRF-...` code, inserts into `feeReceipts`, updates `fees.paidAmount`, `fees.balance`, and `fees.status`. `Receipts.cancelReceipt()` marks receipt `Cancelled` and reverts `fees` balance. Anyone can verify a receipt number on `verify-receipt.html`.
6. **Timetable & Circulars (`timetable.html`, `circulars.html`):** Timetable manages per-class-section daily `periods` (`Monday`–`Saturday`). Circulars target specific `targetRoles` (`all`, `student`, `parent`, `faculty`, `admin`) and `priority` (`Low`–`Urgent`), displayed across dashboards and `student-messages.html`.
7. **Developer & Settings Tools (`developer-dashboard.html`, `settings.html`):** Backup JSON (`DB.exportAll()`), Restore JSON (`DB.importAll()`), Store Inspector (`viewStore`), Diagnostics (`runDiagnostics`), and PDF export of all seeded/created login credentials via `jsPDF` + `autoTable`.

---

## 6. Design System & UI Layer

- **`css/tokens.css`:** Defines the **Crystal Glass Theme v3.0** palette (`--color-royal-indigo: #5A3FFF`, `--color-aqua-glow: #4DE3FF`, `--color-soft-purple: #CFA7FF`, `--color-ice-blue: #EAF6FF`, `--color-midnight: #0A0F2C`), glass surfaces (`--glass-bg`, `--glass-blur: blur(20px)`), typography (`Poppins`, `Inter`, `Roboto Mono`), spacing scale, z-index scale, and `[data-theme="dark"]` overrides.
- **`css/styles.css`:** Implements animated floating-orb backgrounds (`.animated-bg`, `.floating-shapes`), glass cards (`.glass-panel`), responsive dashboard sidebar/top-nav layouts, modal dialogs, badges, toast animations, and mobile breakpoints.

---

## 7. Deployment (GitHub Pages) & Local Running

### 7.1 GitHub Actions Deployment (`.github/workflows/static.yml`)
- **Trigger:** `push` to `main` or manual `workflow_dispatch`.
- **Job:** `actions/checkout@v4` -> `actions/configure-pages@v5` -> `actions/upload-pages-artifact@v3` (`path: '.'`) -> `actions/deploy-pages@v4`.

### 7.2 Running Locally
Because `js/auth.js` uses `crypto.subtle.digest('SHA-256', ...)`, the app **must be served over `http://localhost` (or HTTPS)** rather than `file://`:
```powershell
python -m http.server 8000
```
Then open `http://localhost:8000/index.html` (or `http://localhost:8000/login.html`, which auto-pulls from Supabase or auto-seeds locally on an empty database).

---

## 8. Observed Technical Notes & Caveats

1. **Client-Side Security Boundaries:** `js/supabase-config.js` ships the public `anonKey` and `20261214000001_apna_school_sync.sql` configures open RLS policies (`USING (true) WITH CHECK (true)`) for `anon`/`authenticated`, while `js/auth.js` hashes passwords with unsalted `SHA-256` inside IndexedDB. This fits a static demo/educational deployment, whereas production multi-tenant deployment would require Supabase Auth + user-scoped RLS policies.
2. **Standalone vs Inline Page Modules:** `js/admin.js` and `js/student.js` are present in `js/`, while `admin-dashboard.html` and `students.html` currently execute inline page scripts instead of importing those two files.
3. **Synthetic Visual Barcodes/QR:** `Receipts.generateBarcode()` and `MarksCard.generateQRCode()` draw deterministic visual patterns on HTML5 `<canvas>` rather than encoding standard Code128/QR bitstreams.
4. **Academic Year Format Constraint:** `Schema.academicYear.fields.year` enforces `/^\d{4}-\d{2}$/` (e.g., `2024-25`), and `js/seed.js` / `js/subjects.js` / `js/marks-card.js` default to `'2024-25'`.
5. **Static Docs Text Drift:** `dev-docs.html` describes `db.js` as IndexedDB v2 in its static prose, whereas the live `js/db.js` implementation is **v3.0 Offline-First Realtime Edition** with Supabase sync.
