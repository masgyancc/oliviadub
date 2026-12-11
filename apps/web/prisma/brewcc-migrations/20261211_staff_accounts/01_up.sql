-- BrewCC Staff accounts. Purely additive: one new nullable column and its index.
-- Staff (sub-user) accounts point to the leader who created them; they are not billed seats.

-- AlterTable
ALTER TABLE `User` ADD COLUMN `parentUserId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `User_parentUserId_idx` ON `User`(`parentUserId`);
