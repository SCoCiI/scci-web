/*
  Warnings:

  - You are about to alter the column `locale` on the `user` table. The data in that column could be lost. The data in that column will be cast from `Enum(EnumId(1))` to `VarChar(10)`.

*/
-- AlterTable
ALTER TABLE `user` MODIFY `locale` VARCHAR(10) NOT NULL DEFAULT 'zh-Hans';
