-- AlterTable
ALTER TABLE `ConsentRecord` MODIFY `type` ENUM('TERMS_PRIVACY', 'LOCATION_SHARING', 'AUDIO_RECORDING', 'VOICE_ACTIVATION', 'REPORT_SUBMISSION', 'REFERRAL_SHARE', 'RESPONDER_ASSIST') NOT NULL;

-- AlterTable
ALTER TABLE `DeviceSettings` ADD COLUMN `responderAssistEnabled` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `EmergencyContact` ADD COLUMN `verificationAttempts` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `EmergencyEvent` ADD COLUMN `responderAssist` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `GBVReport` ADD COLUMN `channel` VARCHAR(12) NOT NULL DEFAULT 'WEB',
    ADD COLUMN `failedLookups` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `lookupLockedUntil` DATETIME(3) NULL,
    ADD COLUMN `numericRef` VARCHAR(12) NULL;

-- AlterTable
ALTER TABLE `LocationUpdate` ADD COLUMN `areaLabelEnc` TEXT NULL,
    ADD COLUMN `isApproximate` BOOLEAN NOT NULL DEFAULT false,
    MODIFY `coordsEnc` TEXT NULL;

-- AlterTable
ALTER TABLE `Referral` MODIFY `serviceCategory` ENUM('HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY', 'GBV_ORGANIZATION') NOT NULL;

-- AlterTable
ALTER TABLE `ReferralUpdate` MODIFY `actorRole` ENUM('SURVIVOR', 'ORG_STAFF', 'ADMIN', 'RESPONDER_APPLICANT', 'VERIFIED_VOLUNTEER', 'SUPPORT_WORKER') NOT NULL;

-- AlterTable
ALTER TABLE `Role` MODIFY `name` ENUM('SURVIVOR', 'ORG_STAFF', 'ADMIN', 'RESPONDER_APPLICANT', 'VERIFIED_VOLUNTEER', 'SUPPORT_WORKER') NOT NULL;

-- AlterTable
ALTER TABLE `SupportOrganization` ADD COLUMN `accessibilityInfo` VARCHAR(255) NULL,
    ADD COLUMN `addressPublic` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `hoursVerified` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `latitude` DOUBLE NULL,
    ADD COLUMN `longitude` DOUBLE NULL,
    MODIFY `category` ENUM('HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY', 'GBV_ORGANIZATION') NOT NULL;

-- CreateTable
CREATE TABLE `ResponderProfile` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `type` ENUM('VOLUNTEER', 'SUPPORT_WORKER') NOT NULL,
    `status` ENUM('APPLIED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED', 'REVOKED') NOT NULL DEFAULT 'APPLIED',
    `organizationId` CHAR(36) NULL,
    `qualificationsEnc` TEXT NULL,
    `trainingStatus` ENUM('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED') NOT NULL DEFAULT 'NOT_STARTED',
    `trainingCompletedAt` DATETIME(3) NULL,
    `serviceAreas` JSON NOT NULL,
    `languages` JSON NOT NULL,
    `availabilityNotes` VARCHAR(255) NULL,
    `confidentialityAgreedAt` DATETIME(3) NOT NULL,
    `boundariesAgreedAt` DATETIME(3) NOT NULL,
    `identityVerifiedAt` DATETIME(3) NULL,
    `reviewedById` CHAR(36) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `decisionReason` VARCHAR(255) NULL,
    `verificationExpiresAt` DATETIME(3) NULL,
    `isAvailable` BOOLEAN NOT NULL DEFAULT false,
    `availableUntil` DATETIME(3) NULL,
    `baseLocationEnc` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ResponderProfile_userId_key`(`userId`),
    INDEX `ResponderProfile_status_isAvailable_idx`(`status`, `isAvailable`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ResponderAssignment` (
    `id` CHAR(36) NOT NULL,
    `eventId` CHAR(36) NOT NULL,
    `responderId` CHAR(36) NOT NULL,
    `status` ENUM('OFFERED', 'ACCEPTED', 'DECLINED', 'EN_ROUTE', 'SUPPORTING', 'COMPLETED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'OFFERED',
    `distanceKm` DOUBLE NULL,
    `isSimulated` BOOLEAN NOT NULL DEFAULT false,
    `offeredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `respondedAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ResponderAssignment_responderId_status_idx`(`responderId`, `status`),
    INDEX `ResponderAssignment_eventId_status_idx`(`eventId`, `status`),
    UNIQUE INDEX `ResponderAssignment_eventId_responderId_key`(`eventId`, `responderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SafetyPlan` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `contentEnc` TEXT NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SafetyPlan_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CallbackRequest` (
    `id` CHAR(36) NOT NULL,
    `phoneEnc` TEXT NOT NULL,
    `phoneHash` CHAR(64) NOT NULL,
    `language` VARCHAR(5) NOT NULL,
    `topic` VARCHAR(20) NOT NULL,
    `channel` VARCHAR(10) NOT NULL,
    `status` ENUM('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `isSimulated` BOOLEAN NOT NULL DEFAULT false,
    `handledById` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CallbackRequest_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `CallbackRequest_phoneHash_idx`(`phoneHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `GBVReport_numericRef_key` ON `GBVReport`(`numericRef`);

-- CreateIndex
CREATE INDEX `SupportOrganization_city_idx` ON `SupportOrganization`(`city`);

-- AddForeignKey
ALTER TABLE `ResponderProfile` ADD CONSTRAINT `ResponderProfile_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ResponderProfile` ADD CONSTRAINT `ResponderProfile_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `SupportOrganization`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ResponderAssignment` ADD CONSTRAINT `ResponderAssignment_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `EmergencyEvent`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ResponderAssignment` ADD CONSTRAINT `ResponderAssignment_responderId_fkey` FOREIGN KEY (`responderId`) REFERENCES `ResponderProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SafetyPlan` ADD CONSTRAINT `SafetyPlan_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

