-- CreateTable
CREATE TABLE `event` (
    `id` CHAR(36) NOT NULL,
    `slug` VARCHAR(60) NOT NULL,
    `status` ENUM('draft', 'pending', 'published', 'unpublished') NOT NULL DEFAULT 'draft',
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NULL,
    `effectiveEndsAt` DATETIME(3) NOT NULL,
    `city` VARCHAR(20) NULL,
    `address` VARCHAR(200) NULL,
    `mapUrl` VARCHAR(500) NULL,
    `registrationUrl` VARCHAR(500) NULL,
    `posterKey` VARCHAR(80) NULL,
    `posterWidth` INTEGER NULL,
    `posterHeight` INTEGER NULL,
    `showInPast` BOOLEAN NOT NULL DEFAULT true,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` CHAR(36) NOT NULL,
    `updatedById` CHAR(36) NOT NULL,
    `publishedById` CHAR(36) NULL,
    `publishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `event_slug_key`(`slug`),
    INDEX `event_status_effectiveEndsAt_idx`(`status`, `effectiveEndsAt`),
    INDEX `event_status_startsAt_idx`(`status`, `startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `event_translation` (
    `id` CHAR(36) NOT NULL,
    `eventId` CHAR(36) NOT NULL,
    `locale` VARCHAR(10) NOT NULL,
    `title` VARCHAR(80) NOT NULL,
    `place` VARCHAR(80) NOT NULL,
    `summary` VARCHAR(200) NOT NULL,
    `body` TEXT NOT NULL,
    `posterAlt` VARCHAR(200) NOT NULL,

    UNIQUE INDEX `event_translation_eventId_locale_key`(`eventId`, `locale`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `event` ADD CONSTRAINT `event_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event` ADD CONSTRAINT `event_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event` ADD CONSTRAINT `event_publishedById_fkey` FOREIGN KEY (`publishedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event_translation` ADD CONSTRAINT `event_translation_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
