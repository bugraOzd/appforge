-- AlterTable
ALTER TABLE "EmailToken" ADD COLUMN     "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "accountExistsMailedAt" TIMESTAMPTZ(3);
