-- CreateEnum
CREATE TYPE "statut_partenariat" AS ENUM ('invite', 'actif', 'suspendu', 'refuse');

-- CreateEnum
CREATE TYPE "statut_mission" AS ENUM ('recherche', 'proposee', 'acceptee', 'realisee', 'annulee', 'echec');

-- CreateEnum
CREATE TYPE "reponse_sollicitation" AS ENUM ('en_attente', 'acceptee', 'refusee', 'expiree', 'annulee');

-- CreateEnum
CREATE TYPE "statut_commission" AS ENUM ('prevue', 'due', 'payee', 'annulee');

-- CreateEnum
CREATE TYPE "statut_intervention" AS ENUM ('realisee', 'non_realisee');

-- CreateTable
CREATE TABLE "partenariats" (
    "id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "partenaire_id" UUID NOT NULL,
    "taux_commission" DECIMAL(5,2) NOT NULL,
    "priorite" INTEGER NOT NULL DEFAULT 3,
    "statut" "statut_partenariat" NOT NULL DEFAULT 'invite',
    "bloque" BOOLEAN NOT NULL DEFAULT false,
    "invite_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepte_le" TIMESTAMPTZ(3),
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "partenariats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "missions" (
    "id" UUID NOT NULL,
    "entreprise_id" UUID NOT NULL,
    "demande_id" UUID NOT NULL,
    "categorie_id" UUID NOT NULL,
    "partenariat_id" UUID,
    "rendez_vous_id" UUID,
    "urgence" BOOLEAN NOT NULL DEFAULT false,
    "statut" "statut_mission" NOT NULL DEFAULT 'recherche',
    "fenetre_debut" TIMESTAMPTZ(3) NOT NULL,
    "fenetre_fin" TIMESTAMPTZ(3) NOT NULL,
    "preferences" JSONB,
    "lancee_le" TIMESTAMPTZ(3) NOT NULL,
    "echeance_le" TIMESTAMPTZ(3) NOT NULL,
    "terminee_le" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "missions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sollicitations" (
    "id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "partenariat_id" UUID NOT NULL,
    "entreprise_partenaire_id" UUID NOT NULL,
    "artisan_id" UUID NOT NULL,
    "rang" INTEGER NOT NULL,
    "creneau_debut" TIMESTAMPTZ(3) NOT NULL,
    "creneau_fin" TIMESTAMPTZ(3) NOT NULL,
    "envoi_le" TIMESTAMPTZ(3) NOT NULL,
    "envoyee_le" TIMESTAMPTZ(3),
    "expire_le" TIMESTAMPTZ(3) NOT NULL,
    "reponse" "reponse_sollicitation" NOT NULL DEFAULT 'en_attente',
    "motif_refus" TEXT,
    "jeton_hash" TEXT NOT NULL,
    "repondu_le" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sollicitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mission_evenements" (
    "id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "de_statut" TEXT,
    "vers_statut" TEXT,
    "details" JSONB,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mission_evenements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commissions" (
    "id" UUID NOT NULL,
    "mission_id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "partenaire_id" UUID NOT NULL,
    "taux" DECIMAL(5,2) NOT NULL,
    "montant_ht_eur" DECIMAL(10,2),
    "montant_eur" DECIMAL(10,2),
    "statut" "statut_commission" NOT NULL DEFAULT 'prevue',
    "due_le" TIMESTAMPTZ(3),
    "payee_le" TIMESTAMPTZ(3),
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interventions" (
    "id" UUID NOT NULL,
    "rendez_vous_id" UUID NOT NULL,
    "statut" "statut_intervention" NOT NULL,
    "montant_ht_declare" DECIMAL(10,2),
    "paye" BOOLEAN NOT NULL DEFAULT false,
    "declaree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifie_le" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "interventions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "partenariats_partenaire_id_idx" ON "partenariats"("partenaire_id");

-- CreateIndex
CREATE UNIQUE INDEX "partenariats_apporteur_id_partenaire_id_key" ON "partenariats"("apporteur_id", "partenaire_id");

-- CreateIndex
CREATE UNIQUE INDEX "missions_demande_id_key" ON "missions"("demande_id");

-- CreateIndex
CREATE UNIQUE INDEX "missions_rendez_vous_id_key" ON "missions"("rendez_vous_id");

-- CreateIndex
CREATE INDEX "missions_entreprise_id_statut_idx" ON "missions"("entreprise_id", "statut");

-- CreateIndex
CREATE INDEX "missions_statut_echeance_le_idx" ON "missions"("statut", "echeance_le");

-- CreateIndex
CREATE UNIQUE INDEX "sollicitations_jeton_hash_key" ON "sollicitations"("jeton_hash");

-- CreateIndex
CREATE INDEX "sollicitations_mission_id_idx" ON "sollicitations"("mission_id");

-- CreateIndex
CREATE INDEX "sollicitations_reponse_expire_le_idx" ON "sollicitations"("reponse", "expire_le");

-- CreateIndex
CREATE INDEX "sollicitations_entreprise_partenaire_id_reponse_idx" ON "sollicitations"("entreprise_partenaire_id", "reponse");

-- CreateIndex
CREATE INDEX "mission_evenements_mission_id_cree_le_idx" ON "mission_evenements"("mission_id", "cree_le");

-- CreateIndex
CREATE UNIQUE INDEX "commissions_mission_id_key" ON "commissions"("mission_id");

-- CreateIndex
CREATE INDEX "commissions_apporteur_id_statut_idx" ON "commissions"("apporteur_id", "statut");

-- CreateIndex
CREATE INDEX "commissions_partenaire_id_statut_idx" ON "commissions"("partenaire_id", "statut");

-- CreateIndex
CREATE UNIQUE INDEX "interventions_rendez_vous_id_key" ON "interventions"("rendez_vous_id");

-- AddForeignKey
ALTER TABLE "partenariats" ADD CONSTRAINT "partenariats_apporteur_id_fkey" FOREIGN KEY ("apporteur_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partenariats" ADD CONSTRAINT "partenariats_partenaire_id_fkey" FOREIGN KEY ("partenaire_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_entreprise_id_fkey" FOREIGN KEY ("entreprise_id") REFERENCES "entreprises"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_demande_id_fkey" FOREIGN KEY ("demande_id") REFERENCES "demandes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_categorie_id_fkey" FOREIGN KEY ("categorie_id") REFERENCES "categories_intervention"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_partenariat_id_fkey" FOREIGN KEY ("partenariat_id") REFERENCES "partenariats"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missions" ADD CONSTRAINT "missions_rendez_vous_id_fkey" FOREIGN KEY ("rendez_vous_id") REFERENCES "rendez_vous"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sollicitations" ADD CONSTRAINT "sollicitations_mission_id_fkey" FOREIGN KEY ("mission_id") REFERENCES "missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sollicitations" ADD CONSTRAINT "sollicitations_partenariat_id_fkey" FOREIGN KEY ("partenariat_id") REFERENCES "partenariats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sollicitations" ADD CONSTRAINT "sollicitations_artisan_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_evenements" ADD CONSTRAINT "mission_evenements_mission_id_fkey" FOREIGN KEY ("mission_id") REFERENCES "missions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_mission_id_fkey" FOREIGN KEY ("mission_id") REFERENCES "missions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventions" ADD CONSTRAINT "interventions_rendez_vous_id_fkey" FOREIGN KEY ("rendez_vous_id") REFERENCES "rendez_vous"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────
-- Ajouts écrits à la main (Prisma ne sait pas exprimer ces contraintes).
-- ─────────────────────────────────────────────────────────────────────────────

-- Une entreprise ne peut pas être son propre partenaire.
ALTER TABLE "partenariats" ADD CONSTRAINT "partenariats_entreprises_differentes"
  CHECK ("apporteur_id" <> "partenaire_id");
ALTER TABLE "partenariats" ADD CONSTRAINT "partenariats_taux_valide"
  CHECK ("taux_commission" >= 0 AND "taux_commission" <= 100);
ALTER TABLE "partenariats" ADD CONSTRAINT "partenariats_priorite_valide"
  CHECK ("priorite" BETWEEN 1 AND 5);

-- Une seule acceptation possible par mission (garde-fou en plus du verrou applicatif).
CREATE UNIQUE INDEX "sollicitations_une_acceptation_par_mission"
  ON "sollicitations" ("mission_id") WHERE ("reponse" = 'acceptee');

ALTER TABLE "sollicitations" ADD CONSTRAINT "sollicitations_creneau_valide"
  CHECK ("creneau_fin" > "creneau_debut");
