-- ============================================================================
-- شمای رابطه‌ایِ کامل (جدول‌های r_*) با PK/FK/Index — خودکار از scripts/generate-sql.js.
-- ابتدا database/views.sql را اجرا کنید؛ سپس این فایل را (هر بار که خواستید کپی تازه بگیرید، امن و تکرارپذیر است).
-- ============================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `r_HealthProfiles`;
DROP TABLE IF EXISTS `r_Incidents`;
DROP TABLE IF EXISTS `r_PickupEvents`;
DROP TABLE IF EXISTS `r_Pickups`;
DROP TABLE IF EXISTS `r_PickupPeople`;
DROP TABLE IF EXISTS `r_PushSubscriptions`;
DROP TABLE IF EXISTS `r_Settings`;
DROP TABLE IF EXISTS `r_BulkCharges`;
DROP TABLE IF EXISTS `r_ConsentAudit`;
DROP TABLE IF EXISTS `r_ConsentTemplates`;
DROP TABLE IF EXISTS `r_ConsentSignatures`;
DROP TABLE IF EXISTS `r_ConsentForms`;
DROP TABLE IF EXISTS `r_ContractSignatures`;
DROP TABLE IF EXISTS `r_Signatures`;
DROP TABLE IF EXISTS `r_NotifyLinks`;
DROP TABLE IF EXISTS `r_GrowthReports`;
DROP TABLE IF EXISTS `r_AlbumComments`;
DROP TABLE IF EXISTS `r_AlbumLikes`;
DROP TABLE IF EXISTS `r_ClassAlbum`;
DROP TABLE IF EXISTS `r_MessageFlags`;
DROP TABLE IF EXISTS `r_AnnouncementReads`;
DROP TABLE IF EXISTS `r_MessageTemplates`;
DROP TABLE IF EXISTS `r_ConvState`;
DROP TABLE IF EXISTS `r_DirectMessages`;
DROP TABLE IF EXISTS `r_Announcements`;
DROP TABLE IF EXISTS `r_PaypingPending`;
DROP TABLE IF EXISTS `r_GrowthLogs`;
DROP TABLE IF EXISTS `r_SkillHistory`;
DROP TABLE IF EXISTS `r_SkillPrereq`;
DROP TABLE IF EXISTS `r_SkillPortfolio`;
DROP TABLE IF EXISTS `r_OtherIncome`;
DROP TABLE IF EXISTS `r_Salaries`;
DROP TABLE IF EXISTS `r_Expenses`;
DROP TABLE IF EXISTS `r_Enrollments`;
DROP TABLE IF EXISTS `r_HomeFeedback`;
DROP TABLE IF EXISTS `r_Reports`;
DROP TABLE IF EXISTS `r_Attendance`;
DROP TABLE IF EXISTS `r_Logs`;
DROP TABLE IF EXISTS `r_Sessions`;
DROP TABLE IF EXISTS `r_News`;
DROP TABLE IF EXISTS `r_OnlinePayments`;
DROP TABLE IF EXISTS `r_PaymentRequests`;
DROP TABLE IF EXISTS `r_PaymentAllocations`;
DROP TABLE IF EXISTS `r_Payments`;
DROP TABLE IF EXISTS `r_InstallmentPlans`;
DROP TABLE IF EXISTS `r_Tuitions`;
DROP TABLE IF EXISTS `r_StaffProfiles`;
DROP TABLE IF EXISTS `r_StudentProfiles`;
DROP TABLE IF EXISTS `r_Students`;
DROP TABLE IF EXISTS `r_Teachers`;
DROP TABLE IF EXISTS `r_Classes`;
DROP TABLE IF EXISTS `r_Users`;

