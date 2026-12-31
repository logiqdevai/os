# Employee Management System

> Linear: [LOG-107](https://linear.app/logiqdev/issue/LOG-107/employee-management-system) · Status: Backlog

> **Canonical for:** the Employee record and everything HR: employment details, compensation, skills, availability, leave, attendance, performance, employee documents, internal HR notes, directory, employee self-service, and **capacity and utilization** of the workforce.
>
> **Terminology (01 §80–81):** an **Employee** is an HR record. A **Member** is a User's access to the Organization. A contractor can be a Member without being an Employee. Identity, login, Teams, Departments and Branches belong to 01; this module links the Employee to the Member and owns employment data only.
>
> **Depends on:** [01](./01-users-organizations-permissions.md) (LOG-406) for Users, Members, Teams, Departments, Branches, branch business hours and holidays (01 §121–122), permissions and approval rights (01 §95) · [17 Documents](./17-documents-file-management.md) (LOG-407) for employee documents · [18 Time Tracking](./18-time-tracking.md) (LOG-408) for logged hours and utilization · [19 Calendar](./19-calendar.md) (LOG-409) for leave and availability projection · [14 Notifications](./14-notifications-activity-center.md) (LOG-403) · [20 Automation Engine](./20-automation-engine.md) (LOG-410) for leave and onboarding workflows · [06 Tasks](./06-task-management.md) (LOG-102) for onboarding tasks.
>
> **Consumed by:** 05 Projects (§50–52, §67 resources and capacity), 06 Tasks (workload), 09 Income & Expense (payroll expense records), 12 Messaging (§62 employee identity), 18 Time Tracking (cost rates, working hours).

Develop a comprehensive **Employee Management System (HR & Workforce Management)** that enables agencies to manage their employees, organizational structure, availability, project assignments, performance, and day-to-day HR operations from a single platform.

The module should provide managers and administrators with complete visibility into employee information, workload, availability, and project participation while simplifying administrative processes and improving resource planning.

---

<!-- schema-refs:start -->

## Data model (Prisma)

> Generated from [`api/prisma/schema.prisma`](../../api/prisma/schema.prisma) by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand.
> Before implementing API or app code for this module, read these models in the schema and reuse the existing
> tables, enums and services of the modules listed under "Reuses". Never redefine a table owned by another module.

**Platform tables to reuse, not rebuild:** `audit_events` (activity & change history, [01](./01-users-organizations-permissions.md)) · `custom_field_definitions` (custom fields, [02](./02-crm-sales-management.md)) · `taggings` (tags, [02](./02-crm-sales-management.md)) · `saved_views` (saved views, [02](./02-crm-sales-management.md)) · `crm_notes` (notes, polymorphic by entity type, [02](./02-crm-sales-management.md)) · `number_sequences` (document numbering, [03](./03-proposal-quotation-generator.md)) · `signature_requests` (e-signatures, [04](./04-contracts.md)) · `provider_webhook_events` (idempotent provider webhooks, [08](./08-financial-management-stripe-integration.md))

### Owned tables (43)

| Model | Table | Schema line | Purpose |
| -- | -- | -- | -- |
| **Settings** | | | |
| `EmployeeHrSettings` | `employee_hr_settings` | [L10659](../../api/prisma/schema.prisma#L10659) | 10 "Employee Self-Service", "Attendance & Working Hours", "Capacity & Workload", "Leave Management" — organization-wide HR configuration (one row per organiz… |
| **Employee** | | | |
| `Employee` | `employees` | [L10703](../../api/prisma/schema.prisma#L10703) | 10 "Employee Profiles", "Organization Structure", "Roles & Responsibilities", "Employee Availability", "Employee Directory" — the HR record, 1:1 with a Membe… |
| `EmployeeEmergencyContact` | `employee_emergency_contacts` | [L10836](../../api/prisma/schema.prisma#L10836) | 10 "Employee Profiles" — emergency contacts. |
| `EmployeePosition` | `employee_positions` | [L10860](../../api/prisma/schema.prisma#L10860) | 10 "Roles & Responsibilities", "Organization Structure" — effective-dated position history (title, department, branch, manager, seniority, employment type). … |
| **Compensation** | | | |
| `EmployeeCompensation` | `employee_compensations` | [L10894](../../api/prisma/schema.prisma#L10894) | 10 "Compensation" — effective-dated compensation record (01 §81 source of truth; 01 §60 field-level permission). cost_rate_hourly is consumed by 18 Time Trac… |
| `EmployeeCompensationComponent` | `employee_compensation_components` | [L10935](../../api/prisma/schema.prisma#L10935) | 10 "Compensation" — employer costs (social contributions, insurance, benefits), allowances and bonus / commission scheme lines. Either a fixed amount or a pe… |
| **Skills** | | | |
| `Skill` | `skills` | [L10962](../../api/prisma/schema.prisma#L10962) | 10 "Skills Management" — organization skill catalogue (technical skills, languages, frameworks, platforms, specializations). Searchable for project staffing. |
| `EmployeeSkill` | `employee_skills` | [L10990](../../api/prisma/schema.prisma#L10990) | 10 "Skills Management", "Roles & Responsibilities" — skill per employee with proficiency, experience and primary/secondary flag. |
| `EmployeeCertification` | `employee_certifications` | [L11015](../../api/prisma/schema.prisma#L11015) | 10 "Skills Management", "Employee Profiles" — certifications; the certificate file is a 17 Document. |
| `EmployeeTraining` | `employee_trainings` | [L11043](../../api/prisma/schema.prisma#L11043) | 10 "Skills Management" — professional training records. |
| `EmployeeLanguage` | `employee_languages` | [L11072](../../api/prisma/schema.prisma#L11072) | 10 "Employee Profiles" — spoken languages. |
| **Working hours & availability** | | | |
| `EmployeeWorkSchedule` | `employee_work_schedules` | [L11094](../../api/prisma/schema.prisma#L11094) | 10 "Attendance & Working Hours", "Capacity & Workload" — effective-dated working schedule (fixed, flexible or shift). Defines expected hours and therefore ca… |
| `EmployeeWorkScheduleDay` | `employee_work_schedule_days` | [L11117](../../api/prisma/schema.prisma#L11117) | 10 "Attendance & Working Hours" — one row per working weekday of a schedule. |
| `EmployeeAvailabilityEntry` | `employee_availability_entries` | [L11138](../../api/prisma/schema.prisma#L11138) | 10 "Employee Availability" — time-boxed availability states (remote day, training, business travel, busy, leave projection). Approved leave and holidays crea… |
| **Leave** | | | |
| `LeaveType` | `leave_types` | [L11167](../../api/prisma/schema.prisma#L11167) | 10 "Leave Management" — configurable leave types (vacation, sick, personal, maternity, paternity, unpaid, …). |
| `LeavePolicy` | `leave_policies` | [L11203](../../api/prisma/schema.prisma#L11203) | 10 "Leave Management" — entitlement and accrual rules for a leave type, optionally restricted to a branch (local law) or employment types. Assigned to employ… |
| `EmployeeLeavePolicy` | `employee_leave_policies` | [L11244](../../api/prisma/schema.prisma#L11244) | 10 "Leave Management" — explicit policy assignment per employee (overrides defaults). |
| `LeaveBalance` | `leave_balances` | [L11262](../../api/prisma/schema.prisma#L11262) | 10 "Leave Management" — balance per employee, leave type and balance period. available = entitled + accrued + carried_over + adjusted − used − pending. |
| `LeaveBalanceTransaction` | `leave_balance_transactions` | [L11293](../../api/prisma/schema.prisma#L11293) | 10 "Leave Management" — ledger of balance movements (accruals, usage, adjustments, carry-over, expiry). |
| `LeaveRequest` | `leave_requests` | [L11315](../../api/prisma/schema.prisma#L11315) | 10 "Leave Management" — a leave / time-off request with approval workflow (01 §95 approval right; 20 workflow), half-day support, conflict detection and cale… |
| `LeaveRequestDay` | `leave_request_days` | [L11374](../../api/prisma/schema.prisma#L11374) | 10 "Leave Management" — per-day breakdown of a request (half days, hours) for the leave calendar, team availability and capacity. |
| `LeaveRequestApproval` | `leave_request_approvals` | [L11389](../../api/prisma/schema.prisma#L11389) | 10 "Leave Management" — approval steps (manager, HR, custom chain from 20). |
| `CompanyHoliday` | `company_holidays` | [L11409](../../api/prisma/schema.prisma#L11409) | 10 "Leave Management" — organization-wide public and company holidays. Branch-specific holidays are BranchHoliday (01 §122); both reduce capacity and are pro… |
| **Attendance** | | | |
| `AttendanceRecord` | `attendance_records` | [L11434](../../api/prisma/schema.prisma#L11434) | 10 "Attendance & Working Hours" — one record per employee per calendar day aggregating clock sessions, breaks, overtime and lateness against the work schedul… |
| `AttendanceSession` | `attendance_sessions` | [L11473](../../api/prisma/schema.prisma#L11473) | 10 "Attendance & Working Hours" — a clock-in / clock-out pair; several per day are allowed. |
| `AttendanceBreak` | `attendance_breaks` | [L11496](../../api/prisma/schema.prisma#L11496) | 10 "Attendance & Working Hours" — breaks inside a session. |
| `AttendanceSummary` | `attendance_summaries` | [L11512](../../api/prisma/schema.prisma#L11512) | 10 "Attendance & Working Hours", "Dashboards & Reporting" — materialized weekly / monthly attendance summary per employee (recomputed by a scheduled job, 20). |
| **Capacity** | | | |
| `EmployeeCapacityPeriod` | `employee_capacity_periods` | [L11544](../../api/prisma/schema.prisma#L11544) | 10 "Capacity & Workload" — materialized capacity per employee and period: expected hours from the work schedule minus leave and holidays (owned here), with s… |
| **Performance** | | | |
| `PerformanceReviewCycle` | `performance_review_cycles` | [L11580](../../api/prisma/schema.prisma#L11580) | 10 "Performance Management" — a review cycle (e.g. "H1 2026") grouping reviews with a shared template. |
| `PerformanceReview` | `performance_reviews` | [L11606](../../api/prisma/schema.prisma#L11606) | 10 "Performance Management" — a performance review (self assessment + manager assessment + ratings). |
| `PerformanceGoal` | `performance_goals` | [L11664](../../api/prisma/schema.prisma#L11664) | 10 "Performance Management" — goals, objectives and key results (objective → key results via parent_goal_id), optionally tied to a review or a Project (05). |
| `PerformanceGoalUpdate` | `performance_goal_updates` | [L11711](../../api/prisma/schema.prisma#L11711) | 10 "Performance Management" — progress check-ins on a goal (ongoing tracking). |
| `PerformanceFeedback` | `performance_feedback` | [L11729](../../api/prisma/schema.prisma#L11729) | 10 "Performance Management" — manager feedback, employee (upward / self) feedback, peer feedback, performance notes, achievements and recognition history. Co… |
| `PerformanceImprovementPlan` | `performance_improvement_plans` | [L11766](../../api/prisma/schema.prisma#L11766) | 10 "Performance Management" — improvement plans (PIP) with check-ins and measurable items. |
| `PerformanceImprovementPlanItem` | `performance_improvement_plan_items` | [L11802](../../api/prisma/schema.prisma#L11802) | 10 "Performance Management" — measurable items of an improvement plan. |
| **Documents & notes** | | | |
| `EmployeeDocument` | `employee_documents` | [L11826](../../api/prisma/schema.prisma#L11826) | 10 "Employee Documents" — HR document index per employee (contracts, NDAs, IDs, signed agreements, HR forms). The file is a 17 Document (employee scope, 17 §… |
| `EmployeeHrNote` | `employee_hr_notes` | [L11874](../../api/prisma/schema.prisma#L11874) | 10 "Internal Notes" — private HR notes (performance observations, meeting notes, HR comments, warnings) with role-based visibility (01 §60). Kept separate fr… |
| **Self-service** | | | |
| `EmployeeProfileChangeRequest` | `employee_profile_change_requests` | [L11921](../../api/prisma/schema.prisma#L11921) | 10 "Employee Self-Service" — profile changes submitted by the employee that need HR approval (EmployeeHrSettings.profile_changes_require_approval). Direct ed… |
| `EmployeeEquipment` | `employee_equipment` | [L11965](../../api/prisma/schema.prisma#L11965) | 10 "Employee Profiles", "Roles & Responsibilities" — equipment and assets assigned to an employee (laptop, phone, access card). Open items (returned_on null)… |
| `PerformanceFeedbackRequest` | `performance_feedback_requests` | [L12014](../../api/prisma/schema.prisma#L12014) | 10 "Performance Management" — a request to a colleague for feedback about an employee (360 / peer feedback). The answer is a PerformanceFeedback row linked t… |
| `PerformanceCalibration` | `performance_calibrations` | [L12052](../../api/prisma/schema.prisma#L12052) | 10 "Performance Management" — a calibration adjustment of a review rating (cycle calibration session). The original rating is kept; the latest row per review… |
| `ProjectAllocationSkill` | `project_allocation_skills` | [L12075](../../api/prisma/schema.prisma#L12075) | 10 "Skills Management", "Project Assignments" — skills (and minimum proficiency) an open ProjectAllocation requires; drives the "Find people" staffing match … |
| `EmployeeImportJob` | `employee_import_jobs` | [L12105](../../api/prisma/schema.prisma#L12105) | 10 "Employee Directory" — a CSV / XLSX employee import (mapping, preview, per-row errors). Same shape as CrmImportJob (02) and TimeImportJob (18). |

**Owned enums (48):** `EmploymentStatus`, `EmploymentType`, `EmployeePayType`, `CompensationComponentKind`, `CompensationFrequency`, `EmployeeSeniorityLevel`, `EmployeePositionChangeReason`, `EmployeeWorkLocation`, `EmployeeAvailabilityStatus`, `EmployeeAvailabilitySource`, `EmployeeScheduleType`, `LeaveCategory`, `LeaveAccrualMethod`, `LeaveRequestStatus`, `LeaveDayPart`, `LeaveApprovalDecision`, `LeaveBalanceTransactionType`, `CompanyHolidayKind`, `AttendanceStatus`, `AttendanceSource`, `AttendanceBreakKind`, `EmployeePeriodType`, `EmployeeCapacityStatus`, `PerformanceReviewType`, `PerformanceReviewCycleStatus`, `PerformanceReviewStatus`, `PerformanceGoalKind`, `PerformanceGoalStatus`, `PerformanceFeedbackKind`, `PerformanceFeedbackVisibility`, `PerformanceImprovementPlanStatus`, `PerformanceImprovementItemStatus`, `SkillCategory`, `SkillProficiency`, `LanguageProficiency`, `EmployeeTrainingStatus`, `EmployeeDocumentCategory`, `EmployeeDocumentStatus`, `HrNoteCategory`, `HrNoteVisibility`, `HrNoteSeverity`, `EmployeeChangeRequestStatus`, `LeaveApproverStrategy`, `EmployeeEquipmentType`, `EmployeeEquipmentCondition`, `EmployeeTerminationKind`, `PerformanceFeedbackRequestStatus`, `EmployeeImportStatus`

### Reuses from other modules (foreign keys)

| Module | Model (table) | Referenced by |
| -- | -- | -- |
| [01](./01-users-organizations-permissions.md) | `Branch` (`branches`) | `Employee.primary_branch`, `EmployeePosition.branch`, `LeavePolicy.branch` |
| [01](./01-users-organizations-permissions.md) | `Membership` (`memberships`) | `Employee.membership`, `EmployeeHrNote.author`, `LeaveRequest.decided_by`, `LeaveRequestApproval.approver` +4 more |
| [01](./01-users-organizations-permissions.md) | `Organization` (`organizations`) | `AttendanceRecord.organization`, `AttendanceSummary.organization`, `CompanyHoliday.organization`, `Employee.organization` +21 more |
| [01](./01-users-organizations-permissions.md) | `Team` (`teams`) | `Employee.department`, `EmployeePosition.department` |
| [04](./04-contracts.md) | `Contract` (`contracts`) | `EmployeeDocument.contract` |
| [04](./04-contracts.md) | `SignatureRequest` (`signature_requests`) | `EmployeeDocument.signature_request` |
| [05](./05-project-management.md) | `Project` (`projects`) | `PerformanceFeedback.project`, `PerformanceGoal.project` |
| [05](./05-project-management.md) | `ProjectAllocation` (`project_allocations`) | `ProjectAllocationSkill.allocation` |

**Reused enums:** `RecordEntityType` ([02](./02-crm-sales-management.md))

### Referenced by other modules

- [01](./01-users-organizations-permissions.md): `Membership`, `Organization`

### Plain-id references from other modules

Columns in other modules that point at this module by plain string id or JSON (no Prisma relation). Keep them consistent when changing this module.

- `LedgerRecord.employee_id` ([09](./09-income-expense-management.md), [L9395](../../api/prisma/schema.prisma#L9395)) — 10 Employee — related employee (employee expenses, payroll); id only.
- `PayrollSchedule.employee_id` ([09](./09-income-expense-management.md), [L9762](../../api/prisma/schema.prisma#L9762)) — 10 Employee; id only.
- `PayrollEntry.employee_id` ([09](./09-income-expense-management.md), [L9809](../../api/prisma/schema.prisma#L9809)) — 10 Employee; id only.
- `ExpenseClaim.employee_id` ([09](./09-income-expense-management.md), [L10185](../../api/prisma/schema.prisma#L10185)) — 10 Employee profile of the claimant when one exists; id only. Approval books a payroll REIMBURSEMENT only for employees.
- `WikiChecklistRun.employee_id` ([15](./15-notion-business-docs.md), [L18298](../../api/prisma/schema.prisma#L18298)) — Employees (10) Employee record of the subject; id only.
- `Folder.employee_id` ([17](./17-documents-file-management.md), [L19205](../../api/prisma/schema.prisma#L19205)) — 10 Employee for EMPLOYEE scope (HR documents); id only.
- `Document.employee_id` ([17](./17-documents-file-management.md), [L19280](../../api/prisma/schema.prisma#L19280)) — 10 Employee for EMPLOYEE scope (HR documents); id only.
- `TimeTrackingSettings.attendance_prefill_enabled` ([18](./18-time-tracking.md), [L20154](../../api/prisma/schema.prisma#L20154)) — Attendance (10) pre-fills the daily total (18 §9).
- `TimeTrackingSettings.default_expected_hours_per_week` ([18](./18-time-tracking.md), [L20154](../../api/prisma/schema.prisma#L20154)) — Fallback expected hours per week when 10 Employees has no working-hours record.
- `BillingRate.source_compensation_id` ([18](./18-time-tracking.md), [L20293](../../api/prisma/schema.prisma#L20293)) — 10 Employee compensation record this COST rate was synced from; id only.
- `TimeEntry.employee_id` ([18](./18-time-tracking.md), [L20340](../../api/prisma/schema.prisma#L20340)) — 10 Employee record of the member at the time of logging; id only.
- `TimeEntry.attendance_record_id` ([18](./18-time-tracking.md), [L20340](../../api/prisma/schema.prisma#L20340)) — Attendance record (10) that pre-filled this entry; id only.
- `CalendarAvailabilitySchedule.honor_holidays` ([19](./19-calendar.md), [L21468](../../api/prisma/schema.prisma#L21468)) — Respect branch holidays (01 §122) and approved leave (10) on top of the rules.
- `AutomationApprovalPolicy.delegate_when_out_of_office` ([20](./20-automation-engine.md), [L22708](../../api/prisma/schema.prisma#L22708)) — Route to the next approver of the policy while one is on leave (10) or has an out-of-office event (19).

<!-- schema-refs:end -->

<!-- access-channels:start -->

## Access channels & permissions

> Generated by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand. Standard: [Product Specification §4a](../Product_Specification.md). Rules: `.cursor/rules/roles-and-permissions-in-every-feature.mdc`.

Every capability of this module is built for **all access channels at once**. Each channel goes through the central authorization service ([01 §136](./01-users-organizations-permissions.md)) and the same permission keys, so roles and permissions exist from the first commit and are never added later.

| Channel | Required for this module |
| -- | -- |
| UI | Routes, navigation, buttons and fields gated by permission key; no-access state for `403`/`404` |
| REST API | One endpoint per resource action with `@RequirePermission`, organization taken from the credential, lists filtered by branch/team/project scope |
| MCP | A tool `<module>_<resource>_<action>` per agent-useful action, a thin adapter over the same service and validation, listed only to callers holding the key; sensitive tools need human confirmation when an AI agent calls them |
| API key / service account | Explicit permission keys and scope, never a human's full access; usable on every endpoint and MCP tool of this module; audit actor `SERVICE_ACCOUNT` |
| Webhooks and automation | Events, triggers and actions registered with [20](./20-automation-engine.md); automation runs as a service account or membership with the same checks |

**Permission keys in the catalog today** (`api/prisma/seed/permission-catalog.ts`, 39 keys; `*` = sensitive):

| Resource key prefix | Actions |
| -- | -- |
| `employees.attendance` | read_own, read_all, record_own, manage* |
| `employees.availability` | manage |
| `employees.capacity` | read |
| `employees.compensation` | read*, manage* |
| `employees.directory` | read |
| `employees.documents` | read*, manage* |
| `employees.employees` | offboard*, import*, read, create, update, delete*, archive, export* |
| `employees.equipment` | read, manage |
| `employees.hr_notes` | read*, manage* |
| `employees.leave` | approve, read_own, read_all, request_own, manage_policies*, manage_balances* |
| `employees.performance` | read_own, read_all*, manage* |
| `employees.personal_data` | read*, manage* |
| `employees.profile` | update_own |
| `employees.settings` | manage* |
| `employees.skills` | read, manage |
| `employees.trash` | manage* |

Definition of done for each resource of this module: permission keys in the catalog and in the role templates, seed re-run, REST endpoint, MCP tool, service-account and API-key access verified, webhook events and automation triggers declared, audit events written, tests for allow / deny / wrong scope / wrong organization.

<!-- access-channels:end -->

## Employee Profiles

<!-- schema-section:start -->
> **Schema:** `Employee` ([employees](../../api/prisma/schema.prisma#L10703)): `rehire_eligible` · `EmployeeCertification` ([employee_certifications](../../api/prisma/schema.prisma#L11015)) · `EmployeeEmergencyContact` ([employee_emergency_contacts](../../api/prisma/schema.prisma#L10836)) · `EmployeeEquipment` ([employee_equipment](../../api/prisma/schema.prisma#L11965)) · `EmployeeLanguage` ([employee_languages](../../api/prisma/schema.prisma#L11072)) · enum `EmployeeEquipmentCondition` ([L11955](../../api/prisma/schema.prisma#L11955)) · enum `EmployeeEquipmentType` ([L11945](../../api/prisma/schema.prisma#L11945)) · enum `EmployeeImportStatus` ([L12095](../../api/prisma/schema.prisma#L12095)) · enum `EmployeeTerminationKind` ([L11993](../../api/prisma/schema.prisma#L11993)) · enum `EmploymentStatus` ([L10261](../../api/prisma/schema.prisma#L10261)) · enum `EmploymentType` ([L10271](../../api/prisma/schema.prisma#L10271)) · enum `LanguageProficiency` ([L10576](../../api/prisma/schema.prisma#L10576))
<!-- schema-section:end -->

Maintain a complete profile for every employee including:

* Personal information
* Employee ID
* Job title
* Department
* Employment status
* Employment type
* Hire date
* Contact information
* Emergency contacts
* Profile photo
* Skills
* Certifications
* Languages
* Areas of expertise
* Technical stack
* Resume/CV
* Documents
* Internal notes


> **Sensitive personal data, equipment and termination.** Identity, tax, bank, date of birth, gender, personal contact, address and emergency contacts are field-level: read with `employees.personal_data.read`, written with `employees.personal_data.manage` (both sensitive); the API omits the properties and lists them in `restricted_fields[]`, and revealing a masked value writes the audit event `EMPLOYEE_SENSITIVE_FIELD_READ`. `EmployeeEquipment` records assets handed to an employee (`asset_type`, `serial_number`, `assigned_on`, `expected_return_on`, `returned_on`, `condition`, handover `document_id`); read with `employees.equipment.read`, managed with `employees.equipment.manage`. Offboarding stores a typed `Employee.termination_kind` (`EmployeeTerminationKind`) and `rehire_eligible` next to the free-text `termination_reason`; the exit interview is an `EmployeeHrNote` with category `EXIT_INTERVIEW`; starting and completing offboarding needs `employees.employees.offboard`.
---

## Organization Structure

<!-- schema-section:start -->
> **Schema:** `Employee` ([employees](../../api/prisma/schema.prisma#L10703)) · `EmployeePosition` ([employee_positions](../../api/prisma/schema.prisma#L10860)) · enum `EmployeePositionChangeReason` ([L10319](../../api/prisma/schema.prisma#L10319))
<!-- schema-section:end -->

> Defined by → [01 Users, Organizations & Permissions](./01-users-organizations-permissions.md) §16–23 (Branches), §40–43 (Teams, Departments) · Linear LOG-406.

Teams, departments, branches and reporting lines are organization structure owned by 01. The Employee record references its primary branch, secondary branches, department, teams and manager (01 §35) and does not define them.

Employees should be easily searchable by team, department, branch, role, skills, or availability.

---

## Compensation

<!-- schema-section:start -->
> **Schema:** `EmployeeCompensation` ([employee_compensations](../../api/prisma/schema.prisma#L10894)) · `EmployeeCompensationComponent` ([employee_compensation_components](../../api/prisma/schema.prisma#L10935)) · enum `CompensationComponentKind` ([L10287](../../api/prisma/schema.prisma#L10287)) · enum `CompensationFrequency` ([L10298](../../api/prisma/schema.prisma#L10298)) · enum `EmployeePayType` ([L10279](../../api/prisma/schema.prisma#L10279)) · enum `EmploymentType` ([L10271](../../api/prisma/schema.prisma#L10271)) — other modules: `PayrollSchedule` ([payroll_schedules](../../api/prisma/schema.prisma#L9762)) ([09](./09-income-expense-management.md))
<!-- schema-section:end -->

Per 01 §81 the Employee Profile is the source of truth for compensation. This is sensitive, field-level permissioned data (01 §60).

Track:

* Employment type (full-time, part-time, contractor, intern)
* Pay type (monthly salary, hourly, daily, per project)
* Base compensation and currency
* Employer costs (social contributions, insurance, benefits)
* Bonus and commission schemes
* Effective-dated compensation history
* Cost rate for project costing (consumed by 18 Time Tracking)
* Billing rate default (consumed by 08 Finance and 18)

Payroll expense records (monthly payments, bonuses, reimbursements) are created in [09 Income & Expense](./09-income-expense-management.md) from this data. This module never records the expense itself.

---

## Roles & Responsibilities

<!-- schema-section:start -->
> **Schema:** `Employee` ([employees](../../api/prisma/schema.prisma#L10703)): `responsibilities`, `role` · `EmployeeEquipment` ([employee_equipment](../../api/prisma/schema.prisma#L11965)) · `EmployeePosition` ([employee_positions](../../api/prisma/schema.prisma#L10860)) · `EmployeeSkill` ([employee_skills](../../api/prisma/schema.prisma#L10990)): `is_primary` · enum `EmployeePositionChangeReason` ([L10319](../../api/prisma/schema.prisma#L10319)) · enum `EmployeeSeniorityLevel` ([L10306](../../api/prisma/schema.prisma#L10306))
<!-- schema-section:end -->

Track employee responsibilities including:

* Position
* Role
* Seniority level
* Areas of responsibility
* Primary skills
* Secondary skills
* Technical expertise
* Certifications
* Project roles

Support assigning employees to multiple teams and multiple projects simultaneously.

---

## Employee Availability

<!-- schema-section:start -->
> **Schema:** `Employee` ([employees](../../api/prisma/schema.prisma#L10703)) · `EmployeeAvailabilityEntry` ([employee_availability_entries](../../api/prisma/schema.prisma#L11138)) · enum `EmployeeAvailabilitySource` ([L10355](../../api/prisma/schema.prisma#L10355)) · enum `EmployeeAvailabilityStatus` ([L10341](../../api/prisma/schema.prisma#L10341))
<!-- schema-section:end -->

Provide real-time visibility into employee availability.

Track:

* Available
* Busy
* On leave
* Vacation
* Sick leave
* Public holiday
* Remote work
* Office attendance
* Training
* Business travel

Managers should always have an overview of workforce availability.

---

## Leave Management

<!-- schema-section:start -->
> **Schema:** `CompanyHoliday` ([company_holidays](../../api/prisma/schema.prisma#L11409)): `country_code` · `EmployeeHrSettings` ([employee_hr_settings](../../api/prisma/schema.prisma#L10659)) · `EmployeeLeavePolicy` ([employee_leave_policies](../../api/prisma/schema.prisma#L11244)) · `LeaveBalance` ([leave_balances](../../api/prisma/schema.prisma#L11262)) · `LeaveBalanceTransaction` ([leave_balance_transactions](../../api/prisma/schema.prisma#L11293)) · `LeavePolicy` ([leave_policies](../../api/prisma/schema.prisma#L11203)) · `LeaveRequest` ([leave_requests](../../api/prisma/schema.prisma#L11315)) · `LeaveRequestApproval` ([leave_request_approvals](../../api/prisma/schema.prisma#L11389)) · `LeaveRequestDay` ([leave_request_days](../../api/prisma/schema.prisma#L11374)) · `LeaveType` ([leave_types](../../api/prisma/schema.prisma#L11167)) · enum `CompanyHolidayKind` ([L10430](../../api/prisma/schema.prisma#L10430)) · enum `LeaveAccrualMethod` ([L10387](../../api/prisma/schema.prisma#L10387)) · enum `LeaveApprovalDecision` ([L10412](../../api/prisma/schema.prisma#L10412)) · enum `LeaveApproverStrategy` ([L10648](../../api/prisma/schema.prisma#L10648)) · enum `LeaveBalanceTransactionType` ([L10420](../../api/prisma/schema.prisma#L10420)) · enum `LeaveCategory` ([L10372](../../api/prisma/schema.prisma#L10372)) · enum `LeaveDayPart` ([L10405](../../api/prisma/schema.prisma#L10405)) · enum `LeaveRequestStatus` ([L10395](../../api/prisma/schema.prisma#L10395))
<!-- schema-section:end -->

Support complete leave management including:

* Vacation requests
* Sick leave
* Personal leave
* Maternity leave
* Paternity leave
* Unpaid leave
* Public holidays
* Company holidays
* Half-day leave
* Time off requests

Features should include:

* Leave approval workflow
* Leave balances
* Leave calendar
* Leave history
* Upcoming leave
* Team availability during leave
* Automatic notifications (14)
* Conflict detection

Leave approval is an approval permission (01 §95) and a workflow in 20 Automation Engine. Approved leave is projected onto 19 Calendar and reduces capacity.


> **Holiday import.** "Import public holidays" copies a country's public holidays from a static dataset shipped with the product (no external provider) into `CompanyHoliday` with kind PUBLIC and `country_code`; it needs `employees.leave.manage_policies`. HR settings (working time, attendance, capacity, self-service, directory) are managed with `employees.settings.manage`.
---

## Attendance & Working Hours

<!-- schema-section:start -->
> **Schema:** `AttendanceBreak` ([attendance_breaks](../../api/prisma/schema.prisma#L11496)) · `AttendanceRecord` ([attendance_records](../../api/prisma/schema.prisma#L11434)) · `AttendanceSession` ([attendance_sessions](../../api/prisma/schema.prisma#L11473)) · `AttendanceSummary` ([attendance_summaries](../../api/prisma/schema.prisma#L11512)) · `EmployeeHrSettings` ([employee_hr_settings](../../api/prisma/schema.prisma#L10659)): `attendance_required` · `EmployeeWorkSchedule` ([employee_work_schedules](../../api/prisma/schema.prisma#L11094)) · `EmployeeWorkScheduleDay` ([employee_work_schedule_days](../../api/prisma/schema.prisma#L11117)) · enum `AttendanceBreakKind` ([L10455](../../api/prisma/schema.prisma#L10455)) · enum `AttendanceSource` ([L10446](../../api/prisma/schema.prisma#L10446)) · enum `AttendanceStatus` ([L10436](../../api/prisma/schema.prisma#L10436)) · enum `EmployeePeriodType` ([L10461](../../api/prisma/schema.prisma#L10461)) · enum `EmployeeScheduleType` ([L10365](../../api/prisma/schema.prisma#L10365)) · enum `EmployeeWorkLocation` ([L10332](../../api/prisma/schema.prisma#L10332))
<!-- schema-section:end -->

Attendance (presence) is owned here. Work effort against projects and tasks is owned by [18 Time Tracking](./18-time-tracking.md); attendance may pre-fill the daily total but never replaces time entries.

Track employee attendance through:

* Working hours
* Clock-in
* Clock-out
* Breaks
* Overtime
* Flexible schedules
* Remote work
* Office attendance
* Attendance history
* Weekly summaries
* Monthly summaries

---

## Capacity & Workload

<!-- schema-section:start -->
> **Schema:** `EmployeeCapacityPeriod` ([employee_capacity_periods](../../api/prisma/schema.prisma#L11544)) · `EmployeeHrSettings` ([employee_hr_settings](../../api/prisma/schema.prisma#L10659)): `target_utilization_percent` · `EmployeeWorkSchedule` ([employee_work_schedules](../../api/prisma/schema.prisma#L11094)) · enum `EmployeeCapacityStatus` ([L10468](../../api/prisma/schema.prisma#L10468)) · enum `EmployeePeriodType` ([L10461](../../api/prisma/schema.prisma#L10461))
<!-- schema-section:end -->

Ownership split (05 §51): this module owns **availability and capacity** (working hours, leave, holidays, expected hours). [05 Projects](./05-project-management.md) owns **planned allocation**. [18 Time Tracking](./18-time-tracking.md) owns **actuals** and computes utilization. [06 Tasks](./06-task-management.md) owns the **task distribution** view.

Provide managers with capacity planning tools including:

* Assigned projects
* Assigned tasks
* Estimated workload
* Current capacity
* Utilization percentage
* Available capacity
* Overloaded employees
* Underutilized employees
* Task distribution
* Resource allocation
* Team capacity planning

Support visual workload dashboards across teams and projects.

---

## Project Assignments

<!-- schema-section:start -->
> **Schema:** `ProjectAllocationSkill` ([project_allocation_skills](../../api/prisma/schema.prisma#L12075))
<!-- schema-section:end -->

> Defined by → [05 Project Management](./05-project-management.md) §8–9 (project roles and membership), §51 (allocation) · Linear LOG-405.

Project membership, project roles, participation dates and allocation are owned by 05. This module shows, on the Employee profile, the employee's current and historical project assignments and allocation across projects, read from 05.

---

## Performance Management

<!-- schema-section:start -->
> **Schema:** `PerformanceCalibration` ([performance_calibrations](../../api/prisma/schema.prisma#L12052)) · `PerformanceFeedback` ([performance_feedback](../../api/prisma/schema.prisma#L11729)) · `PerformanceFeedbackRequest` ([performance_feedback_requests](../../api/prisma/schema.prisma#L12014)) · `PerformanceGoal` ([performance_goals](../../api/prisma/schema.prisma#L11664)) · `PerformanceGoalUpdate` ([performance_goal_updates](../../api/prisma/schema.prisma#L11711)) · `PerformanceImprovementPlan` ([performance_improvement_plans](../../api/prisma/schema.prisma#L11766)) · `PerformanceImprovementPlanItem` ([performance_improvement_plan_items](../../api/prisma/schema.prisma#L11802)) · `PerformanceReview` ([performance_reviews](../../api/prisma/schema.prisma#L11606)) · `PerformanceReviewCycle` ([performance_review_cycles](../../api/prisma/schema.prisma#L11580)) · enum `PerformanceFeedbackKind` ([L10523](../../api/prisma/schema.prisma#L10523)) · enum `PerformanceFeedbackRequestStatus` ([L12004](../../api/prisma/schema.prisma#L12004)) · enum `PerformanceFeedbackVisibility` ([L10533](../../api/prisma/schema.prisma#L10533)) · enum `PerformanceGoalKind` ([L10505](../../api/prisma/schema.prisma#L10505)) · enum `PerformanceGoalStatus` ([L10512](../../api/prisma/schema.prisma#L10512)) · enum `PerformanceImprovementItemStatus` ([L10549](../../api/prisma/schema.prisma#L10549)) · enum `PerformanceImprovementPlanStatus` ([L10540](../../api/prisma/schema.prisma#L10540)) · enum `PerformanceReviewCycleStatus` ([L10486](../../api/prisma/schema.prisma#L10486)) · enum `PerformanceReviewStatus` ([L10494](../../api/prisma/schema.prisma#L10494)) · enum `PerformanceReviewType` ([L10475](../../api/prisma/schema.prisma#L10475))
<!-- schema-section:end -->

Maintain employee performance records including:

* Performance reviews
* Goals
* Objectives
* Achievements
* Manager feedback
* Employee feedback
* Performance notes
* Improvement plans
* Recognition history

Support ongoing performance tracking instead of annual reviews only.


> **360 feedback requests and calibration.** Asking a colleague for feedback creates a `PerformanceFeedbackRequest` (`requested_from_membership_id`, `due_date`, optional `review_id` / `cycle_id`, `is_anonymous`) with `employees.performance.manage`; the requested person answers with `employees.performance.read_own`, which writes a `PerformanceFeedback` linked by `feedback_id` and sets the request to SUBMITTED (or DECLINED / EXPIRED / CANCELLED). A calibration session adjusts ratings with `PerformanceCalibration` rows (`original_rating`, `calibrated_rating`, `reason`); the original rating is kept and the latest row per review is written back to `PerformanceReview.overall_rating`.
---

## Skills Management

<!-- schema-section:start -->
> **Schema:** `EmployeeCertification` ([employee_certifications](../../api/prisma/schema.prisma#L11015)) · `EmployeeSkill` ([employee_skills](../../api/prisma/schema.prisma#L10990)) · `EmployeeTraining` ([employee_trainings](../../api/prisma/schema.prisma#L11043)) · `ProjectAllocationSkill` ([project_allocation_skills](../../api/prisma/schema.prisma#L12075)) · `Skill` ([skills](../../api/prisma/schema.prisma#L10962)) · enum `EmployeeTrainingStatus` ([L10585](../../api/prisma/schema.prisma#L10585)) · enum `SkillCategory` ([L10556](../../api/prisma/schema.prisma#L10556)) · enum `SkillProficiency` ([L10568](../../api/prisma/schema.prisma#L10568))
<!-- schema-section:end -->

Track employee capabilities including:

* Technical skills
* Programming languages
* Frameworks
* Platforms
* Certifications
* Professional training
* Experience level
* Skill proficiency
* Areas of specialization

Support searching employees by skill to assist with project staffing.


> **Required skills per allocation.** An open `ProjectAllocation` (05) can carry `ProjectAllocationSkill` rows (`skill_id`, `min_proficiency`, `is_required`); "Find people" matches them against `EmployeeSkill`, availability and capacity. The rows are written by whoever manages the project allocation (05) and read by 10 with `employees.skills.read`.
---

## Employee Documents

<!-- schema-section:start -->
> **Schema:** `EmployeeDocument` ([employee_documents](../../api/prisma/schema.prisma#L11826)) · enum `EmployeeDocumentCategory` ([L10593](../../api/prisma/schema.prisma#L10593)) · enum `EmployeeDocumentStatus` ([L10605](../../api/prisma/schema.prisma#L10605))
<!-- schema-section:end -->

> Storage defined by → [17 Documents & File Management](./17-documents-file-management.md) (employee scope, 17 §3) · Linear LOG-407. Employment and contractor agreements may also be Contracts (04).

Maintain secure employee documentation including:

* Employment contracts
* NDAs
* Certifications
* Identification documents
* Signed agreements
* HR forms
* Uploaded files

---

## Internal Notes

<!-- schema-section:start -->
> **Schema:** `EmployeeHrNote` ([employee_hr_notes](../../api/prisma/schema.prisma#L11874)) · enum `HrNoteCategory` ([L10615](../../api/prisma/schema.prisma#L10615)) · enum `HrNoteSeverity` ([L10632](../../api/prisma/schema.prisma#L10632)) · enum `HrNoteVisibility` ([L10625](../../api/prisma/schema.prisma#L10625))
<!-- schema-section:end -->

Allow managers and HR personnel to maintain private employee notes including:

* Performance observations
* Meeting notes
* HR comments
* Warnings

Visibility should be controlled through role-based permissions.

---

## Employee Directory

<!-- schema-section:start -->
> **Schema:** `Employee` ([employees](../../api/prisma/schema.prisma#L10703)): `directory_visible` · `EmployeeHrSettings` ([employee_hr_settings](../../api/prisma/schema.prisma#L10659)): `directory_visible_fields` · `EmployeeImportJob` ([employee_import_jobs](../../api/prisma/schema.prisma#L12105)) · enum `EmployeeImportStatus` ([L12095](../../api/prisma/schema.prisma#L12095))
<!-- schema-section:end -->

Provide a searchable company directory including:

* Profile photos
* Contact information
* Department
* Team
* Position
* Skills
* Current availability
* Active projects


> **Bulk import.** Importing employees from CSV / XLSX is an `EmployeeImportJob` (`status` PENDING, VALIDATING, PREVIEW, IMPORTING, COMPLETED, FAILED; `mapping`, row counters, `errors`, `error_report_document_id`) and needs `employees.employees.import`; imported identity and bank columns additionally need `employees.personal_data.manage`.
---

## Notifications

<!-- schema-section:start -->
> **Schema:** `EmployeeHrSettings` ([employee_hr_settings](../../api/prisma/schema.prisma#L10659)): `notify_birthdays`
<!-- schema-section:end -->

> Engine defined by → [14 Notifications & Activity Center](./14-notifications-activity-center.md) · Linear LOG-403. This module only emits events.

Events emitted:

* Leave approvals
* Leave requests
* Project assignments
* Task assignments
* Upcoming holidays
* Performance reviews
* Document requests
* Company announcements
* Team updates
* Employee anniversaries
* Birthdays

Channels and preferences are configured in 14.

---

## Dashboards & Reporting

<!-- schema-section:start -->
> **Schema:** `AttendanceSummary` ([attendance_summaries](../../api/prisma/schema.prisma#L11512))
<!-- schema-section:end -->

Provide HR and management dashboards displaying:

* Total employees
* Employees by department
* Team sizes
* Employee availability
* Vacation calendar
* Leave balances
* Attendance summaries
* Resource utilization
* Project allocation
* Workload distribution
* Employee growth
* Performance overview

Support exporting reports in:

* PDF
* Excel
* CSV

---

## Employee Self-Service

<!-- schema-section:start -->
> **Schema:** `EmployeeHrSettings` ([employee_hr_settings](../../api/prisma/schema.prisma#L10659)): `self_service_editable_fields` · `EmployeeProfileChangeRequest` ([employee_profile_change_requests](../../api/prisma/schema.prisma#L11921)) · enum `EmployeeChangeRequestStatus` ([L10640](../../api/prisma/schema.prisma#L10640))
<!-- schema-section:end -->

Allow employees to manage their own information through a self-service portal.

Employees should be able to:

* Update profile information
* View assigned projects
* View assigned tasks
* View workload
* Request vacation
* Request leave
* View leave balances
* Access HR documents
* Download employment documents
* View company announcements
* Update notification preferences

---

## Recruitment and hiring (see 22)

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Hiring lives in [22 Recruitment](./22-recruitment.md) (planned): job posts, application forms with CVs, AI screening that proposes the best candidates, interviews and offers. A hired candidate becomes an **Employee** here through the hire wizard (22 §7):
* Employment, contact, skills, languages, certifications and the CV (`resume_document_id`) are pre-filled.
* Sensitive identity, tax and bank data is not taken from the CV; it is collected through self-service.
* The candidate is optionally invited as a Member (01).

## AI Workforce Assistant

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Integrate AI throughout the Employee Management System to assist managers and administrators.

AI should be capable of:

* Summarizing employee workload
* Identifying overloaded team members
* Recommending project assignments based on skills and availability
* Detecting resource shortages
* Suggesting workload balancing
* Generating performance summaries
* Creating employee reports
* Answering HR-related questions
* Assisting with workforce planning
* Generating management summaries
* Providing insights into team productivity and resource utilization

The Employee Management System should function as a complete workforce management solution, providing agencies with centralized employee information, resource planning, leave management, performance tracking, and AI-powered workforce insights while integrating seamlessly with project management and operational workflows.
