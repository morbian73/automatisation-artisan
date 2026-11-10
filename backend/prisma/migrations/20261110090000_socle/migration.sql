-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "offre" AS ENUM ('essentiel', 'pro', 'equipe');

-- CreateEnum
CREATE TYPE "issue_appel" AS ENUM ('rdv', 'mission', 'message', 'transfert', 'abandon', 'hors_sujet', 'faux_appel', 'erreur');

-- CreateEnum
CREATE TYPE "statut_demande" AS ENUM ('nouvelle', 'rdv_pris', 'transmise', 'a_rappeler', 'cloturee');

-- CreateTable
CREATE TABLE "entreprises" (
    "id" UUID NOT NULL,
    "raison_sociale" TEXT NOT NULL,
    "siret" TEXT,
    "offre" "offre" NOT NULL DEFAULT 'essentiel',
    "fuseau" TEXT NOT NULL DEFAULT 'Europe/Paris',
    "email_contact" TEXT,
    "telephone_contact" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,
    "supprime_le" TIMESTAMPTZ(3),

    CONSTRAINT "entreprises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artisans" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "prenom" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "telephone_mobile" TEXT NOT NULL,
    "email" TEXT,
    "accepte_missions" BOOLEAN NOT NULL DEFAULT false,
    "accepte_urgences" BOOLEAN NOT NULL DEFAULT false,
    "accepte_weekend" BOOLEAN NOT NULL DEFAULT false,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,
    "supprime_le" TIMESTAMPTZ(3),

    CONSTRAINT "artisans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "nom" TEXT,
    "telephone" TEXT NOT NULL,
    "adresse" TEXT,
    "code_postal" TEXT,
    "commune" TEXT,
    "code_insee" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,
    "supprime_le" TIMESTAMPTZ(3),

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appels" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "fournisseur_call_id" TEXT NOT NULL,
    "numero_appelant" TEXT,
    "numero_appele" TEXT NOT NULL,
    "debut" TIMESTAMPTZ(3) NOT NULL,
    "fin" TIMESTAMPTZ(3),
    "duree_s" INTEGER,
    "issue" "issue_appel",
    "transcription" TEXT,
    "resume" JSONB,
    "cout_eur" DECIMAL(10,4),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "appels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demandes" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "appel_id" UUID,
    "client_id" UUID,
    "urgence" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "adresse" TEXT,
    "code_insee" TEXT,
    "statut" "statut_demande" NOT NULL DEFAULT 'nouvelle',
    "consentement_transmission" BOOLEAN NOT NULL DEFAULT false,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "demandes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "artisans_entreprise_id_idx" ON "artisans"("entreprise_id");

-- CreateIndex
CREATE UNIQUE INDEX "clients_entreprise_id_telephone_key" ON "clients"("entreprise_id", "telephone");

-- CreateIndex
CREATE UNIQUE INDEX "appels_fournisseur_call_id_key" ON "appels"("fournisseur_call_id");

-- CreateIndex
CREATE INDEX "appels_entreprise_id_debut_idx" ON "appels"("entreprise_id", "debut");

-- CreateIndex
CREATE UNIQUE INDEX "demandes_appel_id_key" ON "demandes"("appel_id");

-- CreateIndex
CREATE INDEX "demandes_entreprise_id_statut_idx" ON "demandes"("entreprise_id", "statut");

-- AddForeignKey
ALTER TABLE "artisans" ADD CONSTRAINT "artisans_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appels" ADD CONSTRAINT "appels_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demandes" ADD CONSTRAINT "demandes_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demandes" ADD CONSTRAINT "demandes_appel_id_fkey" FOREIGN KEY ("appel_id") REFERENCES "appels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demandes" ADD CONSTRAINT "demandes_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
