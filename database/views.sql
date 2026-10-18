-- ============================================================================
-- ویوهای تایپ‌دارِ vw_* — خودکار از scripts/generate-sql.js ساخته شده؛ دستی ویرایش نکنید.
-- هر ویو نمای رابطه‌ایِ زنده‌ی یک جدولِ سندمحور است (MariaDB >= 10.5).
-- ============================================================================
SET NAMES utf8mb4;

CREATE OR REPLACE VIEW `vw_Users` AS
SELECT
  JSON_VALUE(`Data`, '$.UserID') AS `UserID`,
  JSON_VALUE(`Data`, '$.Username') AS `Username`,
  JSON_VALUE(`Data`, '$.PasswordHash') AS `PasswordHash`,
  JSON_VALUE(`Data`, '$.Salt') AS `Salt`,
  JSON_VALUE(`Data`, '$.Role') AS `Role`,
  JSON_VALUE(`Data`, '$.FullName') AS `FullName`,
  NULLIF(JSON_VALUE(`Data`, '$.LinkedID'), '') AS `LinkedID`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.LastLogin') AS `LastLogin`,
  JSON_VALUE(`Data`, '$.ProfileImageUrl') AS `ProfileImageUrl`,
  JSON_VALUE(`Data`, '$.FailedLoginCount') AS `FailedLoginCount`,
  JSON_VALUE(`Data`, '$.LockedUntil') AS `LockedUntil`,
  JSON_VALUE(`Data`, '$.MustChangePassword') AS `MustChangePassword`,
  JSON_VALUE(`Data`, '$.ProfilePhotoSource') AS `ProfilePhotoSource`,
  JSON_VALUE(`Data`, '$.ChildPhotoFromParent') AS `ChildPhotoFromParent`
FROM `Users`;

CREATE OR REPLACE VIEW `vw_Classes` AS
SELECT
  JSON_VALUE(`Data`, '$.ClassID') AS `ClassID`,
  JSON_VALUE(`Data`, '$.ClassName') AS `ClassName`,
  JSON_VALUE(`Data`, '$.Capacity') AS `Capacity`,
  NULLIF(JSON_VALUE(`Data`, '$.TeacherID'), '') AS `TeacherID`
FROM `Classes`;

