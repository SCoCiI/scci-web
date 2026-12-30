-- CreateTable
CREATE TABLE `cso_view` (
    `key` VARCHAR(40) NOT NULL,
    `data` JSON NULL,
    `sourceUpdated` DATETIME(3) NULL,
    `fetchedAt` DATETIME(3) NULL,
    `failedAt` DATETIME(3) NULL,
    `error` VARCHAR(200) NULL,
    `alertedAt` DATETIME(3) NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
