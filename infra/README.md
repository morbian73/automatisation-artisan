# infra/

Tout ce qui sert à faire tourner le projet :
- `docker-compose.yml` pour PostgreSQL en local ;
- configuration du déploiement sur le PaaS en UE ([ADR 0005](../docs/decisions/0005-hebergement.md)) ;
- procédures de sauvegarde et de restauration.

Aucun secret ici : les valeurs réelles vivent uniquement dans les variables d'environnement (voir [.env.example](../.env.example)).

*Vide en Phase 0.*
