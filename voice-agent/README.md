# voice-agent/

Configuration **versionnée** de l'agent vocal hébergé chez le fournisseur choisi ([ADR 0002](../docs/decisions/0002-fournisseur-vocal.md)) :
- prompts (accueil, tronc commun, modules par métier) ;
- définitions des outils (JSON) pointant vers `backend/` `/agent/tools/*` ;
- export de la configuration du fournisseur (voix, STT, LLM, paramètres).

On **ne développe pas de moteur vocal** : ce dossier ne contient que de la configuration et des prompts.
L'agent ne décide de rien : il appelle les outils du backend ([FLUX_APPEL.md](../docs/FLUX_APPEL.md)).

*Vide en Phase 0.*