CREATE TABLE `r_Users` (
  `UserID` VARCHAR(64) NOT NULL,
  `Username` VARCHAR(255) NULL,
  `PasswordHash` VARCHAR(255) NULL,
  `Salt` VARCHAR(255) NULL,
  `Role` VARCHAR(40) NULL,
  `FullName` VARCHAR(255) NULL,
  `LinkedID` VARCHAR(64) NULL,
  `Status` VARCHAR(40) NULL,
  `CreatedAt` DATETIME NULL,
  `LastLogin` VARCHAR(255) NULL,
  `ProfileImageUrl` VARCHAR(255) NULL,
  `FailedLoginCount` VARCHAR(255) NULL,
  `LockedUntil` VARCHAR(255) NULL,
  `MustChangePassword` VARCHAR(255) NULL,
  `ProfilePhotoSource` VARCHAR(255) NULL,
  `ChildPhotoFromParent` VARCHAR(255) NULL,
  PRIMARY KEY (`UserID`),
  KEY `ix_Users_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Classes` (
  `ClassID` VARCHAR(64) NOT NULL,
  `ClassName` VARCHAR(255) NULL,
  `Capacity` VARCHAR(255) NULL,
  `TeacherID` VARCHAR(64) NULL,
  PRIMARY KEY (`ClassID`),
  KEY `ix_Classes_TeacherID` (`TeacherID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Teachers` (
  `TeacherID` VARCHAR(64) NOT NULL,
  `FullName` VARCHAR(255) NULL,
  `Phone` VARCHAR(255) NULL,
  `ClassID` VARCHAR(64) NULL,
  `Specialty` VARCHAR(255) NULL,
  `HireDate` DATETIME NULL,
  `Status` VARCHAR(40) NULL,
  `NationalID` VARCHAR(64) NULL,
  `ImageUrl` VARCHAR(255) NULL,
  `HireDateJ` CHAR(10) NULL,
  PRIMARY KEY (`TeacherID`),
  KEY `ix_Teachers_ClassID` (`ClassID`),
  KEY `ix_Teachers_Status` (`Status`),
  CONSTRAINT `fk_Teachers_ClassID` FOREIGN KEY (`ClassID`) REFERENCES `r_Classes` (`ClassID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Students` (
  `StudentID` VARCHAR(64) NOT NULL,
  `FullName` VARCHAR(255) NULL,
  `BirthDate` DATETIME NULL,
  `ClassID` VARCHAR(64) NULL,
  `ParentUserID` VARCHAR(64) NULL,
  `ParentName` VARCHAR(255) NULL,
  `ParentPhone` VARCHAR(255) NULL,
  `Allergies` TEXT NULL,
  `Notes` TEXT NULL,
  `EnrollDate` DATETIME NULL,
  `Status` VARCHAR(40) NULL,
  `NationalID` VARCHAR(64) NULL,
  `ImageUrl` VARCHAR(255) NULL,
  `Gender` VARCHAR(40) NULL,
  `Nationality` VARCHAR(40) NULL,
  `FatherName` VARCHAR(255) NULL,
  `MotherName` VARCHAR(255) NULL,
  `BirthCertNo` VARCHAR(255) NULL,
  `BirthCertSerial` VARCHAR(255) NULL,
  `BirthPlace` VARCHAR(255) NULL,
  `IssuePlace` VARCHAR(255) NULL,
  `HomePhone` VARCHAR(255) NULL,
  `PostalCode` VARCHAR(255) NULL,
  `Address` TEXT NULL,
  `BirthDateJ` CHAR(10) NULL,
  `EnrollDateJ` CHAR(10) NULL,
  PRIMARY KEY (`StudentID`),
  KEY `ix_Students_ClassID` (`ClassID`),
  KEY `ix_Students_Status` (`Status`),
  CONSTRAINT `fk_Students_ClassID` FOREIGN KEY (`ClassID`) REFERENCES `r_Classes` (`ClassID`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_Students_ParentUserID` FOREIGN KEY (`ParentUserID`) REFERENCES `r_Users` (`UserID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_StudentProfiles` (
  `StudentID` VARCHAR(64) NOT NULL,
  `FatherNationalID` VARCHAR(64) NULL,
  `FatherJob` VARCHAR(255) NULL,
  `FatherEducation` VARCHAR(255) NULL,
  `FatherMobile` VARCHAR(255) NULL,
  `FatherWorkPhone` VARCHAR(255) NULL,
  `FatherWorkAddress` TEXT NULL,
  `MotherNationalID` VARCHAR(64) NULL,
  `MotherJob` VARCHAR(255) NULL,
  `MotherEducation` VARCHAR(255) NULL,
  `MotherMobile` VARCHAR(255) NULL,
  `MotherWorkPhone` VARCHAR(255) NULL,
  `MotherWorkAddress` TEXT NULL,
  `ShadPhone` VARCHAR(255) NULL,
  `ShadOwner` VARCHAR(255) NULL,
  `Province` VARCHAR(255) NULL,
  `City` VARCHAR(255) NULL,
  `Neighborhood` VARCHAR(255) NULL,
  `HomeAddress` TEXT NULL,
  `HomeLandmark` TEXT NULL,
  `EmergencyName` VARCHAR(255) NULL,
  `EmergencyRelation` VARCHAR(255) NULL,
  `EmergencyPhone` VARCHAR(255) NULL,
  `AuthorizedPickup` TEXT NULL,
  `LivesWith` VARCHAR(40) NULL,
  `SiblingsCount` INT NULL,
  `BirthOrder` INT NULL,
  `PreviousSchool` VARCHAR(255) NULL,
  `BloodType` VARCHAR(40) NULL,
  `MedicalNotes` TEXT NULL,
  `ExtraNotes` TEXT NULL,
  `UpdatedAt` DATETIME NULL,
  `UpdatedAtJ` CHAR(10) NULL,
  `UpdatedBy` VARCHAR(255) NULL,
  PRIMARY KEY (`StudentID`),
  CONSTRAINT `fk_StudentProfiles_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_StaffProfiles` (
  `ProfileID` VARCHAR(64) NOT NULL,
  `PayeeType` VARCHAR(40) NULL,
  `PayeeID` VARCHAR(64) NULL,
  `MonthlySalary` BIGINT NULL,
  `PayDay` INT NULL,
  `ContractType` VARCHAR(40) NULL,
  `StartDate` DATETIME NULL,
  `StartDateJ` CHAR(10) NULL,
  `Education` VARCHAR(255) NULL,
  `FieldOfStudy` VARCHAR(255) NULL,
  `Mobile2` VARCHAR(255) NULL,
  `Address` TEXT NULL,
  `BankName` VARCHAR(255) NULL,
  `Sheba` VARCHAR(255) NULL,
  `CardNumber` VARCHAR(255) NULL,
  `Note` TEXT NULL,
  `UpdatedAt` DATETIME NULL,
  `UpdatedAtJ` CHAR(10) NULL,
  PRIMARY KEY (`ProfileID`),
  KEY `ix_StaffProfiles_PayeeID` (`PayeeID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Tuitions` (
  `TuitionID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `Title` TEXT NULL,
  `Amount` BIGINT NULL,
  `DueDate` DATETIME NULL,
  `CreatedAt` DATETIME NULL,
  `CreatedBy` VARCHAR(255) NULL,
  `CreatedByUserId` VARCHAR(64) NULL,
  `BulkChargeId` VARCHAR(64) NULL,
  `PlanID` VARCHAR(64) NULL,
  `InstallmentNo` INT NULL,
  `Category` VARCHAR(40) NULL,
  `Note` TEXT NULL,
  `DueDateJ` CHAR(10) NULL,
  `CreatedAtJ` CHAR(10) NULL,
  PRIMARY KEY (`TuitionID`),
  KEY `ix_Tuitions_StudentID` (`StudentID`),
  KEY `ix_Tuitions_Category` (`Category`),
  KEY `ix_Tuitions_DueDateJ` (`DueDateJ`),
  CONSTRAINT `fk_Tuitions_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_InstallmentPlans` (
  `PlanID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `Title` TEXT NULL,
  `TotalAmount` BIGINT NULL,
  `InstallmentCount` INT NULL,
  `StartDate` DATETIME NULL,
  `CreatedAt` DATETIME NULL,
  `CreatedByName` VARCHAR(255) NULL,
  `CreatedByUserId` VARCHAR(64) NULL,
  PRIMARY KEY (`PlanID`),
  KEY `ix_InstallmentPlans_StudentID` (`StudentID`),
  CONSTRAINT `fk_InstallmentPlans_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Payments` (
  `PaymentID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `Amount` BIGINT NULL,
  `Date` DATETIME NULL,
  `Method` VARCHAR(40) NULL,
  `Note` TEXT NULL,
  `RecordedBy` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  `Reference` VARCHAR(255) NULL,
  `Gateway` VARCHAR(40) NULL,
  `RequestID` VARCHAR(64) NULL,
  `DateJ` CHAR(10) NULL,
  `CreatedAtJ` CHAR(10) NULL,
  PRIMARY KEY (`PaymentID`),
  KEY `ix_Payments_StudentID` (`StudentID`),
  KEY `ix_Payments_DateJ` (`DateJ`),
  CONSTRAINT `fk_Payments_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_PaymentAllocations` (
  `AllocID` VARCHAR(64) NOT NULL,
  `PaymentID` VARCHAR(64) NULL,
  `TuitionID` VARCHAR(64) NULL,
  `StudentID` VARCHAR(64) NULL,
  `Amount` BIGINT NULL,
  `CreatedAt` DATETIME NULL,
  `CreatedAtJ` CHAR(10) NULL,
  PRIMARY KEY (`AllocID`),
  KEY `ix_PaymentAllocations_PaymentID` (`PaymentID`),
  KEY `ix_PaymentAllocations_TuitionID` (`TuitionID`),
  KEY `ix_PaymentAllocations_StudentID` (`StudentID`),
  CONSTRAINT `fk_PaymentAllocations_PaymentID` FOREIGN KEY (`PaymentID`) REFERENCES `r_Payments` (`PaymentID`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentAllocations_TuitionID` FOREIGN KEY (`TuitionID`) REFERENCES `r_Tuitions` (`TuitionID`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentAllocations_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_PaymentRequests` (
  `RequestID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `StudentName` VARCHAR(255) NULL,
  `Amount` BIGINT NULL,
  `Method` VARCHAR(40) NULL,
  `ReceiptImageUrl` VARCHAR(255) NULL,
  `TrackingRef` VARCHAR(255) NULL,
  `Note` TEXT NULL,
  `Status` VARCHAR(40) NULL,
  `SubmittedAt` DATETIME NULL,
  `ReviewedBy` VARCHAR(255) NULL,
  `ReviewedAt` DATETIME NULL,
  `ReviewNote` TEXT NULL,
  `LinkedPaymentId` VARCHAR(64) NULL,
  `PaidDate` DATETIME NULL,
  `PaidDateJ` CHAR(10) NULL,
  `AllocationsJson` LONGTEXT NULL,
  `SubmittedAtJ` CHAR(10) NULL,
  `ReviewedAtJ` CHAR(10) NULL,
  PRIMARY KEY (`RequestID`),
  KEY `ix_PaymentRequests_StudentID` (`StudentID`),
  KEY `ix_PaymentRequests_Status` (`Status`),
  CONSTRAINT `fk_PaymentRequests_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_OnlinePayments` (
  `TxnID` VARCHAR(64) NOT NULL,
  `Gateway` VARCHAR(40) NULL,
  `Authority` VARCHAR(255) NULL,
  `StudentID` VARCHAR(64) NULL,
  `StudentName` VARCHAR(255) NULL,
  `UserID` VARCHAR(64) NULL,
  `Amount` BIGINT NULL,
  `ItemsJson` LONGTEXT NULL,
  `Description` TEXT NULL,
  `Status` VARCHAR(40) NULL,
  `RefID` VARCHAR(64) NULL,
  `CardPan` VARCHAR(255) NULL,
  `Mobile` VARCHAR(255) NULL,
  `PaymentID` VARCHAR(64) NULL,
  `ErrorMessage` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  `VerifiedAt` DATETIME NULL,
  `CreatedAtJ` CHAR(10) NULL,
  `VerifiedAtJ` CHAR(10) NULL,
  PRIMARY KEY (`TxnID`),
  KEY `ix_OnlinePayments_StudentID` (`StudentID`),
  KEY `ix_OnlinePayments_UserID` (`UserID`),
  KEY `ix_OnlinePayments_Status` (`Status`),
  KEY `ix_OnlinePayments_PaymentID` (`PaymentID`),
  CONSTRAINT `fk_OnlinePayments_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_News` (
  `NewsID` VARCHAR(64) NOT NULL,
  `Title` TEXT NULL,
  `Content` TEXT NULL,
  `Category` VARCHAR(40) NULL,
  `PublishDate` DATETIME NULL,
  `Author` VARCHAR(255) NULL,
  `Status` VARCHAR(40) NULL,
  `ImageUrls` VARCHAR(255) NULL,
  PRIMARY KEY (`NewsID`),
  KEY `ix_News_Category` (`Category`),
  KEY `ix_News_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Sessions` (
  `Token` VARCHAR(64) NOT NULL,
  `UserID` VARCHAR(64) NULL,
  `Role` VARCHAR(40) NULL,
  `FullName` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  `ExpiresAt` DATETIME NULL,
  `LastActiveAt` DATETIME NULL,
  PRIMARY KEY (`Token`),
  KEY `ix_Sessions_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Logs` (
  `LogID` VARCHAR(64) NOT NULL,
  `UserID` VARCHAR(64) NULL,
  `Username` VARCHAR(255) NULL,
  `Action` VARCHAR(255) NULL,
  `Timestamp` DATETIME NULL,
  `Details` VARCHAR(255) NULL,
  PRIMARY KEY (`LogID`),
  KEY `ix_Logs_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Attendance` (
  `AttendanceID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `Date` DATETIME NULL,
  `Status` VARCHAR(40) NULL,
  `RecordedBy` VARCHAR(255) NULL,
  `Notes` TEXT NULL,
  PRIMARY KEY (`AttendanceID`),
  KEY `ix_Attendance_StudentID` (`StudentID`),
  KEY `ix_Attendance_Status` (`Status`),
  CONSTRAINT `fk_Attendance_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Reports` (
  `ReportID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `Date` DATETIME NULL,
  `Mood` VARCHAR(40) NULL,
  `Meal` VARCHAR(255) NULL,
  `Sleep` VARCHAR(255) NULL,
  `Activities` VARCHAR(255) NULL,
  `SkillsNotes` TEXT NULL,
  `TeacherID` VARCHAR(64) NULL,
  `CreatedAt` DATETIME NULL,
  `PublicVisible` VARCHAR(255) NULL,
  `Narrative` VARCHAR(255) NULL,
  `HomeTip` VARCHAR(255) NULL,
  PRIMARY KEY (`ReportID`),
  KEY `ix_Reports_StudentID` (`StudentID`),
  KEY `ix_Reports_TeacherID` (`TeacherID`),
  CONSTRAINT `fk_Reports_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_HomeFeedback` (
  `FeedbackID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `Date` DATETIME NULL,
  `Mood` VARCHAR(40) NULL,
  `Traits` VARCHAR(255) NULL,
  `Note` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`FeedbackID`),
  KEY `ix_HomeFeedback_StudentID` (`StudentID`),
  CONSTRAINT `fk_HomeFeedback_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Enrollments` (
  `EnrollmentID` VARCHAR(64) NOT NULL,
  `FullName` VARCHAR(255) NULL,
  `Phone` VARCHAR(255) NULL,
  `Course` VARCHAR(255) NULL,
  `Note` TEXT NULL,
  `SubmittedAt` DATETIME NULL,
  `Status` VARCHAR(40) NULL,
  PRIMARY KEY (`EnrollmentID`),
  KEY `ix_Enrollments_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Expenses` (
  `ExpenseID` VARCHAR(64) NOT NULL,
  `Title` TEXT NULL,
  `Category` VARCHAR(40) NULL,
  `Amount` BIGINT NULL,
  `Date` DATETIME NULL,
  `Note` TEXT NULL,
  `RecordedBy` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  `Payee` VARCHAR(255) NULL,
  `PayMethod` VARCHAR(255) NULL,
  `Reference` VARCHAR(255) NULL,
  `DateJ` CHAR(10) NULL,
  PRIMARY KEY (`ExpenseID`),
  KEY `ix_Expenses_Category` (`Category`),
  KEY `ix_Expenses_DateJ` (`DateJ`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Salaries` (
  `SalaryID` VARCHAR(64) NOT NULL,
  `TeacherID` VARCHAR(64) NULL,
  `TeacherName` VARCHAR(255) NULL,
  `Amount` BIGINT NULL,
  `ForMonth` VARCHAR(10) NULL,
  `Date` DATETIME NULL,
  `Note` TEXT NULL,
  `RecordedBy` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  `PayeeType` VARCHAR(40) NULL,
  `PayeeID` VARCHAR(64) NULL,
  `BaseAmount` BIGINT NULL,
  `Bonus` BIGINT NULL,
  `Deduction` BIGINT NULL,
  `Method` VARCHAR(40) NULL,
  `Reference` VARCHAR(255) NULL,
  `DateJ` CHAR(10) NULL,
  PRIMARY KEY (`SalaryID`),
  KEY `ix_Salaries_TeacherID` (`TeacherID`),
  KEY `ix_Salaries_ForMonth` (`ForMonth`),
  KEY `ix_Salaries_PayeeID` (`PayeeID`),
  KEY `ix_Salaries_DateJ` (`DateJ`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_OtherIncome` (
  `IncomeID` VARCHAR(64) NOT NULL,
  `Title` TEXT NULL,
  `Category` VARCHAR(40) NULL,
  `Amount` BIGINT NULL,
  `Date` DATETIME NULL,
  `Note` TEXT NULL,
  `RecordedBy` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  `Source` VARCHAR(255) NULL,
  `PayMethod` VARCHAR(255) NULL,
  `Reference` VARCHAR(255) NULL,
  `DateJ` CHAR(10) NULL,
  PRIMARY KEY (`IncomeID`),
  KEY `ix_OtherIncome_Category` (`Category`),
  KEY `ix_OtherIncome_DateJ` (`DateJ`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_SkillPortfolio` (
  `RowID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `SkillKey` VARCHAR(255) NULL,
  `Status` VARCHAR(40) NULL,
  `UpdatedAt` DATETIME NULL,
  `UpdatedBy` VARCHAR(255) NULL,
  PRIMARY KEY (`RowID`),
  KEY `ix_SkillPortfolio_StudentID` (`StudentID`),
  KEY `ix_SkillPortfolio_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_SkillPrereq` (
  `RowID` VARCHAR(64) NOT NULL,
  `SkillKey` VARCHAR(255) NULL,
  `ReqKey` VARCHAR(255) NULL,
  `Kind` VARCHAR(40) NULL,
  `UpdatedAt` DATETIME NULL,
  `UpdatedBy` VARCHAR(255) NULL,
  PRIMARY KEY (`RowID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_SkillHistory` (
  `RowID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `SkillKey` VARCHAR(255) NULL,
  `FromStatus` VARCHAR(255) NULL,
  `ToStatus` VARCHAR(255) NULL,
  `At` DATETIME NULL,
  `By` VARCHAR(255) NULL,
  PRIMARY KEY (`RowID`),
  KEY `ix_SkillHistory_StudentID` (`StudentID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_GrowthLogs` (
  `LogID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `TeacherID` VARCHAR(64) NULL,
  `Date` DATETIME NULL,
  `Area` VARCHAR(255) NULL,
  `DurationMinutes` VARCHAR(255) NULL,
  `Note` TEXT NULL,
  `IsTalentNote` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`LogID`),
  KEY `ix_GrowthLogs_StudentID` (`StudentID`),
  KEY `ix_GrowthLogs_TeacherID` (`TeacherID`),
  CONSTRAINT `fk_GrowthLogs_StudentID` FOREIGN KEY (`StudentID`) REFERENCES `r_Students` (`StudentID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_PaypingPending` (
  `Code` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `StudentName` VARCHAR(255) NULL,
  `UserId` VARCHAR(64) NULL,
  `Amount` BIGINT NULL,
  `ClientRefId` VARCHAR(64) NULL,
  `CreatedAt` DATETIME NULL,
  `Status` VARCHAR(40) NULL,
  PRIMARY KEY (`Code`),
  KEY `ix_PaypingPending_StudentID` (`StudentID`),
  KEY `ix_PaypingPending_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Announcements` (
  `AnnouncementID` VARCHAR(64) NOT NULL,
  `AuthorUserID` VARCHAR(64) NULL,
  `AuthorRole` VARCHAR(255) NULL,
  `AuthorName` VARCHAR(255) NULL,
  `Scope` VARCHAR(40) NULL,
  `ScopeId` VARCHAR(64) NULL,
  `ScopeLabel` VARCHAR(255) NULL,
  `Title` TEXT NULL,
  `Body` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  `Priority` VARCHAR(255) NULL,
  `Pinned` VARCHAR(255) NULL,
  `Status` VARCHAR(40) NULL,
  `ScheduledAt` DATETIME NULL,
  `ReviewNote` TEXT NULL,
  `ReviewedBy` VARCHAR(255) NULL,
  `ReviewedAt` DATETIME NULL,
  PRIMARY KEY (`AnnouncementID`),
  KEY `ix_Announcements_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_DirectMessages` (
  `MessageID` VARCHAR(64) NOT NULL,
  `FromUserId` VARCHAR(64) NULL,
  `FromRole` VARCHAR(255) NULL,
  `FromName` VARCHAR(255) NULL,
  `ToUserId` VARCHAR(64) NULL,
  `ToRole` VARCHAR(255) NULL,
  `ToName` VARCHAR(255) NULL,
  `Body` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  `IsRead` VARCHAR(255) NULL,
  `Priority` VARCHAR(255) NULL,
  `Status` VARCHAR(40) NULL,
  `ScheduledAt` DATETIME NULL,
  `Deleted` VARCHAR(255) NULL,
  `Reactions` VARCHAR(255) NULL,
  `ModeratedBy` VARCHAR(255) NULL,
  PRIMARY KEY (`MessageID`),
  KEY `ix_DirectMessages_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_ConvState` (
  `StateID` VARCHAR(64) NOT NULL,
  `UserID` VARCHAR(64) NULL,
  `OtherUserID` VARCHAR(64) NULL,
  `Pinned` VARCHAR(255) NULL,
  `Archived` VARCHAR(255) NULL,
  `Draft` VARCHAR(255) NULL,
  `DraftAt` DATETIME NULL,
  `MarkedUnread` VARCHAR(255) NULL,
  `UpdatedAt` DATETIME NULL,
  PRIMARY KEY (`StateID`),
  KEY `ix_ConvState_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_MessageTemplates` (
  `TemplateID` VARCHAR(64) NOT NULL,
  `OwnerUserID` VARCHAR(64) NULL,
  `OwnerName` VARCHAR(255) NULL,
  `Title` TEXT NULL,
  `Body` TEXT NULL,
  `Category` VARCHAR(40) NULL,
  `Shared` VARCHAR(255) NULL,
  `Uses` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`TemplateID`),
  KEY `ix_MessageTemplates_Category` (`Category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_AnnouncementReads` (
  `ReadID` VARCHAR(64) NOT NULL,
  `AnnouncementID` VARCHAR(64) NULL,
  `UserID` VARCHAR(64) NULL,
  `ReadAt` DATETIME NULL,
  `AckAt` DATETIME NULL,
  PRIMARY KEY (`ReadID`),
  KEY `ix_AnnouncementReads_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_MessageFlags` (
  `FlagID` VARCHAR(64) NOT NULL,
  `MessageID` VARCHAR(64) NULL,
  `AnnouncementID` VARCHAR(64) NULL,
  `ReporterUserID` VARCHAR(64) NULL,
  `ReporterName` VARCHAR(255) NULL,
  `ReporterRole` VARCHAR(255) NULL,
  `Reason` TEXT NULL,
  `Status` VARCHAR(40) NULL,
  `Resolution` VARCHAR(255) NULL,
  `ResolvedBy` VARCHAR(255) NULL,
  `ResolvedAt` DATETIME NULL,
  `CreatedAt` DATETIME NULL,
  `UserA` VARCHAR(255) NULL,
  `UserB` VARCHAR(255) NULL,
  PRIMARY KEY (`FlagID`),
  KEY `ix_MessageFlags_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_ClassAlbum` (
  `PostID` VARCHAR(64) NOT NULL,
  `Scope` VARCHAR(40) NULL,
  `ScopeId` VARCHAR(64) NULL,
  `TeacherUserID` VARCHAR(64) NULL,
  `TeacherName` VARCHAR(255) NULL,
  `ImageUrl` VARCHAR(255) NULL,
  `Caption` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  `PublicVisible` VARCHAR(255) NULL,
  `Status` VARCHAR(40) NULL,
  `Tags` VARCHAR(255) NULL,
  `AlbumID` VARCHAR(64) NULL,
  `AlbumTitle` TEXT NULL,
  `ReviewNote` TEXT NULL,
  `ReviewedBy` VARCHAR(255) NULL,
  `ReviewedAt` DATETIME NULL,
  PRIMARY KEY (`PostID`),
  KEY `ix_ClassAlbum_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_AlbumLikes` (
  `LikeID` VARCHAR(64) NOT NULL,
  `PostID` VARCHAR(64) NULL,
  `UserID` VARCHAR(64) NULL,
  `UserRole` VARCHAR(255) NULL,
  `UserName` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  `Reaction` VARCHAR(255) NULL,
  PRIMARY KEY (`LikeID`),
  KEY `ix_AlbumLikes_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_AlbumComments` (
  `CommentID` VARCHAR(64) NOT NULL,
  `PostID` VARCHAR(64) NULL,
  `UserID` VARCHAR(64) NULL,
  `UserRole` VARCHAR(255) NULL,
  `UserName` VARCHAR(255) NULL,
  `Body` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`CommentID`),
  KEY `ix_AlbumComments_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_GrowthReports` (
  `ReportID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `StudentName` VARCHAR(255) NULL,
  `ClassID` VARCHAR(64) NULL,
  `TeacherUserID` VARCHAR(64) NULL,
  `TeacherName` VARCHAR(255) NULL,
  `PeriodLabel` VARCHAR(255) NULL,
  `ReportText` TEXT NULL,
  `PhotoUrlsJson` LONGTEXT NULL,
  `Status` VARCHAR(40) NULL,
  `CreatedAt` DATETIME NULL,
  `SubmittedAt` DATETIME NULL,
  `ReviewedBy` VARCHAR(255) NULL,
  `ReviewedAt` DATETIME NULL,
  `ReviewNote` TEXT NULL,
  `ParentEditedText` TEXT NULL,
  `ParentEditedAt` DATETIME NULL,
  PRIMARY KEY (`ReportID`),
  KEY `ix_GrowthReports_StudentID` (`StudentID`),
  KEY `ix_GrowthReports_ClassID` (`ClassID`),
  KEY `ix_GrowthReports_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_NotifyLinks` (
  `LinkID` VARCHAR(64) NOT NULL,
  `UserID` VARCHAR(64) NULL,
  `Channel` VARCHAR(255) NULL,
  `ChatID` VARCHAR(64) NULL,
  `LinkedAt` DATETIME NULL,
  PRIMARY KEY (`LinkID`),
  KEY `ix_NotifyLinks_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Signatures` (
  `UserID` VARCHAR(64) NOT NULL,
  `SignatureUrl` VARCHAR(255) NULL,
  `UpdatedAt` DATETIME NULL,
  `Mode` VARCHAR(255) NULL,
  PRIMARY KEY (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_ContractSignatures` (
  `ID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `ContractType` VARCHAR(40) NULL,
  `SignedByUserId` VARCHAR(64) NULL,
  `SignedByName` VARCHAR(255) NULL,
  `SignatureUrlSnapshot` VARCHAR(255) NULL,
  `SignedAt` DATETIME NULL,
  `StaffSignatureSnapshot` VARCHAR(255) NULL,
  `StaffStampSnapshot` VARCHAR(255) NULL,
  `StaffFrozen` VARCHAR(255) NULL,
  PRIMARY KEY (`ID`),
  KEY `ix_ContractSignatures_StudentID` (`StudentID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_ConsentForms` (
  `ID` VARCHAR(64) NOT NULL,
  `Title` TEXT NULL,
  `BodyText` TEXT NULL,
  `ScopeType` VARCHAR(40) NULL,
  `ScopeId` VARCHAR(64) NULL,
  `ScopeLabel` VARCHAR(255) NULL,
  `CreatedByUserId` VARCHAR(64) NULL,
  `CreatedByName` VARCHAR(255) NULL,
  `CreatedByRole` VARCHAR(255) NULL,
  `Status` VARCHAR(40) NULL,
  `ApprovedByUserId` VARCHAR(64) NULL,
  `ApprovedByName` VARCHAR(255) NULL,
  `ApprovedAt` DATETIME NULL,
  `RejectionNote` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  `Category` VARCHAR(40) NULL,
  `ScopeIds` VARCHAR(255) NULL,
  `Clauses` VARCHAR(255) NULL,
  `Deadline` VARCHAR(255) NULL,
  `AllowDecline` VARCHAR(255) NULL,
  `Archived` VARCHAR(255) NULL,
  `ArchivedAt` DATETIME NULL,
  `PublishedAt` DATETIME NULL,
  `UpdatedAt` DATETIME NULL,
  `TemplateId` VARCHAR(64) NULL,
  `LastRemindAt` DATETIME NULL,
  PRIMARY KEY (`ID`),
  KEY `ix_ConsentForms_Status` (`Status`),
  KEY `ix_ConsentForms_Category` (`Category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_ConsentSignatures` (
  `ID` VARCHAR(64) NOT NULL,
  `ConsentFormId` VARCHAR(64) NULL,
  `StudentId` VARCHAR(64) NULL,
  `SignedByUserId` VARCHAR(64) NULL,
  `SignedByName` VARCHAR(255) NULL,
  `SignatureUrlSnapshot` VARCHAR(255) NULL,
  `ParentNote` TEXT NULL,
  `SignedAt` DATETIME NULL,
  `Decision` VARCHAR(40) NULL,
  `ViewedAt` DATETIME NULL,
  `ClauseAcks` VARCHAR(255) NULL,
  `RemindedAt` DATETIME NULL,
  `RemindCount` VARCHAR(255) NULL,
  `StaffSignatureSnapshot` VARCHAR(255) NULL,
  `StaffStampSnapshot` VARCHAR(255) NULL,
  `StaffFrozen` VARCHAR(255) NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_ConsentTemplates` (
  `TemplateID` VARCHAR(64) NOT NULL,
  `OwnerUserID` VARCHAR(64) NULL,
  `OwnerName` VARCHAR(255) NULL,
  `Title` TEXT NULL,
  `BodyText` TEXT NULL,
  `Category` VARCHAR(40) NULL,
  `Clauses` VARCHAR(255) NULL,
  `AllowDecline` VARCHAR(255) NULL,
  `Shared` VARCHAR(255) NULL,
  `Uses` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`TemplateID`),
  KEY `ix_ConsentTemplates_Category` (`Category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_ConsentAudit` (
  `AuditID` VARCHAR(64) NOT NULL,
  `FormID` VARCHAR(64) NULL,
  `FormTitle` TEXT NULL,
  `StudentID` VARCHAR(64) NULL,
  `StudentName` VARCHAR(255) NULL,
  `Action` VARCHAR(255) NULL,
  `ActorUserID` VARCHAR(64) NULL,
  `ActorName` VARCHAR(255) NULL,
  `ActorRole` VARCHAR(255) NULL,
  `Detail` VARCHAR(255) NULL,
  `At` DATETIME NULL,
  PRIMARY KEY (`AuditID`),
  KEY `ix_ConsentAudit_StudentID` (`StudentID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_BulkCharges` (
  `ID` VARCHAR(64) NOT NULL,
  `Title` TEXT NULL,
  `AmountPerStudent` VARCHAR(255) NULL,
  `DueDate` DATETIME NULL,
  `TargetType` VARCHAR(255) NULL,
  `TargetLabel` VARCHAR(255) NULL,
  `StudentCount` VARCHAR(255) NULL,
  `CreatedByUserId` VARCHAR(64) NULL,
  `CreatedByName` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Settings` (
  `Key` VARCHAR(64) NOT NULL,
  `Value` VARCHAR(255) NULL,
  PRIMARY KEY (`Key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_PushSubscriptions` (
  `SubID` VARCHAR(64) NOT NULL,
  `UserID` VARCHAR(64) NULL,
  `Endpoint` VARCHAR(255) NULL,
  `P256dh` VARCHAR(255) NULL,
  `Auth` VARCHAR(255) NULL,
  `UserAgent` VARCHAR(255) NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`SubID`),
  KEY `ix_PushSubscriptions_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_PickupPeople` (
  `PersonID` VARCHAR(64) NOT NULL,
  `ParentUserID` VARCHAR(64) NULL,
  `FullName` VARCHAR(255) NULL,
  `Relation` VARCHAR(255) NULL,
  `Phone` VARCHAR(255) NULL,
  `ImageUrl` VARCHAR(255) NULL,
  `IdLast4` VARCHAR(255) NULL,
  `Status` VARCHAR(40) NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`PersonID`),
  KEY `ix_PickupPeople_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Pickups` (
  `PickupID` VARCHAR(64) NOT NULL,
  `StudentIDs` VARCHAR(255) NULL,
  `ParentUserID` VARCHAR(64) NULL,
  `PersonID` VARCHAR(64) NULL,
  `PersonName` VARCHAR(255) NULL,
  `PersonRelation` VARCHAR(255) NULL,
  `PersonPhoto` LONGTEXT NULL,
  `PersonIdLast4` VARCHAR(255) NULL,
  `Code` VARCHAR(255) NULL,
  `ValidFrom` VARCHAR(255) NULL,
  `ValidTo` VARCHAR(255) NULL,
  `Status` VARCHAR(40) NULL,
  `Approval` VARCHAR(255) NULL,
  `NeedApproval` VARCHAR(255) NULL,
  `Handed` VARCHAR(255) NULL,
  `Note` TEXT NULL,
  `CreatedAt` DATETIME NULL,
  PRIMARY KEY (`PickupID`),
  KEY `ix_Pickups_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_PickupEvents` (
  `EventID` VARCHAR(64) NOT NULL,
  `PickupID` VARCHAR(64) NULL,
  `Type` VARCHAR(40) NULL,
  `UserID` VARCHAR(64) NULL,
  `Role` VARCHAR(40) NULL,
  `Details` VARCHAR(255) NULL,
  `At` DATETIME NULL,
  PRIMARY KEY (`EventID`),
  KEY `ix_PickupEvents_UserID` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_Incidents` (
  `IncidentID` VARCHAR(64) NOT NULL,
  `StudentID` VARCHAR(64) NULL,
  `ClassID` VARCHAR(64) NULL,
  `Type` VARCHAR(40) NULL,
  `Severity` VARCHAR(255) NULL,
  `Location` VARCHAR(255) NULL,
  `Description` TEXT NULL,
  `Action` VARCHAR(255) NULL,
  `Photo` LONGTEXT NULL,
  `ReportedBy` VARCHAR(255) NULL,
  `ReporterName` VARCHAR(255) NULL,
  `At` DATETIME NULL,
  `ParentCalled` VARCHAR(255) NULL,
  `ParentNotifiedAt` DATETIME NULL,
  `AckAt` DATETIME NULL,
  `AckNote` TEXT NULL,
  `Status` VARCHAR(40) NULL,
  `ManagerNote` TEXT NULL,
  `ClosedAt` DATETIME NULL,
  PRIMARY KEY (`IncidentID`),
  KEY `ix_Incidents_StudentID` (`StudentID`),
  KEY `ix_Incidents_ClassID` (`ClassID`),
  KEY `ix_Incidents_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `r_HealthProfiles` (
  `StudentID` VARCHAR(64) NOT NULL,
  `Conditions` VARCHAR(255) NULL,
  `Medications` VARCHAR(255) NULL,
  `BloodType` VARCHAR(40) NULL,
  `DoctorName` VARCHAR(255) NULL,
  `DoctorPhone` VARCHAR(255) NULL,
  `EmergencyName` VARCHAR(255) NULL,
  `EmergencyPhone` VARCHAR(255) NULL,
  `Notes` TEXT NULL,
  `UpdatedAt` DATETIME NULL,
  `UpdatedBy` VARCHAR(255) NULL,
  PRIMARY KEY (`StudentID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------- بارگذاری از ویوها -------------------------------
INSERT INTO `r_Users` SELECT * FROM `vw_Users`;
INSERT INTO `r_Classes` SELECT * FROM `vw_Classes`;
INSERT INTO `r_Teachers` SELECT * FROM `vw_Teachers`;
INSERT INTO `r_Students` SELECT * FROM `vw_Students`;
INSERT INTO `r_StudentProfiles` SELECT * FROM `vw_StudentProfiles`;
INSERT INTO `r_StaffProfiles` SELECT * FROM `vw_StaffProfiles`;
INSERT INTO `r_Tuitions` SELECT * FROM `vw_Tuitions`;
INSERT INTO `r_InstallmentPlans` SELECT * FROM `vw_InstallmentPlans`;
INSERT INTO `r_Payments` SELECT * FROM `vw_Payments`;
INSERT INTO `r_PaymentAllocations` SELECT * FROM `vw_PaymentAllocations`;
INSERT INTO `r_PaymentRequests` SELECT * FROM `vw_PaymentRequests`;
INSERT INTO `r_OnlinePayments` SELECT * FROM `vw_OnlinePayments`;
INSERT INTO `r_News` SELECT * FROM `vw_News`;
INSERT INTO `r_Sessions` SELECT * FROM `vw_Sessions`;
INSERT INTO `r_Logs` SELECT * FROM `vw_Logs`;
INSERT INTO `r_Attendance` SELECT * FROM `vw_Attendance`;
INSERT INTO `r_Reports` SELECT * FROM `vw_Reports`;
INSERT INTO `r_HomeFeedback` SELECT * FROM `vw_HomeFeedback`;
INSERT INTO `r_Enrollments` SELECT * FROM `vw_Enrollments`;
INSERT INTO `r_Expenses` SELECT * FROM `vw_Expenses`;
INSERT INTO `r_Salaries` SELECT * FROM `vw_Salaries`;
INSERT INTO `r_OtherIncome` SELECT * FROM `vw_OtherIncome`;
INSERT INTO `r_SkillPortfolio` SELECT * FROM `vw_SkillPortfolio`;
INSERT INTO `r_SkillPrereq` SELECT * FROM `vw_SkillPrereq`;
INSERT INTO `r_SkillHistory` SELECT * FROM `vw_SkillHistory`;
INSERT INTO `r_GrowthLogs` SELECT * FROM `vw_GrowthLogs`;
INSERT INTO `r_PaypingPending` SELECT * FROM `vw_PaypingPending`;
INSERT INTO `r_Announcements` SELECT * FROM `vw_Announcements`;
INSERT INTO `r_DirectMessages` SELECT * FROM `vw_DirectMessages`;
INSERT INTO `r_ConvState` SELECT * FROM `vw_ConvState`;
INSERT INTO `r_MessageTemplates` SELECT * FROM `vw_MessageTemplates`;
INSERT INTO `r_AnnouncementReads` SELECT * FROM `vw_AnnouncementReads`;
INSERT INTO `r_MessageFlags` SELECT * FROM `vw_MessageFlags`;
INSERT INTO `r_ClassAlbum` SELECT * FROM `vw_ClassAlbum`;
INSERT INTO `r_AlbumLikes` SELECT * FROM `vw_AlbumLikes`;
INSERT INTO `r_AlbumComments` SELECT * FROM `vw_AlbumComments`;
INSERT INTO `r_GrowthReports` SELECT * FROM `vw_GrowthReports`;
INSERT INTO `r_NotifyLinks` SELECT * FROM `vw_NotifyLinks`;
INSERT INTO `r_Signatures` SELECT * FROM `vw_Signatures`;
INSERT INTO `r_ContractSignatures` SELECT * FROM `vw_ContractSignatures`;
INSERT INTO `r_ConsentForms` SELECT * FROM `vw_ConsentForms`;
INSERT INTO `r_ConsentSignatures` SELECT * FROM `vw_ConsentSignatures`;
INSERT INTO `r_ConsentTemplates` SELECT * FROM `vw_ConsentTemplates`;
INSERT INTO `r_ConsentAudit` SELECT * FROM `vw_ConsentAudit`;
INSERT INTO `r_BulkCharges` SELECT * FROM `vw_BulkCharges`;
INSERT INTO `r_Settings` SELECT * FROM `vw_Settings`;
INSERT INTO `r_PushSubscriptions` SELECT * FROM `vw_PushSubscriptions`;
INSERT INTO `r_PickupPeople` SELECT * FROM `vw_PickupPeople`;
INSERT INTO `r_Pickups` SELECT * FROM `vw_Pickups`;
INSERT INTO `r_PickupEvents` SELECT * FROM `vw_PickupEvents`;
INSERT INTO `r_Incidents` SELECT * FROM `vw_Incidents`;
INSERT INTO `r_HealthProfiles` SELECT * FROM `vw_HealthProfiles`;

SET FOREIGN_KEY_CHECKS = 1;
