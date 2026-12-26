-- CreateTable
CREATE TABLE `feature_flag` (
    `key` VARCHAR(40) NOT NULL,
    `state` ENUM('off', 'limited', 'on') NOT NULL DEFAULT 'off',
    `updatedById` CHAR(36) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `preview_state` (
    `id` INTEGER NOT NULL,
    `generation` INTEGER NOT NULL DEFAULT 1,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `feature_flag` ADD CONSTRAINT `feature_flag_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- The single row of preview_state (SPEC-0005 §3.2).
INSERT INTO `preview_state` (`id`, `generation`, `updatedAt`) VALUES (1, 1, CURRENT_TIMESTAMP(3));
