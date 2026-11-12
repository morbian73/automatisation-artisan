-- CreateEnum
CREATE TYPE "role_utilisateur" AS ENUM ('proprietaire', 'membre', 'admin_plateforme');

-- CreateTable
CREATE TABLE "utilisateurs" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "nom" TEXT,
    "role" "role_utilisateur" NOT NULL DEFAULT 'proprietaire',
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "derniere_connexion_le" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "utilisateurs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "liens_connexion" (
    "id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "jeton_hash" TEXT NOT NULL,
    "expire_le" TIMESTAMPTZ(3) NOT NULL,
    "utilise_le" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "liens_connexion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "jeton_hash" TEXT NOT NULL,
    "expire_le" TIMESTAMPTZ(3) NOT NULL,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_audit" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID,
    "utilisateur_id" UUID,
    "action" TEXT NOT NULL,
    "details" JSONB,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "utilisateurs_email_key" ON "utilisateurs"("email");

-- CreateIndex
CREATE INDEX "utilisateurs_entreprise_id_idx" ON "utilisateurs"("entreprise_id");

-- CreateIndex
CREATE UNIQUE INDEX "liens_connexion_jeton_hash_key" ON "liens_connexion"("jeton_hash");

-- CreateIndex
CREATE INDEX "liens_connexion_utilisateur_id_idx" ON "liens_connexion"("utilisateur_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_jeton_hash_key" ON "sessions"("jeton_hash");

-- CreateIndex
CREATE INDEX "sessions_utilisateur_id_idx" ON "sessions"("utilisateur_id");

-- CreateIndex
CREATE INDEX "journal_audit_entreprise_id_cree_le_idx" ON "journal_audit"("entreprise_id", "cree_le");

-- AddForeignKey
ALTER TABLE "utilisateurs" ADD CONSTRAINT "utilisateurs_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liens_connexion" ADD CONSTRAINT "liens_connexion_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
