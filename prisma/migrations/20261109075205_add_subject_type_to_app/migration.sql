-- CreateEnum
CREATE TYPE "SubjectType" AS ENUM ('USER', 'PROFILE');

-- AlterTable
ALTER TABLE "apps" ADD COLUMN     "subject_type" "SubjectType" NOT NULL DEFAULT 'PROFILE';
