-- Rolls back 20261211_staff_accounts. Staff accounts created by leaders lose their link
-- to a leader; delete them first if they should not stay as normal users.

-- DropIndex
DROP INDEX `User_parentUserId_idx` ON `User`;

-- AlterTable
ALTER TABLE `User` DROP COLUMN `parentUserId`;
