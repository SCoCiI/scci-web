-- CreateTable
CREATE TABLE `incident_category` (
    `id` CHAR(36) NOT NULL,
    `kind` ENUM('incident_type', 'place_type', 'source') NOT NULL,
    `nameZhHans` VARCHAR(60) NOT NULL,
    `nameZhHant` VARCHAR(60) NOT NULL,
    `nameEn` VARCHAR(60) NOT NULL,
    `sortOrder` INTEGER NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `systemKey` VARCHAR(20) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `incident_category_kind_sortOrder_idx`(`kind`, `sortOrder`),
    UNIQUE INDEX `incident_category_kind_nameZhHans_key`(`kind`, `nameZhHans`),
    UNIQUE INDEX `incident_category_kind_nameZhHant_key`(`kind`, `nameZhHant`),
    UNIQUE INDEX `incident_category_kind_nameEn_key`(`kind`, `nameEn`),
    UNIQUE INDEX `incident_category_kind_systemKey_key`(`kind`, `systemKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `incident` (
    `id` CHAR(36) NOT NULL,
    `occurredOn` DATE NOT NULL,
    `timeOfDay` ENUM('morning', 'afternoon', 'evening', 'night', 'unknown') NOT NULL DEFAULT 'unknown',
    `county` VARCHAR(20) NOT NULL,
    `constituency` VARCHAR(40) NOT NULL,
    `constituencyVersion` VARCHAR(8) NOT NULL,
    `area` VARCHAR(60) NULL,
    `placeTypeId` CHAR(36) NOT NULL,
    `sourceId` CHAR(36) NOT NULL,
    `racistConduct` ENUM('yes', 'no', 'unknown') NOT NULL,
    `injury` ENUM('none', 'minor', 'medical', 'unknown') NOT NULL,
    `reportedToGarda` ENUM('yes', 'no', 'unknown') NOT NULL,
    `perpetratorCount` ENUM('one', 'two_three', 'four_plus', 'unknown') NOT NULL,
    `perpetratorAge` ENUM('adult', 'minor', 'both', 'unknown') NOT NULL,
    `sourceLinks` JSON NOT NULL,
    `narrativeEncrypted` TEXT NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdById` CHAR(36) NOT NULL,
    `updatedById` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `incident_occurredOn_idx`(`occurredOn`),
    INDEX `incident_county_occurredOn_idx`(`county`, `occurredOn`),
    INDEX `incident_constituency_occurredOn_idx`(`constituency`, `occurredOn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `incident_type_link` (
    `incidentId` CHAR(36) NOT NULL,
    `categoryId` CHAR(36) NOT NULL,

    INDEX `incident_type_link_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`incidentId`, `categoryId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `incident_victim` (
    `id` CHAR(36) NOT NULL,
    `incidentId` CHAR(36) NOT NULL,
    `position` INTEGER NOT NULL,
    `ageBand` ENUM('0_12', '13_17', '18_25', '26_35', '36_50', '51_67', '68_plus', 'unknown') NOT NULL,
    `gender` ENUM('female', 'male', 'other', 'unknown') NOT NULL,

    INDEX `incident_victim_incidentId_idx`(`incidentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `incident` ADD CONSTRAINT `incident_placeTypeId_fkey` FOREIGN KEY (`placeTypeId`) REFERENCES `incident_category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident` ADD CONSTRAINT `incident_sourceId_fkey` FOREIGN KEY (`sourceId`) REFERENCES `incident_category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident` ADD CONSTRAINT `incident_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident` ADD CONSTRAINT `incident_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident_type_link` ADD CONSTRAINT `incident_type_link_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident_type_link` ADD CONSTRAINT `incident_type_link_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `incident_category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `incident_victim` ADD CONSTRAINT `incident_victim_incidentId_fkey` FOREIGN KEY (`incidentId`) REFERENCES `incident`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Initial options (SPEC-0007 §5.5)
INSERT INTO `incident_category` (`id`, `kind`, `nameZhHans`, `nameZhHant`, `nameEn`, `sortOrder`, `systemKey`, `updatedAt`) VALUES
  ('01a2c47c-8b81-7132-813c-d8fcb6f31fe2', 'incident_type', '身体攻击', '身體攻擊', 'Physical assault', 10, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-defc870f0999', 'incident_type', '言语辱骂或骚扰', '言語辱罵或騷擾', 'Verbal abuse or harassment', 20, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-e25613fba16c', 'incident_type', '威胁或恐吓', '威脅或恐嚇', 'Threats or intimidation', 30, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-e41a7c993c50', 'incident_type', '抢劫或盗窃', '搶劫或竊盜', 'Robbery or theft', 40, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-e87a976903a3', 'incident_type', '财物损坏', '財物損壞', 'Damage to property', 50, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-ef50f5d23f95', 'incident_type', '涂鸦或张贴仇恨材料', '塗鴉或張貼仇恨材料', 'Graffiti or hate material', 60, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-f221f66ad1ff', 'incident_type', '网络骚扰', '網路騷擾', 'Online harassment', 70, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-f670e43b94a9', 'incident_type', '歧视（就业、住房、服务等）', '歧視（就業、住房、服務等）', 'Discrimination (employment, housing, services, etc.)', 80, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-fba761f3fb9f', 'incident_type', '其他', '其他', 'Other', 1000000, 'other', CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b81-7132-813c-ff42087cf5b6', 'place_type', '街道', '街道', 'Street', 10, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-b3425c1fe609', 'place_type', '公共交通（车上或车站）', '大眾運輸（車上或車站）', 'Public transport (on board or at a stop)', 20, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-b621c86cf2ab', 'place_type', '商店或餐馆', '商店或餐廳', 'Shop or restaurant', 30, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-bb4bc117253c', 'place_type', '工作场所', '工作場所', 'Workplace', 40, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-bdde2683a88e', 'place_type', '住所及周边', '住所及周邊', 'Home or nearby', 50, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-c1f3d78a6136', 'place_type', '学校或校园', '學校或校園', 'School or campus', 60, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-c44cdca8dfd1', 'place_type', '网络', '網路', 'Online', 70, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-ca0e4cee6394', 'place_type', '其他', '其他', 'Other', 1000000, 'other', CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-ce96786c8411', 'source', '当事人直接告知', '當事人直接告知', 'Directly from the person affected', 10, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-d03ad2ebf85c', 'source', '亲友告知', '親友告知', 'From family or friends', 20, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-d5c5c8d4e66a', 'source', '目击者', '目擊者', 'Witness', 30, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-dade048657dd', 'source', '社区群聊（WhatsApp、微信群等）', '社群群聊（WhatsApp、微信群等）', 'Community group chat (WhatsApp, WeChat, etc.)', 40, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-ddaaa4364ed8', 'source', '社交媒体（公开内容）', '社群媒體（公開內容）', 'Social media (public posts)', 50, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-e2c993f99730', 'source', '新闻报道', '新聞報導', 'News report', 60, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-e4eb8d71ca3c', 'source', '合作机构转介', '合作機構轉介', 'Referral from a partner organisation', 70, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-eba9fbb84977', 'source', '警方或官方通报', '警方或官方通報', 'Garda or official statement', 80, NULL, CURRENT_TIMESTAMP(3)),
  ('01a2c47c-8b82-7371-986c-ecce59db1785', 'source', '其他', '其他', 'Other', 1000000, 'other', CURRENT_TIMESTAMP(3));
