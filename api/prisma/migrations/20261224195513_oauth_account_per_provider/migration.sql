-- DropIndex
DROP INDEX "OAuthAccount_userId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "OAuthAccount_userId_provider_key" ON "OAuthAccount"("userId", "provider");
