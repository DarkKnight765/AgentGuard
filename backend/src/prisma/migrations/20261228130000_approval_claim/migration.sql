-- Existing approval history stays readable. Only new requests can be claimed.
ALTER TABLE "Approval"
    ADD COLUMN "requestHash" TEXT,
    ADD COLUMN "expiresAt" TIMESTAMP(3),
    ADD COLUMN "claimedAt" TIMESTAMP(3);
