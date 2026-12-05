-- Additive only: creates one new table for encrypted duplicate-submission receipts (24 h retention).
-- No existing table, column or row is modified. No foreign keys: receipts are not linked to reports or users.
-- CreateTable
CREATE TABLE `SubmissionReceipt` (
    `keyHash` CHAR(64) NOT NULL,
    `responseEnc` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `SubmissionReceipt_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`keyHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
