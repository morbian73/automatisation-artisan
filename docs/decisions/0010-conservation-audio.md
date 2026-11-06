# ADR 0010 — Conservation des enregistrements audio

- **Statut** : Accepté (validé par le fondateur le 2026-11-06)
- **Date** : 2026-11-06

## Contexte
Les fournisseurs vocaux enregistrent souvent l'audio par défaut. L'audio est une donnée personnelle (voix) qui peut contenir des informations sensibles. Le cahier des charges demande de ne conserver les enregistrements que « si c'est nécessaire et correctement encadré ».

## Options
1. **Aucun audio conservé** : enregistrement désactivé chez le fournisseur (ou suppression immédiate via l'API). On garde la transcription 90 jours et le résumé structuré.
2. **Audio conservé 30 jours, pendant le pilote uniquement** : annonce « cet appel est enregistré », droit d'opposition, stockage chez le fournisseur (pas chez nous) et purge vérifiée.
3. Audio conservé longtemps : rejeté (risque disproportionné).

## Décision proposée
**Option 1 par défaut.** L'option 2 n'est activée que si les transcriptions ne suffisent pas pour diagnostiquer les problèmes du pilote, après validation d'un juriste.

## Conséquences
- + Conformité plus simple, message d'accueil plus court.
- − Débogage de la voix (accent, bruit) plus difficile : on s'appuie sur les transcriptions et les journaux de latence du fournisseur.
- Impact : paramètre `ENREGISTREMENT_AUDIO=false` dans [.env.example](../../.env.example) ; tâche de vérification de la rétention chez le fournisseur (Phase 5).
