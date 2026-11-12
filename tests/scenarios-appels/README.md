# tests/scenarios-appels/

Un fichier JSON par appel-test de [TESTS.md](../../docs/TESTS.md) §3 (N = normal, U = urgent, P = piège).

```bash
pnpm test:appels          # rejoue tous les scénarios et affiche ✅ / ❌
pnpm test:appels -- N1 U2 # seulement certains scénarios
```

## Ce que ça teste (et ce que ça ne teste pas)
- L'« agent » est ici un **script** : il appelle les outils du backend dans l'ordre écrit dans le fichier.
- On vérifie donc tout ce que le **backend** garantit : états renvoyés, garde-fous, rendez-vous créés, SMS envoyés (faux fournisseur), issue de l'appel.
- Deux contrôles s'appliquent à **tous** les scénarios, même s'ils ne sont pas écrits dans le fichier :
  aucune formulation de confirmation sans état `confirme` / `acceptee`, et aucun rendez-vous hors zone.
- Ce n'est **pas** un test de la conversation (compréhension, ton, respect du prompt). Cela demandera le vrai agent vocal, ou un client simulé par un LLM (clé d'API nécessaire).

## Format d'un scénario
| Champ | Rôle |
|---|---|
| `id`, `titre` | Identifiant de TESTS.md et description. |
| `maintenant` | Date et heure de l'appel, heure de Paris (défaut : jeudi 12 novembre 2026, 9 h). |
| `appelant` | Numéro de l'appelant ; `null` = numéro masqué. |
| `contexte` | Mise en place : `artisan_complet`, `complet_jusquau`, `partenaires` (nombre de confrères), `transfert_actif`, `rdv_existant`. |
| `etapes` | Liste d'étapes. `outil` : appel d'un outil avec ses `arguments` et ce qui est `attendu`. `partenaire` : un confrère accepte ou refuse. `panne` : simule une panne (agenda, sms, email, geocodeur). `horloge` : avance le temps. |
| `fin` | Webhook de fin d'appel (raison, transcription). |
| `attendu` | Résultat final : `issue`, catégorie, urgence, nombre de rendez-vous confirmés, SMS reçus… |

Dans les arguments, `$creneau1.jeton` désigne le 1ᵉʳ créneau proposé, `$mission_id` la mission lancée, `$rdv_existant_id` le rendez-vous déjà pris.

L'artisan de test couvre Chambéry, Aix-les-Bains et Annecy, et travaille du lundi au vendredi, 8 h–12 h et 13 h 30–18 h.
