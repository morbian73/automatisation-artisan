-- CreateEnum
CREATE TYPE "niveau_urgence" AS ENUM ('aucune', 'elevee', 'danger');

-- CreateEnum
CREATE TYPE "canal_notification" AS ENUM ('sms', 'email');

-- CreateEnum
CREATE TYPE "statut_notification" AS ENUM ('en_attente', 'envoyee', 'echec');

-- CreateEnum
CREATE TYPE "etat_connexion" AS ENUM ('active', 'revoquee', 'erreur');

-- CreateEnum
CREATE TYPE "statut_rendez_vous" AS ENUM ('confirme', 'annule', 'termine');

-- AlterTable
ALTER TABLE "demandes" ADD COLUMN     "categorie_id" UUID,
ADD COLUMN     "code_postal" TEXT,
ADD COLUMN     "commune" TEXT,
ADD COLUMN     "etiquette" TEXT,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "niveau_urgence" "niveau_urgence" NOT NULL DEFAULT 'aucune',
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "rappel_souhaite" TEXT,
ADD COLUMN     "traitee_le" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "entreprises" ADD COLUMN     "metier_id" UUID;

-- CreateTable
CREATE TABLE "metiers" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "metiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories_intervention" (
    "id" UUID NOT NULL,
    "metier_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "duree_defaut_min" INTEGER NOT NULL,
    "questions" JSONB NOT NULL DEFAULT '[]',
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "categories_intervention_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "numeros_telephone" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "fournisseur" TEXT NOT NULL DEFAULT 'faux',
    "assistant_id" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "numeros_telephone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parametres_assistant" (
    "entreprise_id" UUID NOT NULL,
    "assistant_actif" BOOLEAN NOT NULL DEFAULT true,
    "message_accueil" TEXT,
    "numero_transfert" TEXT,
    "transfert_actif" BOOLEAN NOT NULL DEFAULT false,
    "transfert_debut" TEXT NOT NULL DEFAULT '08:00',
    "transfert_fin" TEXT NOT NULL DEFAULT '18:00',
    "partenaires_actifs" BOOLEAN NOT NULL DEFAULT true,
    "rappels_actifs" BOOLEAN NOT NULL DEFAULT true,
    "devis_en_message" BOOLEAN NOT NULL DEFAULT true,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "parametres_assistant_pkey" PRIMARY KEY ("entreprise_id")
);

-- CreateTable
CREATE TABLE "appel_outils" (
    "id" UUID NOT NULL,
    "appel_id" UUID NOT NULL,
    "tool_call_id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "entree" JSONB NOT NULL,
    "sortie" JSONB,
    "etat" TEXT,
    "latence_ms" INTEGER,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appel_outils_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "canal" "canal_notification" NOT NULL,
    "destinataire" TEXT NOT NULL,
    "modele" TEXT NOT NULL,
    "sujet" TEXT,
    "contenu" TEXT NOT NULL,
    "statut" "statut_notification" NOT NULL DEFAULT 'en_attente',
    "fournisseur" TEXT NOT NULL,
    "fournisseur_id" TEXT,
    "erreur" TEXT,
    "cle_idempotence" TEXT,
    "appel_id" UUID,
    "demande_id" UUID,
    "rendez_vous_id" UUID,
    "mission_id" UUID,
    "cout_eur" DECIMAL(10,4),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "envoyee_le" TIMESTAMPTZ(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horaires_travail" (
    "id" UUID NOT NULL,
    "artisan_id" UUID NOT NULL,
    "jour" INTEGER NOT NULL,
    "debut" TEXT NOT NULL,
    "fin" TEXT NOT NULL,

    CONSTRAINT "horaires_travail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indisponibilites" (
    "id" UUID NOT NULL,
    "artisan_id" UUID NOT NULL,
    "debut" TIMESTAMPTZ(3) NOT NULL,
    "fin" TIMESTAMPTZ(3) NOT NULL,
    "motif" TEXT,

    CONSTRAINT "indisponibilites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zones_intervention" (
    "id" UUID NOT NULL,
    "artisan_id" UUID NOT NULL,
    "communes" TEXT[],
    "centre_latitude" DOUBLE PRECISION,
    "centre_longitude" DOUBLE PRECISION,
    "rayon_km" DOUBLE PRECISION,

    CONSTRAINT "zones_intervention_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artisan_categories" (
    "artisan_id" UUID NOT NULL,
    "categorie_id" UUID NOT NULL,
    "duree_min" INTEGER,

    CONSTRAINT "artisan_categories_pkey" PRIMARY KEY ("artisan_id","categorie_id")
);

-- CreateTable
CREATE TABLE "connexions_calendrier" (
    "id" UUID NOT NULL,
    "artisan_id" UUID NOT NULL,
    "fournisseur" TEXT NOT NULL,
    "agenda_id" TEXT,
    "jeton_acces_chiffre" TEXT,
    "jeton_rafraichissement_chiffre" TEXT,
    "expire_le" TIMESTAMPTZ(3),
    "etat" "etat_connexion" NOT NULL DEFAULT 'active',
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "connexions_calendrier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agenda_local_evenements" (
    "id" UUID NOT NULL,
    "artisan_id" UUID NOT NULL,
    "debut" TIMESTAMPTZ(3) NOT NULL,
    "fin" TIMESTAMPTZ(3) NOT NULL,
    "titre" TEXT NOT NULL,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agenda_local_evenements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rendez_vous" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "artisan_id" UUID NOT NULL,
    "demande_id" UUID,
    "client_id" UUID,
    "debut" TIMESTAMPTZ(3) NOT NULL,
    "fin" TIMESTAMPTZ(3) NOT NULL,
    "statut" "statut_rendez_vous" NOT NULL DEFAULT 'confirme',
    "adresse" TEXT,
    "google_event_id" TEXT,
    "rappel_envoye_le" TIMESTAMPTZ(3),
    "annule_le" TIMESTAMPTZ(3),
    "motif_annulation" TEXT,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rendez_vous_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "metiers_code_key" ON "metiers"("code");

-- CreateIndex
CREATE UNIQUE INDEX "categories_intervention_code_key" ON "categories_intervention"("code");

-- CreateIndex
CREATE UNIQUE INDEX "numeros_telephone_numero_key" ON "numeros_telephone"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "appel_outils_appel_id_tool_call_id_key" ON "appel_outils"("appel_id", "tool_call_id");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_cle_idempotence_key" ON "notifications"("cle_idempotence");

-- CreateIndex
CREATE INDEX "notifications_entreprise_id_cree_le_idx" ON "notifications"("entreprise_id", "cree_le");

-- CreateIndex
CREATE INDEX "horaires_travail_artisan_id_idx" ON "horaires_travail"("artisan_id");

-- CreateIndex
CREATE INDEX "indisponibilites_artisan_id_debut_idx" ON "indisponibilites"("artisan_id", "debut");

-- CreateIndex
CREATE INDEX "zones_intervention_artisan_id_idx" ON "zones_intervention"("artisan_id");

-- CreateIndex
CREATE UNIQUE INDEX "connexions_calendrier_artisan_id_key" ON "connexions_calendrier"("artisan_id");

-- CreateIndex
CREATE INDEX "agenda_local_evenements_artisan_id_debut_idx" ON "agenda_local_evenements"("artisan_id", "debut");

-- CreateIndex
CREATE INDEX "rendez_vous_artisan_id_debut_idx" ON "rendez_vous"("artisan_id", "debut");

-- CreateIndex
CREATE INDEX "rendez_vous_entreprise_id_debut_idx" ON "rendez_vous"("entreprise_id", "debut");

-- AddForeignKey
ALTER TABLE "entreprises" ADD CONSTRAINT "entreprises_metier_id_fkey" FOREIGN KEY ("metier_id") REFERENCES "metiers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demandes" ADD CONSTRAINT "demandes_categorie_id_fkey" FOREIGN KEY ("categorie_id") REFERENCES "categories_intervention"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories_intervention" ADD CONSTRAINT "categories_intervention_metier_id_fkey" FOREIGN KEY ("metier_id") REFERENCES "metiers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numeros_telephone" ADD CONSTRAINT "numeros_telephone_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parametres_assistant" ADD CONSTRAINT "parametres_assistant_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appel_outils" ADD CONSTRAINT "appel_outils_appel_id_fkey" FOREIGN KEY ("appel_id") REFERENCES "appels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horaires_travail" ADD CONSTRAINT "horaires_travail_artisan_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "indisponibilites" ADD CONSTRAINT "indisponibilites_artisan_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zones_intervention" ADD CONSTRAINT "zones_intervention_artisan_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artisan_categories" ADD CONSTRAINT "artisan_categories_artisan_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "artisan_categories" ADD CONSTRAINT "artisan_categories_categorie_id_fkey" FOREIGN KEY ("categorie_id") REFERENCES "categories_intervention"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connexions_calendrier" ADD CONSTRAINT "connexions_calendrier_artisan_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agenda_local_evenements" ADD CONSTRAINT "agenda_local_evenements_artisan_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_artisan_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_demande_id_fkey" FOREIGN KEY ("demande_id") REFERENCES "demandes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────
-- Ajouts écrits à la main (Prisma ne sait pas exprimer ces contraintes).
-- ─────────────────────────────────────────────────────────────────────────────

-- Extension nécessaire pour combiner « = » (uuid) et « && » (plage) dans une contrainte EXCLUDE.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_fin_apres_debut" CHECK ("fin" > "debut");

-- Anti double réservation : deux rendez-vous CONFIRMÉS du même artisan ne peuvent pas se chevaucher.
-- Dernière ligne de défense, en plus du verrou et de la revérification de l'agenda.
ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_sans_chevauchement"
  EXCLUDE USING gist ("artisan_id" WITH =, tstzrange("debut", "fin", '[)') WITH &&)
  WHERE ("statut" = 'confirme');

ALTER TABLE "horaires_travail" ADD CONSTRAINT "horaires_travail_jour_valide" CHECK ("jour" BETWEEN 1 AND 7);
ALTER TABLE "horaires_travail" ADD CONSTRAINT "horaires_travail_fin_apres_debut" CHECK ("fin" > "debut");
ALTER TABLE "indisponibilites" ADD CONSTRAINT "indisponibilites_fin_apres_debut" CHECK ("fin" > "debut");
ALTER TABLE "agenda_local_evenements" ADD CONSTRAINT "agenda_local_fin_apres_debut" CHECK ("fin" > "debut");
