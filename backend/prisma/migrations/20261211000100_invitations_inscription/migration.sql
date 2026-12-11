CREATE TABLE "invitations_inscription" (
  "id" UUID PRIMARY KEY,
  "apporteur_id" UUID NOT NULL REFERENCES "entreprises"("id") ON UPDATE CASCADE,
  "mobile" TEXT NOT NULL,
  "taux_commission" DECIMAL(5,2) NOT NULL CHECK ("taux_commission" BETWEEN 0 AND 50),
  "priorite" INTEGER NOT NULL CHECK ("priorite" BETWEEN 1 AND 5),
  "jeton_hash" TEXT NOT NULL UNIQUE,
  "cree_le" TIMESTAMPTZ(3) NOT NULL,
  "expire_le" TIMESTAMPTZ(3) NOT NULL,
  "statut" TEXT NOT NULL DEFAULT 'envoi'
    CHECK ("statut" IN ('envoi','envoyee','refusee','annulee','acceptee','echec')),
  "code_hash" TEXT,
  "code_expire_le" TIMESTAMPTZ(3),
  "essais" INTEGER NOT NULL DEFAULT 0,
  UNIQUE ("apporteur_id","mobile")
);
CREATE INDEX "invitations_inscription_expire_le_idx" ON "invitations_inscription"("expire_le");
