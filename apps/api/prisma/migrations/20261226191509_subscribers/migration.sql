-- CreateTable
CREATE TABLE `subscriber` (
    `id` CHAR(36) NOT NULL,
    `emailEncrypted` VARCHAR(400) NOT NULL,
    `emailLookup` CHAR(64) NOT NULL,
    `locale` VARCHAR(10) NOT NULL,
    `status` ENUM('pending', 'confirmed') NOT NULL DEFAULT 'pending',
    `confirmTokenHash` CHAR(64) NULL,
    `confirmExpiresAt` DATETIME(3) NULL,
    `confirmedAt` DATETIME(3) NULL,
    `policyVersion` VARCHAR(20) NULL,
    `softBounces` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `subscriber_emailLookup_key`(`emailLookup`),
    UNIQUE INDEX `subscriber_confirmTokenHash_key`(`confirmTokenHash`),
    INDEX `subscriber_status_confirmExpiresAt_idx`(`status`, `confirmExpiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
