-- CreateTable
CREATE TABLE `push` (
    `id` CHAR(36) NOT NULL,
    `status` ENUM('draft', 'sending', 'sent') NOT NULL DEFAULT 'draft',
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` CHAR(36) NOT NULL,
    `updatedById` CHAR(36) NOT NULL,
    `sentById` CHAR(36) NULL,
    `sentAt` DATETIME(3) NULL,
    `recipientCount` INTEGER NOT NULL DEFAULT 0,
    `unsubscribeCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `push_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `push_translation` (
    `id` CHAR(36) NOT NULL,
    `pushId` CHAR(36) NOT NULL,
    `locale` VARCHAR(10) NOT NULL,
    `subject` VARCHAR(120) NOT NULL,
    `body` TEXT NOT NULL,

    UNIQUE INDEX `push_translation_pushId_locale_key`(`pushId`, `locale`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `push_delivery` (
    `id` CHAR(36) NOT NULL,
    `pushId` CHAR(36) NOT NULL,
    `subscriberId` CHAR(36) NULL,
    `locale` VARCHAR(10) NOT NULL,
    `status` ENUM('queued', 'sent', 'failed', 'bounced', 'complained', 'skipped') NOT NULL DEFAULT 'queued',
    `sesMessageId` VARCHAR(100) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` VARCHAR(300) NULL,
    `sentAt` DATETIME(3) NULL,

    UNIQUE INDEX `push_delivery_sesMessageId_key`(`sesMessageId`),
    INDEX `push_delivery_pushId_status_idx`(`pushId`, `status`),
    UNIQUE INDEX `push_delivery_pushId_subscriberId_key`(`pushId`, `subscriberId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `job` (
    `id` CHAR(36) NOT NULL,
    `type` VARCHAR(40) NOT NULL,
    `payload` JSON NOT NULL,
    `status` ENUM('queued', 'running', 'done', 'failed') NOT NULL DEFAULT 'queued',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `runAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lockedAt` DATETIME(3) NULL,
    `lastError` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `job_status_runAt_idx`(`status`, `runAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `push` ADD CONSTRAINT `push_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `push` ADD CONSTRAINT `push_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `push` ADD CONSTRAINT `push_sentById_fkey` FOREIGN KEY (`sentById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `push_translation` ADD CONSTRAINT `push_translation_pushId_fkey` FOREIGN KEY (`pushId`) REFERENCES `push`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `push_delivery` ADD CONSTRAINT `push_delivery_pushId_fkey` FOREIGN KEY (`pushId`) REFERENCES `push`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
