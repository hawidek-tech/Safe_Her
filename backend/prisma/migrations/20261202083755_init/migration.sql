-- CreateTable
CREATE TABLE `Role` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` ENUM('SURVIVOR', 'ORG_STAFF', 'ADMIN') NOT NULL,
    `description` VARCHAR(255) NOT NULL,
    `permissions` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Role_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `id` CHAR(36) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `displayName` VARCHAR(80) NOT NULL,
    `phoneEnc` TEXT NULL,
    `phoneHash` CHAR(64) NULL,
    `preferredLanguage` VARCHAR(5) NOT NULL DEFAULT 'en',
    `roleId` INTEGER NOT NULL,
    `organizationId` CHAR(36) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    UNIQUE INDEX `User_phoneHash_key`(`phoneHash`),
    INDEX `User_roleId_idx`(`roleId`),
    INDEX `User_organizationId_idx`(`organizationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Session` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `userAgent` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Session_userId_idx`(`userId`),
    INDEX `Session_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmergencyContact` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `nameEnc` TEXT NOT NULL,
    `phoneEnc` TEXT NOT NULL,
    `relationship` VARCHAR(40) NULL,
    `channels` JSON NOT NULL,
    `canReceiveLocation` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `verifiedAt` DATETIME(3) NULL,
    `verificationCodeHash` CHAR(64) NULL,
    `verificationExpiresAt` DATETIME(3) NULL,
    `pushToken` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `EmergencyContact_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DeviceSettings` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `locationSharingMode` VARCHAR(10) NOT NULL DEFAULT 'ASK',
    `rapidPressEnabled` BOOLEAN NOT NULL DEFAULT true,
    `holdToActivateMs` INTEGER NOT NULL DEFAULT 2000,
    `cancelWindowSeconds` INTEGER NOT NULL DEFAULT 10,
    `audioRecordingAllowed` BOOLEAN NOT NULL DEFAULT false,
    `shareNameInAlerts` BOOLEAN NOT NULL DEFAULT true,
    `highContrast` BOOLEAN NOT NULL DEFAULT false,
    `textScale` INTEGER NOT NULL DEFAULT 100,
    `reducedMotion` BOOLEAN NOT NULL DEFAULT false,
    `readAloud` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `DeviceSettings_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VoiceTriggerSettings` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `phraseEnc` TEXT NULL,
    `language` VARCHAR(10) NOT NULL DEFAULT 'en-US',
    `microphoneGranted` BOOLEAN NOT NULL DEFAULT false,
    `lastActivatedAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `VoiceTriggerSettings_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmergencyEvent` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `status` ENUM('ACTIVATED', 'PROCESSING', 'NOTIFICATION_SENT', 'DELIVERED', 'FAILED', 'CANCELLED', 'RESOLVED') NOT NULL DEFAULT 'ACTIVATED',
    `trigger` ENUM('BUTTON', 'RAPID_PRESS', 'VOICE', 'SMS', 'USSD', 'SHORTCUT') NOT NULL,
    `locationShared` BOOLEAN NOT NULL DEFAULT false,
    `shareTokenHash` CHAR(64) NULL,
    `shareExpiresAt` DATETIME(3) NULL,
    `isSimulated` BOOLEAN NOT NULL DEFAULT false,
    `activatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `cancelledAt` DATETIME(3) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `EmergencyEvent_shareTokenHash_key`(`shareTokenHash`),
    INDEX `EmergencyEvent_userId_activatedAt_idx`(`userId`, `activatedAt`),
    INDEX `EmergencyEvent_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LocationUpdate` (
    `id` CHAR(36) NOT NULL,
    `eventId` CHAR(36) NOT NULL,
    `coordsEnc` TEXT NOT NULL,
    `accuracyM` DOUBLE NULL,
    `source` VARCHAR(20) NOT NULL DEFAULT 'GPS',
    `capturedAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LocationUpdate_eventId_capturedAt_idx`(`eventId`, `capturedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AudioEvidence` (
    `id` CHAR(36) NOT NULL,
    `eventId` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `storageKey` VARCHAR(120) NOT NULL,
    `mimeType` VARCHAR(60) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `durationSec` INTEGER NULL,
    `sha256` CHAR(64) NOT NULL,
    `retentionUntil` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `AudioEvidence_storageKey_key`(`storageKey`),
    INDEX `AudioEvidence_userId_idx`(`userId`),
    INDEX `AudioEvidence_retentionUntil_idx`(`retentionUntil`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NotificationAttempt` (
    `id` CHAR(36) NOT NULL,
    `eventId` CHAR(36) NOT NULL,
    `contactId` CHAR(36) NULL,
    `channel` ENUM('SMS', 'PUSH', 'VOICE') NOT NULL,
    `purpose` VARCHAR(20) NOT NULL DEFAULT 'ALERT',
    `provider` VARCHAR(40) NOT NULL,
    `providerMessageId` VARCHAR(120) NULL,
    `status` ENUM('QUEUED', 'ACCEPTED', 'SENT', 'DELIVERED', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `isSimulated` BOOLEAN NOT NULL DEFAULT false,
    `errorMessage` VARCHAR(255) NULL,
    `queuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `acceptedAt` DATETIME(3) NULL,
    `sentAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `failedAt` DATETIME(3) NULL,

    UNIQUE INDEX `NotificationAttempt_providerMessageId_key`(`providerMessageId`),
    INDEX `NotificationAttempt_eventId_idx`(`eventId`),
    INDEX `NotificationAttempt_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ConsentRecord` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `type` ENUM('TERMS_PRIVACY', 'LOCATION_SHARING', 'AUDIO_RECORDING', 'VOICE_ACTIVATION', 'REPORT_SUBMISSION', 'REFERRAL_SHARE') NOT NULL,
    `granted` BOOLEAN NOT NULL,
    `textVersion` VARCHAR(20) NOT NULL,
    `subjectId` CHAR(36) NULL,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revokedAt` DATETIME(3) NULL,

    INDEX `ConsentRecord_userId_type_idx`(`userId`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GBVReport` (
    `id` CHAR(36) NOT NULL,
    `referenceCode` VARCHAR(20) NOT NULL,
    `accessKeyHash` CHAR(64) NULL,
    `userId` CHAR(36) NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `category` ENUM('DOMESTIC_VIOLENCE', 'SEXUAL_VIOLENCE', 'HARASSMENT', 'CHILD_ABUSE', 'TRAFFICKING', 'PSYCHOLOGICAL_ABUSE', 'ECONOMIC_ABUSE', 'OTHER') NOT NULL,
    `descriptionEnc` TEXT NULL,
    `incidentPeriod` VARCHAR(30) NULL,
    `region` VARCHAR(60) NULL,
    `wantsFollowUp` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('RECEIVED', 'UNDER_REVIEW', 'SUPPORT_OFFERED', 'CLOSED') NOT NULL DEFAULT 'RECEIVED',
    `consentVersion` VARCHAR(20) NOT NULL,
    `retentionUntil` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `GBVReport_referenceCode_key`(`referenceCode`),
    INDEX `GBVReport_userId_idx`(`userId`),
    INDEX `GBVReport_category_idx`(`category`),
    INDEX `GBVReport_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SupportOrganization` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `category` ENUM('HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY') NOT NULL,
    `description` TEXT NOT NULL,
    `region` VARCHAR(60) NOT NULL,
    `city` VARCHAR(60) NOT NULL,
    `address` VARCHAR(255) NULL,
    `phone` VARCHAR(40) NULL,
    `email` VARCHAR(120) NULL,
    `website` VARCHAR(200) NULL,
    `operatingHours` VARCHAR(120) NOT NULL,
    `languages` JSON NOT NULL,
    `verificationStatus` ENUM('UNVERIFIED', 'PENDING', 'VERIFIED', 'SUSPENDED') NOT NULL DEFAULT 'UNVERIFIED',
    `isDemo` BOOLEAN NOT NULL DEFAULT false,
    `acceptsReferrals` BOOLEAN NOT NULL DEFAULT true,
    `verifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `SupportOrganization_category_idx`(`category`),
    INDEX `SupportOrganization_region_idx`(`region`),
    INDEX `SupportOrganization_verificationStatus_idx`(`verificationStatus`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Referral` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `serviceCategory` ENUM('HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY') NOT NULL,
    `status` ENUM('SUBMITTED', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'DECLINED', 'WITHDRAWN') NOT NULL DEFAULT 'SUBMITTED',
    `shareDisplayName` BOOLEAN NOT NULL DEFAULT false,
    `sharePhone` BOOLEAN NOT NULL DEFAULT false,
    `sharedNameEnc` TEXT NULL,
    `sharedPhoneEnc` TEXT NULL,
    `messageEnc` TEXT NULL,
    `preferredContact` VARCHAR(20) NOT NULL DEFAULT 'PLATFORM',
    `reportId` CHAR(36) NULL,
    `consentId` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Referral_userId_idx`(`userId`),
    INDEX `Referral_organizationId_status_idx`(`organizationId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReferralUpdate` (
    `id` CHAR(36) NOT NULL,
    `referralId` CHAR(36) NOT NULL,
    `status` ENUM('SUBMITTED', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'DECLINED', 'WITHDRAWN') NOT NULL,
    `noteEnc` TEXT NULL,
    `actorRole` ENUM('SURVIVOR', 'ORG_STAFF', 'ADMIN') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ReferralUpdate_referralId_idx`(`referralId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AdminAuditLog` (
    `id` CHAR(36) NOT NULL,
    `actorId` CHAR(36) NULL,
    `action` VARCHAR(80) NOT NULL,
    `targetType` VARCHAR(40) NOT NULL,
    `targetId` VARCHAR(64) NULL,
    `reason` VARCHAR(255) NULL,
    `ipHash` CHAR(64) NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AdminAuditLog_actorId_idx`(`actorId`),
    INDEX `AdminAuditLog_action_idx`(`action`),
    INDEX `AdminAuditLog_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `SupportOrganization`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Session` ADD CONSTRAINT `Session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EmergencyContact` ADD CONSTRAINT `EmergencyContact_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DeviceSettings` ADD CONSTRAINT `DeviceSettings_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VoiceTriggerSettings` ADD CONSTRAINT `VoiceTriggerSettings_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EmergencyEvent` ADD CONSTRAINT `EmergencyEvent_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LocationUpdate` ADD CONSTRAINT `LocationUpdate_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `EmergencyEvent`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AudioEvidence` ADD CONSTRAINT `AudioEvidence_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `EmergencyEvent`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AudioEvidence` ADD CONSTRAINT `AudioEvidence_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NotificationAttempt` ADD CONSTRAINT `NotificationAttempt_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `EmergencyEvent`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NotificationAttempt` ADD CONSTRAINT `NotificationAttempt_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `EmergencyContact`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ConsentRecord` ADD CONSTRAINT `ConsentRecord_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GBVReport` ADD CONSTRAINT `GBVReport_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Referral` ADD CONSTRAINT `Referral_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Referral` ADD CONSTRAINT `Referral_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `SupportOrganization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Referral` ADD CONSTRAINT `Referral_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `GBVReport`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReferralUpdate` ADD CONSTRAINT `ReferralUpdate_referralId_fkey` FOREIGN KEY (`referralId`) REFERENCES `Referral`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AdminAuditLog` ADD CONSTRAINT `AdminAuditLog_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
