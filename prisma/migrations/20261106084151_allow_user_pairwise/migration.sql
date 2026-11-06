/*
  Warnings:

  - A unique constraint covering the columns `[user_id,app_id]` on the table `pairwises` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "pairwises" ALTER COLUMN "profile_id" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "pairwises_user_id_app_id_key" ON "pairwises"("user_id", "app_id");
