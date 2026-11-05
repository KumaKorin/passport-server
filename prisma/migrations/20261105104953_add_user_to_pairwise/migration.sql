-- AlterTable
ALTER TABLE "pairwises" ADD COLUMN     "user_id" TEXT;

-- AddForeignKey
ALTER TABLE "pairwises" ADD CONSTRAINT "pairwises_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
