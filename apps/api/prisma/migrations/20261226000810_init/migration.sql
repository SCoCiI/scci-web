-- CreateTable
CREATE TABLE `audit_log` (
    `id` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actorId` CHAR(36) NULL,
    `actorLabel` VARCHAR(120) NOT NULL,
    `action` VARCHAR(64) NOT NULL,
    `targetType` VARCHAR(32) NULL,
    `targetId` CHAR(36) NULL,
    `changedFields` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `userAgent` VARCHAR(200) NULL,

    INDEX `audit_log_createdAt_idx`(`createdAt`),
    INDEX `audit_log_actorId_createdAt_idx`(`actorId`, `createdAt`),
    INDEX `audit_log_action_createdAt_idx`(`action`, `createdAt`),
    INDEX `audit_log_targetType_targetId_idx`(`targetType`, `targetId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