CREATE OR REPLACE VIEW `vw_Teachers` AS
SELECT
  JSON_VALUE(`Data`, '$.TeacherID') AS `TeacherID`,
  JSON_VALUE(`Data`, '$.FullName') AS `FullName`,
  JSON_VALUE(`Data`, '$.Phone') AS `Phone`,
  NULLIF(JSON_VALUE(`Data`, '$.ClassID'), '') AS `ClassID`,
  JSON_VALUE(`Data`, '$.Specialty') AS `Specialty`,
  CASE WHEN JSON_VALUE(`Data`, '$.HireDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.HireDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `HireDate`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  NULLIF(JSON_VALUE(`Data`, '$.NationalID'), '') AS `NationalID`,
  JSON_VALUE(`Data`, '$.ImageUrl') AS `ImageUrl`,
  JSON_VALUE(`Data`, '$.HireDateJ') AS `HireDateJ`
FROM `Teachers`;

CREATE OR REPLACE VIEW `vw_Students` AS
SELECT
  JSON_VALUE(`Data`, '$.StudentID') AS `StudentID`,
  JSON_VALUE(`Data`, '$.FullName') AS `FullName`,
  CASE WHEN JSON_VALUE(`Data`, '$.BirthDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.BirthDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `BirthDate`,
  NULLIF(JSON_VALUE(`Data`, '$.ClassID'), '') AS `ClassID`,
  NULLIF(JSON_VALUE(`Data`, '$.ParentUserID'), '') AS `ParentUserID`,
  JSON_VALUE(`Data`, '$.ParentName') AS `ParentName`,
  JSON_VALUE(`Data`, '$.ParentPhone') AS `ParentPhone`,
  JSON_VALUE(`Data`, '$.Allergies') AS `Allergies`,
  JSON_VALUE(`Data`, '$.Notes') AS `Notes`,
  CASE WHEN JSON_VALUE(`Data`, '$.EnrollDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.EnrollDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `EnrollDate`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  NULLIF(JSON_VALUE(`Data`, '$.NationalID'), '') AS `NationalID`,
  JSON_VALUE(`Data`, '$.ImageUrl') AS `ImageUrl`,
  JSON_VALUE(`Data`, '$.Gender') AS `Gender`,
  JSON_VALUE(`Data`, '$.Nationality') AS `Nationality`,
  JSON_VALUE(`Data`, '$.FatherName') AS `FatherName`,
  JSON_VALUE(`Data`, '$.MotherName') AS `MotherName`,
  JSON_VALUE(`Data`, '$.BirthCertNo') AS `BirthCertNo`,
  JSON_VALUE(`Data`, '$.BirthCertSerial') AS `BirthCertSerial`,
  JSON_VALUE(`Data`, '$.BirthPlace') AS `BirthPlace`,
  JSON_VALUE(`Data`, '$.IssuePlace') AS `IssuePlace`,
  JSON_VALUE(`Data`, '$.HomePhone') AS `HomePhone`,
  JSON_VALUE(`Data`, '$.PostalCode') AS `PostalCode`,
  JSON_VALUE(`Data`, '$.Address') AS `Address`,
  JSON_VALUE(`Data`, '$.BirthDateJ') AS `BirthDateJ`,
  JSON_VALUE(`Data`, '$.EnrollDateJ') AS `EnrollDateJ`
FROM `Students`;

CREATE OR REPLACE VIEW `vw_StudentProfiles` AS
SELECT
  JSON_VALUE(`Data`, '$.StudentID') AS `StudentID`,
  NULLIF(JSON_VALUE(`Data`, '$.FatherNationalID'), '') AS `FatherNationalID`,
  JSON_VALUE(`Data`, '$.FatherJob') AS `FatherJob`,
  JSON_VALUE(`Data`, '$.FatherEducation') AS `FatherEducation`,
  JSON_VALUE(`Data`, '$.FatherMobile') AS `FatherMobile`,
  JSON_VALUE(`Data`, '$.FatherWorkPhone') AS `FatherWorkPhone`,
  JSON_VALUE(`Data`, '$.FatherWorkAddress') AS `FatherWorkAddress`,
  NULLIF(JSON_VALUE(`Data`, '$.MotherNationalID'), '') AS `MotherNationalID`,
  JSON_VALUE(`Data`, '$.MotherJob') AS `MotherJob`,
  JSON_VALUE(`Data`, '$.MotherEducation') AS `MotherEducation`,
  JSON_VALUE(`Data`, '$.MotherMobile') AS `MotherMobile`,
  JSON_VALUE(`Data`, '$.MotherWorkPhone') AS `MotherWorkPhone`,
  JSON_VALUE(`Data`, '$.MotherWorkAddress') AS `MotherWorkAddress`,
  JSON_VALUE(`Data`, '$.ShadPhone') AS `ShadPhone`,
  JSON_VALUE(`Data`, '$.ShadOwner') AS `ShadOwner`,
  JSON_VALUE(`Data`, '$.Province') AS `Province`,
  JSON_VALUE(`Data`, '$.City') AS `City`,
  JSON_VALUE(`Data`, '$.Neighborhood') AS `Neighborhood`,
  JSON_VALUE(`Data`, '$.HomeAddress') AS `HomeAddress`,
  JSON_VALUE(`Data`, '$.HomeLandmark') AS `HomeLandmark`,
  JSON_VALUE(`Data`, '$.EmergencyName') AS `EmergencyName`,
  JSON_VALUE(`Data`, '$.EmergencyRelation') AS `EmergencyRelation`,
  JSON_VALUE(`Data`, '$.EmergencyPhone') AS `EmergencyPhone`,
  JSON_VALUE(`Data`, '$.AuthorizedPickup') AS `AuthorizedPickup`,
  JSON_VALUE(`Data`, '$.LivesWith') AS `LivesWith`,
  CASE WHEN JSON_VALUE(`Data`, '$.SiblingsCount') REGEXP '^-?[0-9]+$' THEN CAST(JSON_VALUE(`Data`, '$.SiblingsCount') AS SIGNED) END AS `SiblingsCount`,
  CASE WHEN JSON_VALUE(`Data`, '$.BirthOrder') REGEXP '^-?[0-9]+$' THEN CAST(JSON_VALUE(`Data`, '$.BirthOrder') AS SIGNED) END AS `BirthOrder`,
  JSON_VALUE(`Data`, '$.PreviousSchool') AS `PreviousSchool`,
  JSON_VALUE(`Data`, '$.BloodType') AS `BloodType`,
  JSON_VALUE(`Data`, '$.MedicalNotes') AS `MedicalNotes`,
  JSON_VALUE(`Data`, '$.ExtraNotes') AS `ExtraNotes`,
  CASE WHEN JSON_VALUE(`Data`, '$.UpdatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.UpdatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `UpdatedAt`,
  JSON_VALUE(`Data`, '$.UpdatedAtJ') AS `UpdatedAtJ`,
  JSON_VALUE(`Data`, '$.UpdatedBy') AS `UpdatedBy`
FROM `StudentProfiles`;

CREATE OR REPLACE VIEW `vw_StaffProfiles` AS
SELECT
  JSON_VALUE(`Data`, '$.ProfileID') AS `ProfileID`,
  JSON_VALUE(`Data`, '$.PayeeType') AS `PayeeType`,
  NULLIF(JSON_VALUE(`Data`, '$.PayeeID'), '') AS `PayeeID`,
  CASE WHEN JSON_VALUE(`Data`, '$.MonthlySalary') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.MonthlySalary') AS SIGNED) END AS `MonthlySalary`,
  CASE WHEN JSON_VALUE(`Data`, '$.PayDay') REGEXP '^-?[0-9]+$' THEN CAST(JSON_VALUE(`Data`, '$.PayDay') AS SIGNED) END AS `PayDay`,
  JSON_VALUE(`Data`, '$.ContractType') AS `ContractType`,
  CASE WHEN JSON_VALUE(`Data`, '$.StartDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.StartDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `StartDate`,
  JSON_VALUE(`Data`, '$.StartDateJ') AS `StartDateJ`,
  JSON_VALUE(`Data`, '$.Education') AS `Education`,
  JSON_VALUE(`Data`, '$.FieldOfStudy') AS `FieldOfStudy`,
  JSON_VALUE(`Data`, '$.Mobile2') AS `Mobile2`,
  JSON_VALUE(`Data`, '$.Address') AS `Address`,
  JSON_VALUE(`Data`, '$.BankName') AS `BankName`,
  JSON_VALUE(`Data`, '$.Sheba') AS `Sheba`,
  JSON_VALUE(`Data`, '$.CardNumber') AS `CardNumber`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  CASE WHEN JSON_VALUE(`Data`, '$.UpdatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.UpdatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `UpdatedAt`,
  JSON_VALUE(`Data`, '$.UpdatedAtJ') AS `UpdatedAtJ`
FROM `StaffProfiles`;

CREATE OR REPLACE VIEW `vw_Tuitions` AS
SELECT
  JSON_VALUE(`Data`, '$.TuitionID') AS `TuitionID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  CASE WHEN JSON_VALUE(`Data`, '$.DueDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.DueDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `DueDate`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.CreatedBy') AS `CreatedBy`,
  NULLIF(JSON_VALUE(`Data`, '$.CreatedByUserId'), '') AS `CreatedByUserId`,
  NULLIF(JSON_VALUE(`Data`, '$.BulkChargeId'), '') AS `BulkChargeId`,
  NULLIF(JSON_VALUE(`Data`, '$.PlanID'), '') AS `PlanID`,
  CASE WHEN JSON_VALUE(`Data`, '$.InstallmentNo') REGEXP '^-?[0-9]+$' THEN CAST(JSON_VALUE(`Data`, '$.InstallmentNo') AS SIGNED) END AS `InstallmentNo`,
  JSON_VALUE(`Data`, '$.Category') AS `Category`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  JSON_VALUE(`Data`, '$.DueDateJ') AS `DueDateJ`,
  JSON_VALUE(`Data`, '$.CreatedAtJ') AS `CreatedAtJ`
FROM `Tuitions`;

CREATE OR REPLACE VIEW `vw_InstallmentPlans` AS
SELECT
  JSON_VALUE(`Data`, '$.PlanID') AS `PlanID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  CASE WHEN JSON_VALUE(`Data`, '$.TotalAmount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.TotalAmount') AS SIGNED) END AS `TotalAmount`,
  CASE WHEN JSON_VALUE(`Data`, '$.InstallmentCount') REGEXP '^-?[0-9]+$' THEN CAST(JSON_VALUE(`Data`, '$.InstallmentCount') AS SIGNED) END AS `InstallmentCount`,
  CASE WHEN JSON_VALUE(`Data`, '$.StartDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.StartDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `StartDate`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.CreatedByName') AS `CreatedByName`,
  NULLIF(JSON_VALUE(`Data`, '$.CreatedByUserId'), '') AS `CreatedByUserId`
FROM `InstallmentPlans`;

CREATE OR REPLACE VIEW `vw_Payments` AS
SELECT
  JSON_VALUE(`Data`, '$.PaymentID') AS `PaymentID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  CASE WHEN JSON_VALUE(`Data`, '$.Date') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Date'), 1, 19), 'T', ' ') AS DATETIME) END AS `Date`,
  JSON_VALUE(`Data`, '$.Method') AS `Method`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  JSON_VALUE(`Data`, '$.RecordedBy') AS `RecordedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.Reference') AS `Reference`,
  JSON_VALUE(`Data`, '$.Gateway') AS `Gateway`,
  NULLIF(JSON_VALUE(`Data`, '$.RequestID'), '') AS `RequestID`,
  JSON_VALUE(`Data`, '$.DateJ') AS `DateJ`,
  JSON_VALUE(`Data`, '$.CreatedAtJ') AS `CreatedAtJ`
FROM `Payments`;

CREATE OR REPLACE VIEW `vw_PaymentAllocations` AS
SELECT
  JSON_VALUE(`Data`, '$.AllocID') AS `AllocID`,
  NULLIF(JSON_VALUE(`Data`, '$.PaymentID'), '') AS `PaymentID`,
  NULLIF(JSON_VALUE(`Data`, '$.TuitionID'), '') AS `TuitionID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.CreatedAtJ') AS `CreatedAtJ`
FROM `PaymentAllocations`;

CREATE OR REPLACE VIEW `vw_PaymentRequests` AS
SELECT
  JSON_VALUE(`Data`, '$.RequestID') AS `RequestID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.StudentName') AS `StudentName`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  JSON_VALUE(`Data`, '$.Method') AS `Method`,
  JSON_VALUE(`Data`, '$.ReceiptImageUrl') AS `ReceiptImageUrl`,
  JSON_VALUE(`Data`, '$.TrackingRef') AS `TrackingRef`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  CASE WHEN JSON_VALUE(`Data`, '$.SubmittedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.SubmittedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `SubmittedAt`,
  JSON_VALUE(`Data`, '$.ReviewedBy') AS `ReviewedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.ReviewedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ReviewedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ReviewedAt`,
  JSON_VALUE(`Data`, '$.ReviewNote') AS `ReviewNote`,
  NULLIF(JSON_VALUE(`Data`, '$.LinkedPaymentId'), '') AS `LinkedPaymentId`,
  CASE WHEN JSON_VALUE(`Data`, '$.PaidDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.PaidDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `PaidDate`,
  JSON_VALUE(`Data`, '$.PaidDateJ') AS `PaidDateJ`,
  JSON_VALUE(`Data`, '$.AllocationsJson') AS `AllocationsJson`,
  JSON_VALUE(`Data`, '$.SubmittedAtJ') AS `SubmittedAtJ`,
  JSON_VALUE(`Data`, '$.ReviewedAtJ') AS `ReviewedAtJ`
FROM `PaymentRequests`;

CREATE OR REPLACE VIEW `vw_OnlinePayments` AS
SELECT
  JSON_VALUE(`Data`, '$.TxnID') AS `TxnID`,
  JSON_VALUE(`Data`, '$.Gateway') AS `Gateway`,
  JSON_VALUE(`Data`, '$.Authority') AS `Authority`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.StudentName') AS `StudentName`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  JSON_VALUE(`Data`, '$.ItemsJson') AS `ItemsJson`,
  JSON_VALUE(`Data`, '$.Description') AS `Description`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  NULLIF(JSON_VALUE(`Data`, '$.RefID'), '') AS `RefID`,
  JSON_VALUE(`Data`, '$.CardPan') AS `CardPan`,
  JSON_VALUE(`Data`, '$.Mobile') AS `Mobile`,
  NULLIF(JSON_VALUE(`Data`, '$.PaymentID'), '') AS `PaymentID`,
  JSON_VALUE(`Data`, '$.ErrorMessage') AS `ErrorMessage`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.VerifiedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.VerifiedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `VerifiedAt`,
  JSON_VALUE(`Data`, '$.CreatedAtJ') AS `CreatedAtJ`,
  JSON_VALUE(`Data`, '$.VerifiedAtJ') AS `VerifiedAtJ`
FROM `OnlinePayments`;

CREATE OR REPLACE VIEW `vw_News` AS
SELECT
  JSON_VALUE(`Data`, '$.NewsID') AS `NewsID`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  JSON_VALUE(`Data`, '$.Content') AS `Content`,
  JSON_VALUE(`Data`, '$.Category') AS `Category`,
  CASE WHEN JSON_VALUE(`Data`, '$.PublishDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.PublishDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `PublishDate`,
  JSON_VALUE(`Data`, '$.Author') AS `Author`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  JSON_VALUE(`Data`, '$.ImageUrls') AS `ImageUrls`
FROM `News`;

CREATE OR REPLACE VIEW `vw_Sessions` AS
SELECT
  JSON_VALUE(`Data`, '$.Token') AS `Token`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  JSON_VALUE(`Data`, '$.Role') AS `Role`,
  JSON_VALUE(`Data`, '$.FullName') AS `FullName`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.ExpiresAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ExpiresAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ExpiresAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.LastActiveAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.LastActiveAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `LastActiveAt`
FROM `Sessions`;

CREATE OR REPLACE VIEW `vw_Logs` AS
SELECT
  JSON_VALUE(`Data`, '$.LogID') AS `LogID`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  JSON_VALUE(`Data`, '$.Username') AS `Username`,
  JSON_VALUE(`Data`, '$.Action') AS `Action`,
  CASE WHEN JSON_VALUE(`Data`, '$.Timestamp') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Timestamp'), 1, 19), 'T', ' ') AS DATETIME) END AS `Timestamp`,
  JSON_VALUE(`Data`, '$.Details') AS `Details`
FROM `Logs`;

CREATE OR REPLACE VIEW `vw_Attendance` AS
SELECT
  JSON_VALUE(`Data`, '$.AttendanceID') AS `AttendanceID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  CASE WHEN JSON_VALUE(`Data`, '$.Date') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Date'), 1, 19), 'T', ' ') AS DATETIME) END AS `Date`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  JSON_VALUE(`Data`, '$.RecordedBy') AS `RecordedBy`,
  JSON_VALUE(`Data`, '$.Notes') AS `Notes`
FROM `Attendance`;

CREATE OR REPLACE VIEW `vw_Reports` AS
SELECT
  JSON_VALUE(`Data`, '$.ReportID') AS `ReportID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  CASE WHEN JSON_VALUE(`Data`, '$.Date') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Date'), 1, 19), 'T', ' ') AS DATETIME) END AS `Date`,
  JSON_VALUE(`Data`, '$.Mood') AS `Mood`,
  JSON_VALUE(`Data`, '$.Meal') AS `Meal`,
  JSON_VALUE(`Data`, '$.Sleep') AS `Sleep`,
  JSON_VALUE(`Data`, '$.Activities') AS `Activities`,
  JSON_VALUE(`Data`, '$.SkillsNotes') AS `SkillsNotes`,
  NULLIF(JSON_VALUE(`Data`, '$.TeacherID'), '') AS `TeacherID`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.PublicVisible') AS `PublicVisible`,
  JSON_VALUE(`Data`, '$.Narrative') AS `Narrative`,
  JSON_VALUE(`Data`, '$.HomeTip') AS `HomeTip`
FROM `Reports`;

CREATE OR REPLACE VIEW `vw_HomeFeedback` AS
SELECT
  JSON_VALUE(`Data`, '$.FeedbackID') AS `FeedbackID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  CASE WHEN JSON_VALUE(`Data`, '$.Date') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Date'), 1, 19), 'T', ' ') AS DATETIME) END AS `Date`,
  JSON_VALUE(`Data`, '$.Mood') AS `Mood`,
  JSON_VALUE(`Data`, '$.Traits') AS `Traits`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `HomeFeedback`;

CREATE OR REPLACE VIEW `vw_Enrollments` AS
SELECT
  JSON_VALUE(`Data`, '$.EnrollmentID') AS `EnrollmentID`,
  JSON_VALUE(`Data`, '$.FullName') AS `FullName`,
  JSON_VALUE(`Data`, '$.Phone') AS `Phone`,
  JSON_VALUE(`Data`, '$.Course') AS `Course`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  CASE WHEN JSON_VALUE(`Data`, '$.SubmittedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.SubmittedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `SubmittedAt`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`
FROM `Enrollments`;

CREATE OR REPLACE VIEW `vw_Expenses` AS
SELECT
  JSON_VALUE(`Data`, '$.ExpenseID') AS `ExpenseID`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  JSON_VALUE(`Data`, '$.Category') AS `Category`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  CASE WHEN JSON_VALUE(`Data`, '$.Date') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Date'), 1, 19), 'T', ' ') AS DATETIME) END AS `Date`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  JSON_VALUE(`Data`, '$.RecordedBy') AS `RecordedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.Payee') AS `Payee`,
  JSON_VALUE(`Data`, '$.PayMethod') AS `PayMethod`,
  JSON_VALUE(`Data`, '$.Reference') AS `Reference`,
  JSON_VALUE(`Data`, '$.DateJ') AS `DateJ`
FROM `Expenses`;

CREATE OR REPLACE VIEW `vw_Salaries` AS
SELECT
  JSON_VALUE(`Data`, '$.SalaryID') AS `SalaryID`,
  NULLIF(JSON_VALUE(`Data`, '$.TeacherID'), '') AS `TeacherID`,
  JSON_VALUE(`Data`, '$.TeacherName') AS `TeacherName`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  JSON_VALUE(`Data`, '$.ForMonth') AS `ForMonth`,
  CASE WHEN JSON_VALUE(`Data`, '$.Date') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Date'), 1, 19), 'T', ' ') AS DATETIME) END AS `Date`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  JSON_VALUE(`Data`, '$.RecordedBy') AS `RecordedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.PayeeType') AS `PayeeType`,
  NULLIF(JSON_VALUE(`Data`, '$.PayeeID'), '') AS `PayeeID`,
  CASE WHEN JSON_VALUE(`Data`, '$.BaseAmount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.BaseAmount') AS SIGNED) END AS `BaseAmount`,
  CASE WHEN JSON_VALUE(`Data`, '$.Bonus') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Bonus') AS SIGNED) END AS `Bonus`,
  CASE WHEN JSON_VALUE(`Data`, '$.Deduction') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Deduction') AS SIGNED) END AS `Deduction`,
  JSON_VALUE(`Data`, '$.Method') AS `Method`,
  JSON_VALUE(`Data`, '$.Reference') AS `Reference`,
  JSON_VALUE(`Data`, '$.DateJ') AS `DateJ`
FROM `Salaries`;

CREATE OR REPLACE VIEW `vw_OtherIncome` AS
SELECT
  JSON_VALUE(`Data`, '$.IncomeID') AS `IncomeID`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  JSON_VALUE(`Data`, '$.Category') AS `Category`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  CASE WHEN JSON_VALUE(`Data`, '$.Date') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Date'), 1, 19), 'T', ' ') AS DATETIME) END AS `Date`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  JSON_VALUE(`Data`, '$.RecordedBy') AS `RecordedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.Source') AS `Source`,
  JSON_VALUE(`Data`, '$.PayMethod') AS `PayMethod`,
  JSON_VALUE(`Data`, '$.Reference') AS `Reference`,
  JSON_VALUE(`Data`, '$.DateJ') AS `DateJ`
FROM `OtherIncome`;

CREATE OR REPLACE VIEW `vw_SkillPortfolio` AS
SELECT
  JSON_VALUE(`Data`, '$.RowID') AS `RowID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.SkillKey') AS `SkillKey`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  CASE WHEN JSON_VALUE(`Data`, '$.UpdatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.UpdatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `UpdatedAt`,
  JSON_VALUE(`Data`, '$.UpdatedBy') AS `UpdatedBy`
FROM `SkillPortfolio`;

CREATE OR REPLACE VIEW `vw_SkillPrereq` AS
SELECT
  JSON_VALUE(`Data`, '$.RowID') AS `RowID`,
  JSON_VALUE(`Data`, '$.SkillKey') AS `SkillKey`,
  JSON_VALUE(`Data`, '$.ReqKey') AS `ReqKey`,
  JSON_VALUE(`Data`, '$.Kind') AS `Kind`,
  CASE WHEN JSON_VALUE(`Data`, '$.UpdatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.UpdatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `UpdatedAt`,
  JSON_VALUE(`Data`, '$.UpdatedBy') AS `UpdatedBy`
FROM `SkillPrereq`;

CREATE OR REPLACE VIEW `vw_SkillHistory` AS
SELECT
  JSON_VALUE(`Data`, '$.RowID') AS `RowID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.SkillKey') AS `SkillKey`,
  JSON_VALUE(`Data`, '$.FromStatus') AS `FromStatus`,
  JSON_VALUE(`Data`, '$.ToStatus') AS `ToStatus`,
  CASE WHEN JSON_VALUE(`Data`, '$.At') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.At'), 1, 19), 'T', ' ') AS DATETIME) END AS `At`,
  JSON_VALUE(`Data`, '$.By') AS `By`
FROM `SkillHistory`;

CREATE OR REPLACE VIEW `vw_GrowthLogs` AS
SELECT
  JSON_VALUE(`Data`, '$.LogID') AS `LogID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  NULLIF(JSON_VALUE(`Data`, '$.TeacherID'), '') AS `TeacherID`,
  CASE WHEN JSON_VALUE(`Data`, '$.Date') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.Date'), 1, 19), 'T', ' ') AS DATETIME) END AS `Date`,
  JSON_VALUE(`Data`, '$.Area') AS `Area`,
  JSON_VALUE(`Data`, '$.DurationMinutes') AS `DurationMinutes`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  JSON_VALUE(`Data`, '$.IsTalentNote') AS `IsTalentNote`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `GrowthLogs`;

CREATE OR REPLACE VIEW `vw_PaypingPending` AS
SELECT
  JSON_VALUE(`Data`, '$.Code') AS `Code`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.StudentName') AS `StudentName`,
  NULLIF(JSON_VALUE(`Data`, '$.UserId'), '') AS `UserId`,
  CASE WHEN JSON_VALUE(`Data`, '$.Amount') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN CAST(JSON_VALUE(`Data`, '$.Amount') AS SIGNED) END AS `Amount`,
  NULLIF(JSON_VALUE(`Data`, '$.ClientRefId'), '') AS `ClientRefId`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`
FROM `PaypingPending`;

CREATE OR REPLACE VIEW `vw_Announcements` AS
SELECT
  JSON_VALUE(`Data`, '$.AnnouncementID') AS `AnnouncementID`,
  NULLIF(JSON_VALUE(`Data`, '$.AuthorUserID'), '') AS `AuthorUserID`,
  JSON_VALUE(`Data`, '$.AuthorRole') AS `AuthorRole`,
  JSON_VALUE(`Data`, '$.AuthorName') AS `AuthorName`,
  JSON_VALUE(`Data`, '$.Scope') AS `Scope`,
  NULLIF(JSON_VALUE(`Data`, '$.ScopeId'), '') AS `ScopeId`,
  JSON_VALUE(`Data`, '$.ScopeLabel') AS `ScopeLabel`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  JSON_VALUE(`Data`, '$.Body') AS `Body`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.Priority') AS `Priority`,
  JSON_VALUE(`Data`, '$.Pinned') AS `Pinned`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  CASE WHEN JSON_VALUE(`Data`, '$.ScheduledAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ScheduledAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ScheduledAt`,
  JSON_VALUE(`Data`, '$.ReviewNote') AS `ReviewNote`,
  JSON_VALUE(`Data`, '$.ReviewedBy') AS `ReviewedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.ReviewedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ReviewedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ReviewedAt`
FROM `Announcements`;

CREATE OR REPLACE VIEW `vw_DirectMessages` AS
SELECT
  JSON_VALUE(`Data`, '$.MessageID') AS `MessageID`,
  NULLIF(JSON_VALUE(`Data`, '$.FromUserId'), '') AS `FromUserId`,
  JSON_VALUE(`Data`, '$.FromRole') AS `FromRole`,
  JSON_VALUE(`Data`, '$.FromName') AS `FromName`,
  NULLIF(JSON_VALUE(`Data`, '$.ToUserId'), '') AS `ToUserId`,
  JSON_VALUE(`Data`, '$.ToRole') AS `ToRole`,
  JSON_VALUE(`Data`, '$.ToName') AS `ToName`,
  JSON_VALUE(`Data`, '$.Body') AS `Body`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.IsRead') AS `IsRead`,
  JSON_VALUE(`Data`, '$.Priority') AS `Priority`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  CASE WHEN JSON_VALUE(`Data`, '$.ScheduledAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ScheduledAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ScheduledAt`,
  JSON_VALUE(`Data`, '$.Deleted') AS `Deleted`,
  JSON_VALUE(`Data`, '$.Reactions') AS `Reactions`,
  JSON_VALUE(`Data`, '$.ModeratedBy') AS `ModeratedBy`
FROM `DirectMessages`;

CREATE OR REPLACE VIEW `vw_ConvState` AS
SELECT
  JSON_VALUE(`Data`, '$.StateID') AS `StateID`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  NULLIF(JSON_VALUE(`Data`, '$.OtherUserID'), '') AS `OtherUserID`,
  JSON_VALUE(`Data`, '$.Pinned') AS `Pinned`,
  JSON_VALUE(`Data`, '$.Archived') AS `Archived`,
  JSON_VALUE(`Data`, '$.Draft') AS `Draft`,
  CASE WHEN JSON_VALUE(`Data`, '$.DraftAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.DraftAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `DraftAt`,
  JSON_VALUE(`Data`, '$.MarkedUnread') AS `MarkedUnread`,
  CASE WHEN JSON_VALUE(`Data`, '$.UpdatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.UpdatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `UpdatedAt`
FROM `ConvState`;

CREATE OR REPLACE VIEW `vw_MessageTemplates` AS
SELECT
  JSON_VALUE(`Data`, '$.TemplateID') AS `TemplateID`,
  NULLIF(JSON_VALUE(`Data`, '$.OwnerUserID'), '') AS `OwnerUserID`,
  JSON_VALUE(`Data`, '$.OwnerName') AS `OwnerName`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  JSON_VALUE(`Data`, '$.Body') AS `Body`,
  JSON_VALUE(`Data`, '$.Category') AS `Category`,
  JSON_VALUE(`Data`, '$.Shared') AS `Shared`,
  JSON_VALUE(`Data`, '$.Uses') AS `Uses`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `MessageTemplates`;

CREATE OR REPLACE VIEW `vw_AnnouncementReads` AS
SELECT
  JSON_VALUE(`Data`, '$.ReadID') AS `ReadID`,
  NULLIF(JSON_VALUE(`Data`, '$.AnnouncementID'), '') AS `AnnouncementID`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  CASE WHEN JSON_VALUE(`Data`, '$.ReadAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ReadAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ReadAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.AckAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.AckAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `AckAt`
FROM `AnnouncementReads`;

CREATE OR REPLACE VIEW `vw_MessageFlags` AS
SELECT
  JSON_VALUE(`Data`, '$.FlagID') AS `FlagID`,
  NULLIF(JSON_VALUE(`Data`, '$.MessageID'), '') AS `MessageID`,
  NULLIF(JSON_VALUE(`Data`, '$.AnnouncementID'), '') AS `AnnouncementID`,
  NULLIF(JSON_VALUE(`Data`, '$.ReporterUserID'), '') AS `ReporterUserID`,
  JSON_VALUE(`Data`, '$.ReporterName') AS `ReporterName`,
  JSON_VALUE(`Data`, '$.ReporterRole') AS `ReporterRole`,
  JSON_VALUE(`Data`, '$.Reason') AS `Reason`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  JSON_VALUE(`Data`, '$.Resolution') AS `Resolution`,
  JSON_VALUE(`Data`, '$.ResolvedBy') AS `ResolvedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.ResolvedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ResolvedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ResolvedAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.UserA') AS `UserA`,
  JSON_VALUE(`Data`, '$.UserB') AS `UserB`
FROM `MessageFlags`;

CREATE OR REPLACE VIEW `vw_ClassAlbum` AS
SELECT
  JSON_VALUE(`Data`, '$.PostID') AS `PostID`,
  JSON_VALUE(`Data`, '$.Scope') AS `Scope`,
  NULLIF(JSON_VALUE(`Data`, '$.ScopeId'), '') AS `ScopeId`,
  NULLIF(JSON_VALUE(`Data`, '$.TeacherUserID'), '') AS `TeacherUserID`,
  JSON_VALUE(`Data`, '$.TeacherName') AS `TeacherName`,
  JSON_VALUE(`Data`, '$.ImageUrl') AS `ImageUrl`,
  JSON_VALUE(`Data`, '$.Caption') AS `Caption`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.PublicVisible') AS `PublicVisible`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  JSON_VALUE(`Data`, '$.Tags') AS `Tags`,
  NULLIF(JSON_VALUE(`Data`, '$.AlbumID'), '') AS `AlbumID`,
  JSON_VALUE(`Data`, '$.AlbumTitle') AS `AlbumTitle`,
  JSON_VALUE(`Data`, '$.ReviewNote') AS `ReviewNote`,
  JSON_VALUE(`Data`, '$.ReviewedBy') AS `ReviewedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.ReviewedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ReviewedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ReviewedAt`
FROM `ClassAlbum`;

CREATE OR REPLACE VIEW `vw_AlbumLikes` AS
SELECT
  JSON_VALUE(`Data`, '$.LikeID') AS `LikeID`,
  NULLIF(JSON_VALUE(`Data`, '$.PostID'), '') AS `PostID`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  JSON_VALUE(`Data`, '$.UserRole') AS `UserRole`,
  JSON_VALUE(`Data`, '$.UserName') AS `UserName`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.Reaction') AS `Reaction`
FROM `AlbumLikes`;

CREATE OR REPLACE VIEW `vw_AlbumComments` AS
SELECT
  JSON_VALUE(`Data`, '$.CommentID') AS `CommentID`,
  NULLIF(JSON_VALUE(`Data`, '$.PostID'), '') AS `PostID`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  JSON_VALUE(`Data`, '$.UserRole') AS `UserRole`,
  JSON_VALUE(`Data`, '$.UserName') AS `UserName`,
  JSON_VALUE(`Data`, '$.Body') AS `Body`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `AlbumComments`;

CREATE OR REPLACE VIEW `vw_GrowthReports` AS
SELECT
  JSON_VALUE(`Data`, '$.ReportID') AS `ReportID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.StudentName') AS `StudentName`,
  NULLIF(JSON_VALUE(`Data`, '$.ClassID'), '') AS `ClassID`,
  NULLIF(JSON_VALUE(`Data`, '$.TeacherUserID'), '') AS `TeacherUserID`,
  JSON_VALUE(`Data`, '$.TeacherName') AS `TeacherName`,
  JSON_VALUE(`Data`, '$.PeriodLabel') AS `PeriodLabel`,
  JSON_VALUE(`Data`, '$.ReportText') AS `ReportText`,
  JSON_VALUE(`Data`, '$.PhotoUrlsJson') AS `PhotoUrlsJson`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.SubmittedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.SubmittedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `SubmittedAt`,
  JSON_VALUE(`Data`, '$.ReviewedBy') AS `ReviewedBy`,
  CASE WHEN JSON_VALUE(`Data`, '$.ReviewedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ReviewedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ReviewedAt`,
  JSON_VALUE(`Data`, '$.ReviewNote') AS `ReviewNote`,
  JSON_VALUE(`Data`, '$.ParentEditedText') AS `ParentEditedText`,
  CASE WHEN JSON_VALUE(`Data`, '$.ParentEditedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ParentEditedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ParentEditedAt`
FROM `GrowthReports`;

CREATE OR REPLACE VIEW `vw_NotifyLinks` AS
SELECT
  JSON_VALUE(`Data`, '$.LinkID') AS `LinkID`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  JSON_VALUE(`Data`, '$.Channel') AS `Channel`,
  NULLIF(JSON_VALUE(`Data`, '$.ChatID'), '') AS `ChatID`,
  CASE WHEN JSON_VALUE(`Data`, '$.LinkedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.LinkedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `LinkedAt`
FROM `NotifyLinks`;

CREATE OR REPLACE VIEW `vw_Signatures` AS
SELECT
  JSON_VALUE(`Data`, '$.UserID') AS `UserID`,
  JSON_VALUE(`Data`, '$.SignatureUrl') AS `SignatureUrl`,
  CASE WHEN JSON_VALUE(`Data`, '$.UpdatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.UpdatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `UpdatedAt`,
  JSON_VALUE(`Data`, '$.Mode') AS `Mode`
FROM `Signatures`;

CREATE OR REPLACE VIEW `vw_ContractSignatures` AS
SELECT
  JSON_VALUE(`Data`, '$.ID') AS `ID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.ContractType') AS `ContractType`,
  NULLIF(JSON_VALUE(`Data`, '$.SignedByUserId'), '') AS `SignedByUserId`,
  JSON_VALUE(`Data`, '$.SignedByName') AS `SignedByName`,
  JSON_VALUE(`Data`, '$.SignatureUrlSnapshot') AS `SignatureUrlSnapshot`,
  CASE WHEN JSON_VALUE(`Data`, '$.SignedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.SignedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `SignedAt`,
  JSON_VALUE(`Data`, '$.StaffSignatureSnapshot') AS `StaffSignatureSnapshot`,
  JSON_VALUE(`Data`, '$.StaffStampSnapshot') AS `StaffStampSnapshot`,
  JSON_VALUE(`Data`, '$.StaffFrozen') AS `StaffFrozen`
FROM `ContractSignatures`;

CREATE OR REPLACE VIEW `vw_ConsentForms` AS
SELECT
  JSON_VALUE(`Data`, '$.ID') AS `ID`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  JSON_VALUE(`Data`, '$.BodyText') AS `BodyText`,
  JSON_VALUE(`Data`, '$.ScopeType') AS `ScopeType`,
  NULLIF(JSON_VALUE(`Data`, '$.ScopeId'), '') AS `ScopeId`,
  JSON_VALUE(`Data`, '$.ScopeLabel') AS `ScopeLabel`,
  NULLIF(JSON_VALUE(`Data`, '$.CreatedByUserId'), '') AS `CreatedByUserId`,
  JSON_VALUE(`Data`, '$.CreatedByName') AS `CreatedByName`,
  JSON_VALUE(`Data`, '$.CreatedByRole') AS `CreatedByRole`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  NULLIF(JSON_VALUE(`Data`, '$.ApprovedByUserId'), '') AS `ApprovedByUserId`,
  JSON_VALUE(`Data`, '$.ApprovedByName') AS `ApprovedByName`,
  CASE WHEN JSON_VALUE(`Data`, '$.ApprovedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ApprovedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ApprovedAt`,
  JSON_VALUE(`Data`, '$.RejectionNote') AS `RejectionNote`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`,
  JSON_VALUE(`Data`, '$.Category') AS `Category`,
  JSON_VALUE(`Data`, '$.ScopeIds') AS `ScopeIds`,
  JSON_VALUE(`Data`, '$.Clauses') AS `Clauses`,
  JSON_VALUE(`Data`, '$.Deadline') AS `Deadline`,
  JSON_VALUE(`Data`, '$.AllowDecline') AS `AllowDecline`,
  JSON_VALUE(`Data`, '$.Archived') AS `Archived`,
  CASE WHEN JSON_VALUE(`Data`, '$.ArchivedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ArchivedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ArchivedAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.PublishedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.PublishedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `PublishedAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.UpdatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.UpdatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `UpdatedAt`,
  NULLIF(JSON_VALUE(`Data`, '$.TemplateId'), '') AS `TemplateId`,
  CASE WHEN JSON_VALUE(`Data`, '$.LastRemindAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.LastRemindAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `LastRemindAt`
FROM `ConsentForms`;

CREATE OR REPLACE VIEW `vw_ConsentSignatures` AS
SELECT
  JSON_VALUE(`Data`, '$.ID') AS `ID`,
  NULLIF(JSON_VALUE(`Data`, '$.ConsentFormId'), '') AS `ConsentFormId`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentId'), '') AS `StudentId`,
  NULLIF(JSON_VALUE(`Data`, '$.SignedByUserId'), '') AS `SignedByUserId`,
  JSON_VALUE(`Data`, '$.SignedByName') AS `SignedByName`,
  JSON_VALUE(`Data`, '$.SignatureUrlSnapshot') AS `SignatureUrlSnapshot`,
  JSON_VALUE(`Data`, '$.ParentNote') AS `ParentNote`,
  CASE WHEN JSON_VALUE(`Data`, '$.SignedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.SignedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `SignedAt`,
  JSON_VALUE(`Data`, '$.Decision') AS `Decision`,
  CASE WHEN JSON_VALUE(`Data`, '$.ViewedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ViewedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ViewedAt`,
  JSON_VALUE(`Data`, '$.ClauseAcks') AS `ClauseAcks`,
  CASE WHEN JSON_VALUE(`Data`, '$.RemindedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.RemindedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `RemindedAt`,
  JSON_VALUE(`Data`, '$.RemindCount') AS `RemindCount`,
  JSON_VALUE(`Data`, '$.StaffSignatureSnapshot') AS `StaffSignatureSnapshot`,
  JSON_VALUE(`Data`, '$.StaffStampSnapshot') AS `StaffStampSnapshot`,
  JSON_VALUE(`Data`, '$.StaffFrozen') AS `StaffFrozen`
FROM `ConsentSignatures`;

CREATE OR REPLACE VIEW `vw_ConsentTemplates` AS
SELECT
  JSON_VALUE(`Data`, '$.TemplateID') AS `TemplateID`,
  NULLIF(JSON_VALUE(`Data`, '$.OwnerUserID'), '') AS `OwnerUserID`,
  JSON_VALUE(`Data`, '$.OwnerName') AS `OwnerName`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  JSON_VALUE(`Data`, '$.BodyText') AS `BodyText`,
  JSON_VALUE(`Data`, '$.Category') AS `Category`,
  JSON_VALUE(`Data`, '$.Clauses') AS `Clauses`,
  JSON_VALUE(`Data`, '$.AllowDecline') AS `AllowDecline`,
  JSON_VALUE(`Data`, '$.Shared') AS `Shared`,
  JSON_VALUE(`Data`, '$.Uses') AS `Uses`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `ConsentTemplates`;

CREATE OR REPLACE VIEW `vw_ConsentAudit` AS
SELECT
  JSON_VALUE(`Data`, '$.AuditID') AS `AuditID`,
  NULLIF(JSON_VALUE(`Data`, '$.FormID'), '') AS `FormID`,
  JSON_VALUE(`Data`, '$.FormTitle') AS `FormTitle`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  JSON_VALUE(`Data`, '$.StudentName') AS `StudentName`,
  JSON_VALUE(`Data`, '$.Action') AS `Action`,
  NULLIF(JSON_VALUE(`Data`, '$.ActorUserID'), '') AS `ActorUserID`,
  JSON_VALUE(`Data`, '$.ActorName') AS `ActorName`,
  JSON_VALUE(`Data`, '$.ActorRole') AS `ActorRole`,
  JSON_VALUE(`Data`, '$.Detail') AS `Detail`,
  CASE WHEN JSON_VALUE(`Data`, '$.At') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.At'), 1, 19), 'T', ' ') AS DATETIME) END AS `At`
FROM `ConsentAudit`;

CREATE OR REPLACE VIEW `vw_BulkCharges` AS
SELECT
  JSON_VALUE(`Data`, '$.ID') AS `ID`,
  JSON_VALUE(`Data`, '$.Title') AS `Title`,
  JSON_VALUE(`Data`, '$.AmountPerStudent') AS `AmountPerStudent`,
  CASE WHEN JSON_VALUE(`Data`, '$.DueDate') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.DueDate'), 1, 19), 'T', ' ') AS DATETIME) END AS `DueDate`,
  JSON_VALUE(`Data`, '$.TargetType') AS `TargetType`,
  JSON_VALUE(`Data`, '$.TargetLabel') AS `TargetLabel`,
  JSON_VALUE(`Data`, '$.StudentCount') AS `StudentCount`,
  NULLIF(JSON_VALUE(`Data`, '$.CreatedByUserId'), '') AS `CreatedByUserId`,
  JSON_VALUE(`Data`, '$.CreatedByName') AS `CreatedByName`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `BulkCharges`;

CREATE OR REPLACE VIEW `vw_Settings` AS
SELECT
  JSON_VALUE(`Data`, '$.Key') AS `Key`,
  JSON_VALUE(`Data`, '$.Value') AS `Value`
FROM `Settings`;

CREATE OR REPLACE VIEW `vw_PushSubscriptions` AS
SELECT
  JSON_VALUE(`Data`, '$.SubID') AS `SubID`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  JSON_VALUE(`Data`, '$.Endpoint') AS `Endpoint`,
  JSON_VALUE(`Data`, '$.P256dh') AS `P256dh`,
  JSON_VALUE(`Data`, '$.Auth') AS `Auth`,
  JSON_VALUE(`Data`, '$.UserAgent') AS `UserAgent`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `PushSubscriptions`;

CREATE OR REPLACE VIEW `vw_PickupPeople` AS
SELECT
  JSON_VALUE(`Data`, '$.PersonID') AS `PersonID`,
  NULLIF(JSON_VALUE(`Data`, '$.ParentUserID'), '') AS `ParentUserID`,
  JSON_VALUE(`Data`, '$.FullName') AS `FullName`,
  JSON_VALUE(`Data`, '$.Relation') AS `Relation`,
  JSON_VALUE(`Data`, '$.Phone') AS `Phone`,
  JSON_VALUE(`Data`, '$.ImageUrl') AS `ImageUrl`,
  JSON_VALUE(`Data`, '$.IdLast4') AS `IdLast4`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `PickupPeople`;

CREATE OR REPLACE VIEW `vw_Pickups` AS
SELECT
  JSON_VALUE(`Data`, '$.PickupID') AS `PickupID`,
  JSON_VALUE(`Data`, '$.StudentIDs') AS `StudentIDs`,
  NULLIF(JSON_VALUE(`Data`, '$.ParentUserID'), '') AS `ParentUserID`,
  NULLIF(JSON_VALUE(`Data`, '$.PersonID'), '') AS `PersonID`,
  JSON_VALUE(`Data`, '$.PersonName') AS `PersonName`,
  JSON_VALUE(`Data`, '$.PersonRelation') AS `PersonRelation`,
  JSON_VALUE(`Data`, '$.PersonPhoto') AS `PersonPhoto`,
  JSON_VALUE(`Data`, '$.PersonIdLast4') AS `PersonIdLast4`,
  JSON_VALUE(`Data`, '$.Code') AS `Code`,
  JSON_VALUE(`Data`, '$.ValidFrom') AS `ValidFrom`,
  JSON_VALUE(`Data`, '$.ValidTo') AS `ValidTo`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  JSON_VALUE(`Data`, '$.Approval') AS `Approval`,
  JSON_VALUE(`Data`, '$.NeedApproval') AS `NeedApproval`,
  JSON_VALUE(`Data`, '$.Handed') AS `Handed`,
  JSON_VALUE(`Data`, '$.Note') AS `Note`,
  CASE WHEN JSON_VALUE(`Data`, '$.CreatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.CreatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `CreatedAt`
FROM `Pickups`;

CREATE OR REPLACE VIEW `vw_PickupEvents` AS
SELECT
  JSON_VALUE(`Data`, '$.EventID') AS `EventID`,
  NULLIF(JSON_VALUE(`Data`, '$.PickupID'), '') AS `PickupID`,
  JSON_VALUE(`Data`, '$.Type') AS `Type`,
  NULLIF(JSON_VALUE(`Data`, '$.UserID'), '') AS `UserID`,
  JSON_VALUE(`Data`, '$.Role') AS `Role`,
  JSON_VALUE(`Data`, '$.Details') AS `Details`,
  CASE WHEN JSON_VALUE(`Data`, '$.At') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.At'), 1, 19), 'T', ' ') AS DATETIME) END AS `At`
FROM `PickupEvents`;

CREATE OR REPLACE VIEW `vw_Incidents` AS
SELECT
  JSON_VALUE(`Data`, '$.IncidentID') AS `IncidentID`,
  NULLIF(JSON_VALUE(`Data`, '$.StudentID'), '') AS `StudentID`,
  NULLIF(JSON_VALUE(`Data`, '$.ClassID'), '') AS `ClassID`,
  JSON_VALUE(`Data`, '$.Type') AS `Type`,
  JSON_VALUE(`Data`, '$.Severity') AS `Severity`,
  JSON_VALUE(`Data`, '$.Location') AS `Location`,
  JSON_VALUE(`Data`, '$.Description') AS `Description`,
  JSON_VALUE(`Data`, '$.Action') AS `Action`,
  JSON_VALUE(`Data`, '$.Photo') AS `Photo`,
  JSON_VALUE(`Data`, '$.ReportedBy') AS `ReportedBy`,
  JSON_VALUE(`Data`, '$.ReporterName') AS `ReporterName`,
  CASE WHEN JSON_VALUE(`Data`, '$.At') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.At'), 1, 19), 'T', ' ') AS DATETIME) END AS `At`,
  JSON_VALUE(`Data`, '$.ParentCalled') AS `ParentCalled`,
  CASE WHEN JSON_VALUE(`Data`, '$.ParentNotifiedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ParentNotifiedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ParentNotifiedAt`,
  CASE WHEN JSON_VALUE(`Data`, '$.AckAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.AckAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `AckAt`,
  JSON_VALUE(`Data`, '$.AckNote') AS `AckNote`,
  JSON_VALUE(`Data`, '$.Status') AS `Status`,
  JSON_VALUE(`Data`, '$.ManagerNote') AS `ManagerNote`,
  CASE WHEN JSON_VALUE(`Data`, '$.ClosedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.ClosedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `ClosedAt`
FROM `Incidents`;

CREATE OR REPLACE VIEW `vw_HealthProfiles` AS
SELECT
  JSON_VALUE(`Data`, '$.StudentID') AS `StudentID`,
  JSON_VALUE(`Data`, '$.Conditions') AS `Conditions`,
  JSON_VALUE(`Data`, '$.Medications') AS `Medications`,
  JSON_VALUE(`Data`, '$.BloodType') AS `BloodType`,
  JSON_VALUE(`Data`, '$.DoctorName') AS `DoctorName`,
  JSON_VALUE(`Data`, '$.DoctorPhone') AS `DoctorPhone`,
  JSON_VALUE(`Data`, '$.EmergencyName') AS `EmergencyName`,
  JSON_VALUE(`Data`, '$.EmergencyPhone') AS `EmergencyPhone`,
  JSON_VALUE(`Data`, '$.Notes') AS `Notes`,
  CASE WHEN JSON_VALUE(`Data`, '$.UpdatedAt') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(JSON_VALUE(`Data`, '$.UpdatedAt'), 1, 19), 'T', ' ') AS DATETIME) END AS `UpdatedAt`,
  JSON_VALUE(`Data`, '$.UpdatedBy') AS `UpdatedBy`
FROM `HealthProfiles`;

