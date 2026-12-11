// Tableau de bord PROVISOIRE, servi directement par le backend (http://127.0.0.1:4000/app).
// Une page HTML + un script, sans outil de construction : de quoi consulter et piloter
// l'essentiel dès maintenant. Le vrai dashboard Next.js (ADR 0001, tâche 4.01) reste à faire ;
// il utilisera exactement la même API. Voir ADR 0014.
//
// Sécurité : toutes les données sont insérées avec `textContent` (jamais de HTML construit à
// partir de données), et la page est servie avec une politique CSP stricte.
import type { FastifyInstance } from 'fastify';
import { registerDemo } from './demo.ts';
import { registrationScript } from './inscription.ts';

const HTML = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Secrétaire IA — tableau de bord</title>
<link rel="stylesheet" href="/app/style.css">
</head><body>
<header><strong>Secrétaire IA</strong> <span id="qui"></span>
<button id="deconnexion" hidden>Se déconnecter</button></header>
<nav id="onglets" hidden></nav>
<main id="contenu"><p>Chargement…</p></main>
<script src="/app/app.js"></script>
</body></html>`;

const CSS = `
.appeler{display:inline-block;padding:.75rem;color:#085b42;font-weight:700} nav{flex-wrap:wrap} [hidden]{display:none!important} :focus-visible{outline:3px solid #1972b9;outline-offset:2px} *{box-sizing:border-box} body{font-family:system-ui,sans-serif;margin:0;background:#f4f5f7;color:#1c1e21}
header{background:#12355b;color:#fff;padding:.7rem 1rem;display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
header span{opacity:.85;font-size:.9rem;flex:1}
nav{display:flex;gap:.25rem;overflow-x:auto;background:#fff;border-bottom:1px solid #d9dde3;padding:.4rem .5rem}
nav button{background:none;border:0;padding:.55rem .8rem;border-radius:.5rem;font-size:.95rem;white-space:nowrap;cursor:pointer}
nav button.actif{background:#12355b;color:#fff}
main{max-width:60rem;margin:0 auto;padding:1rem}
.carte{background:#fff;border-radius:.75rem;padding:.9rem 1rem;margin:0 0 .75rem;box-shadow:0 1px 2px #0001}
.carte h3{margin:0 0 .35rem;font-size:1rem} .carte p{margin:.2rem 0}
.gris{color:#5c6470;font-size:.88rem} .urgent{color:#b42318;font-weight:700}
.puce{display:inline-block;background:#e4e7ec;border-radius:1rem;padding:.1rem .6rem;font-size:.8rem;margin-right:.3rem}
.chiffres{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:.75rem}
.chiffres .carte strong{display:block;font-size:1.7rem}
button.action,input[type=submit]{background:#0b6e4f;color:#fff;border:0;border-radius:.5rem;padding:.55rem .9rem;font-size:.95rem;cursor:pointer;margin:.3rem .3rem 0 0}
button.secondaire{background:#e4e7ec;color:#1c1e21}
header button{background:#ffffff22;color:#fff;border:0;border-radius:.5rem;padding:.4rem .7rem;cursor:pointer}
label{display:block;margin:.6rem 0 .2rem;font-size:.9rem} input,select,textarea{width:100%;padding:.55rem;border:1px solid #c5cad3;border-radius:.5rem;font-size:1rem}
input[type=checkbox]{width:auto;margin-right:.4rem} pre{white-space:pre-wrap;font-family:inherit;background:#f4f5f7;padding:.6rem;border-radius:.5rem}
.message{background:#fff7e6;border:1px solid #f0c36d;border-radius:.6rem;padding:.7rem;margin:.6rem 0}
.navigation-mobile{display:none}
.inscription{max-width:34rem;margin:auto}
.inscription fieldset{margin:1rem 0;border:1px solid #d9dde3;border-radius:.5rem}
.inscription legend{font-weight:600}
.inscription button:disabled,.inscription input:disabled{opacity:.55}
@media (max-width: 480px){
  nav{padding:.35rem 1rem .5rem;overflow:visible}
  nav button{display:none}
  .navigation-mobile{display:block;width:100%;margin:0}
  .navigation-mobile select{display:block;margin-top:.2rem}
  button,input,select,textarea,main a{min-height:44px}
  input[type=checkbox]{min-height:0}
  label:has(input[type=checkbox]){display:flex;align-items:center;gap:.45rem;min-height:44px;margin:0}
  main a{display:inline-flex;align-items:center}
  main,header{overflow-wrap:anywhere}
  fieldset{min-inline-size:0}
  button.action,input[type=submit]{margin-right:0}
  .chiffres{grid-template-columns:repeat(2,minmax(0,1fr))}
}
`;

// Script du tableau de bord (JavaScript simple, exécuté par le navigateur).
const JS = String.raw`
'use strict';
const contenu = document.getElementById('contenu');
const onglets = document.getElementById('onglets');

function el(balise, proprietes, ...enfants) {
  const e = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(proprietes || {})) {
    if (cle === 'classe') e.className = valeur;
    else if (cle.startsWith('on')) e.addEventListener(cle.slice(2), valeur);
    else if (valeur !== false && valeur !== null && valeur !== undefined) e.setAttribute(cle, valeur === true ? '' : valeur);
  }
  for (const enfant of enfants.flat()) {
    if (enfant === null || enfant === undefined || enfant === false) continue;
    e.append(enfant instanceof Node ? enfant : document.createTextNode(String(enfant)));
  }
  return e;
}
async function api(methode, chemin, corps) {
  if (typeof demoRequest === 'function') return demoRequest(methode, chemin, corps);
  const reponse = await fetch(chemin, {
    method: methode,
    headers: corps === undefined ? {} : { 'content-type': 'application/json' },
    body: corps === undefined ? undefined : JSON.stringify(corps),
    credentials: 'same-origin',
  });
  let donnees = null;
  try { donnees = await reponse.json(); } catch (e) { donnees = null; }
  return { ok: reponse.ok, statut: reponse.status, donnees };
}
const quand = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const tel = (n) => (n || '').replace(/^\+33(\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '0$1 $2 $3 $4 $5') || 'numéro inconnu';
const ISSUES = { rdv: 'RDV pris', mission: 'Transmis à un confrère', message: 'Message', transfert: 'Transféré', abandon: 'Interrompu', hors_sujet: 'Hors sujet', faux_appel: 'Faux appel', erreur: 'Erreur', hors_zone: 'Hors zone' };
const afficher = (...noeuds) => contenu.replaceChildren(...noeuds.flat());
const vide = (texte) => el('p', { classe: 'gris' }, texte);
const carte = (...enfants) => el('div', { classe: 'carte' }, ...enfants);
const dateParis = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const jourAgenda = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
function afficherSemaine(rendezVous, decalage, fiche) {
  // On décale la date civile, pas l’heure du rendez-vous, pour garder des semaines de sept jours.
  const lundi = new Date(dateParis.format(Date.now()) + 'T00:00:00Z');
  lundi.setUTCDate(lundi.getUTCDate() - ((lundi.getUTCDay() + 6) % 7) + decalage * 7);
  const jours = Array.from({length:7}, (_, index) => {
    const jour = new Date(lundi);
    jour.setUTCDate(lundi.getUTCDate() + index);
    return jour;
  });
  const semaine = (suivante) => afficherSemaine(rendezVous, suivante, fiche);
  afficher(el('h1', {}, 'Vue semaine'),
    el('p', {role:'status'}, 'Du ', jourAgenda.format(jours[0]), ' au ', jourAgenda.format(jours[6])),
    el('div', {},
      el('button', {classe:'action secondaire', onclick:()=>semaine(decalage - 1)}, 'Semaine précédente'),
      el('button', {classe:'action secondaire', onclick:()=>semaine(decalage + 1)}, 'Semaine suivante'),
      el('button', {classe:'action secondaire', onclick:PAGES['Rendez-vous']}, 'Voir la liste')),
    jours.map(jour => {
      const date = jour.toISOString().slice(0, 10);
      const visites = rendezVous.filter(visit => dateParis.format(new Date(visit.debut)) === date);
      return el('section', {}, el('h2', {}, jourAgenda.format(jour)),
        visites.length ? visites.map(fiche) : vide('Aucun rendez-vous'));
    }));
}
function alerte(texte) { contenu.prepend(el('div', { classe: 'message', role:'status' }, texte)); }
async function agir(methode, chemin, corps, recharger) {
  const r = await api(methode, chemin, corps);
  if (!r.ok) alerte('Action refusée : ' + ((r.donnees && r.donnees.etat) || r.statut));
  else await recharger();
}

async function premierDemarrage() {
  const {donnees: profil} = await api('GET', '/configuration-demo');
  const champ = (nom, label, type, max) => el('label', {}, label,
    el('input', {name:nom, type, value:profil[nom], maxlength:max, required:true}));
  const choix = (nom, valeurs) => valeurs.map(valeur =>
    el('label', {}, el('input', {type:'checkbox', name:nom, value:valeur, checked:profil[nom].includes(valeur)}), valeur));
  afficher(el('h1', {}, 'Premier démarrage'),
    carte(el('p', {}, 'Agenda simulé : prêt'), el('p', {}, 'Ligne téléphonique simulée : prête'),
      el('p', {}, 'Ces réglages servent à la démonstration. Les rendez-vous d’exemple sont déjà préparés.')),
    el('form', {classe:'carte', onsubmit:async (ev) => {
      ev.preventDefault();
      const formulaire = new FormData(ev.target);
      const profil = {
        entreprise:formulaire.get('entreprise').trim(), metier:formulaire.get('metier'),
        zone:formulaire.get('zone').trim(), jours:formulaire.getAll('jours'),
        ouverture:formulaire.get('ouverture'), fermeture:formulaire.get('fermeture'),
        categories:formulaire.getAll('categories')
      };
      await agir('PATCH', '/configuration-demo', profil, async () => {
        document.getElementById('qui').textContent = profil.entreprise + ' — Démonstration · données fictives';
        await premierDemarrage();
        alerte('Configuration fictive enregistrée.');
      });
    }},
      champ('entreprise', 'Nom de l’entreprise', 'text', 100),
      el('label', {}, 'Métier', el('select', {name:'metier'},
        ['Plomberie et chauffage', 'Plomberie', 'Chauffage'].map(metier =>
          el('option', {value:metier, selected:metier === profil.metier}, metier)))),
      champ('zone', 'Zone d’intervention (communes)', 'text', 150),
      el('fieldset', {}, el('legend', {}, 'Jours travaillés'),
        choix('jours', ['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'])),
      champ('ouverture', 'Heure de début', 'time'),
      champ('fermeture', 'Heure de fin', 'time'),
      el('fieldset', {}, el('legend', {}, 'Types d’intervention'),
        choix('categories', ['Fuite','Canalisation bouchée','Chauffe-eau','Chauffage','Installation','Dépannage','Devis'])),
      el('input', {type:'submit', value:'Enregistrer la configuration'})));
}

async function administrationDemo() {
  const [entreprises, appels] = await Promise.all([api('GET', '/admin/entreprises'), api('GET', '/admin/appels')]);
  const euros = new Intl.NumberFormat('fr-FR', {style:'currency', currency:'EUR'});
  const noms = new Map(entreprises.donnees.map(e => [e.id, e.raison_sociale]));
  afficher(el('h1', {}, 'Administration'),
    el('p', {}, 'Aperçu en lecture seule. Entreprises, appels et coûts fictifs.'),
    el('h2', {}, 'Entreprises et activité sur 30 jours'),
    entreprises.donnees.map(e => carte(
      el('h3', {}, e.raison_sociale),
      el('p', {}, e.actif ? 'Active' : 'Inactive'),
      el('p', {}, e.appels_30_jours, ' appels · ', e.minutes_30_jours, ' min'),
      el('p', {}, 'Coût voix simulé : ', euros.format(Number(e.cout_voix_30_jours_eur))))),
    el('h2', {}, 'Appels en erreur'),
    appels.donnees.length ? appels.donnees.map(a => carte(
      el('h3', {}, noms.get(a.entreprise_id) || 'Entreprise inconnue'),
      el('p', {}, quand(a.debut), ' · ', a.duree_s, ' s · ', ISSUES[a.issue]))) : vide('Aucun appel en erreur.'));
}

const REPONSES_MISSION = {en_attente:'En attente', acceptee:'Acceptée', refusee:'Refusée', expiree:'Expirée', annulee:'Annulée'};
const LIEN_PROPOSITION = '#proposition/';
async function ouvrirPropositionDemo() {
  const id = location.hash.slice(LIEN_PROPOSITION.length);
  const chemin = '/propositions-demo/' + id;
  const resultat = await api('GET', chemin);
  document.getElementById('ecran-mobile').value = 'Missions';
  const retour = el('button', {classe:'action secondaire', onclick:()=>ouvrir('Missions')}, 'Retour aux missions');
  if (!resultat.ok) return afficher(el('h1', {}, 'Proposition introuvable'), retour);
  const m = resultat.donnees;
  const sms = m.sms_client;
  const repondre = decision => agir('POST', chemin, {decision}, ouvrirPropositionDemo);
  afficher(el('h1', {}, 'Proposition partenaire · Démo'),
    carte(el('h2', {}, m.categorie, ' · ', m.commune),
      el('p', {}, 'Proposée par ', m.apporteur),
      el('p', {role:'status'}, REPONSES_MISSION[m.reponse]),
      el('p', {}, m.rendez_vous_id ? 'Rendez-vous confirmé dans la démo : ' : 'Créneau proposé : ', quand(m.creneau.debut)),
      m.reponse === 'acceptee' ? el('p', {}, [m.client.nom, tel(m.client.telephone), m.adresse].join(' · ')) : null,
      m.reponse === 'en_attente' ? [
        el('button', {classe:'action', onclick:()=>repondre('accepter')}, 'Accepter la proposition'),
        el('button', {classe:'action secondaire', onclick:()=>repondre('refuser')}, 'Refuser la proposition')
      ] : null),
    sms ? carte(
      el('h2', {}, 'SMS de confirmation · aperçu client'),
      el('p', {classe:'gris'}, 'Message simulé, aucun envoi. Destinataire : ', sms.destinataire.nom, ' · ', tel(sms.destinataire.telephone)),
      el('p', {}, sms.apporteur, ' : votre demande est prise en charge par ', sms.partenaire,
        ', artisan partenaire. Rendez-vous confirmé le ', quand(sms.debut), '.')) : [],
    retour);
}

const PAGES = {
  ...(typeof demoRequest === 'function' ? {'Premier démarrage': premierDemarrage} : {}),
  'Accueil': async () => {
    const r = await api('GET', '/tableau-de-bord');
    const d = r.donnees;
    const chiffre = (n, texte) => carte(el('strong', {}, n), texte);
    const rdvs = await api('GET', '/rendez-vous');
    // Une réponse lente de l'accueil ne doit pas recouvrir l'onglet déjà choisi.
    if (onglets.hidden || document.getElementById('ecran-mobile').value !== 'Accueil') return;
    const prochain = rdvs.ok && rdvs.donnees.filter(v => v.statut === 'confirme' && Date.parse(v.debut) >= Date.now()).sort((a,b) => Date.parse(a.debut)-Date.parse(b.debut))[0];
    afficher(el('h1', {}, 'Votre journée'), carte(el('h2', {}, 'Rappels à traiter'), el('p', {}, d.demandes_a_rappeler + ' à rappeler · ' + d.dont_urgentes + ' en urgence'), el('button', {classe:'action', onclick:()=>ouvrir('À rappeler')}, 'Voir les rappels')), carte(el('h2', {}, 'Prochain rendez-vous'), el('p', {}, prochain ? quand(prochain.debut) + ' · ' + (prochain.adresse || 'Adresse à préciser') : rdvs.ok ? 'Aucun rendez-vous confirmé dans les 14 prochains jours.' : 'Agenda indisponible.'), el('button',{classe:'action secondaire',onclick:()=>ouvrir('Rendez-vous')}, 'Voir les rendez-vous')), el('div', { classe: 'chiffres' },
      chiffre(d.appels_7_jours, 'appels sur 7 jours'),


      chiffre(d.rendez_vous_a_venir, 'rendez-vous à venir'),
      chiffre(d.missions_en_cours, 'missions en recherche'),
      chiffre(d.commissions_a_recevoir, 'commissions à recevoir')));
  },
  'Appels': async () => {
    const r = await api('GET', '/appels');
    if (r.donnees.appels.length === 0) return afficher(vide('Aucun appel pour l’instant.'));
    afficher(r.donnees.appels.map((a) => {
      const s = a.resume || {};
      return carte(
        el('h3', {}, s.urgence ? el('span', { classe: 'urgent' }, 'URGENT — ') : null, ISSUES[a.issue] || 'En cours', ' · ', quand(a.debut)),
        el('p', {}, (s.client && s.client.nom) || 'Nom non donné', ' — ', tel((s.client && s.client.telephone) || a.numero_appelant)),
        el('p', { classe: 'gris' }, [s.categorie_nom, s.commune, s.rendez_vous && s.rendez_vous.libelle].filter(Boolean).join(' · ')),
        s.description ? el('p', {}, s.description) : null,
        el('button', { classe: 'action secondaire', onclick: () => detailAppel(a.id) }, 'Voir le détail'));
    }));
  },
  'À rappeler': async () => {
    const r = await api('GET', '/demandes?statut=a_rappeler');
    if (r.donnees.length === 0) return afficher(vide('Personne à rappeler. 👍'));
    afficher(el('h1', {}, 'À rappeler'), r.donnees.sort((a,b)=>Number(b.urgence)-Number(a.urgence)).map((d) => carte(
      el('h3', {}, d.urgence ? el('span', { classe: 'urgent' }, 'URGENT — ') : null, (d.client && d.client.nom) || 'Nom non donné', ' — ', tel(d.client && d.client.telephone)),
      el('p', { classe: 'gris' }, [d.categorie && d.categorie.nom, d.commune, d.etiquette, quand(d.cree_le)].filter(Boolean).join(' · ')),
      d.description ? el('p', {}, d.description) : null,
      d.rappel_souhaite ? el('p', { classe: 'gris' }, 'Rappel souhaité : ', d.rappel_souhaite) : null,
      d.client && /^\+\d{7,15}$/.test(d.client.telephone) ? el('a', {href:'tel:'+d.client.telephone, classe:'appeler'}, 'Appeler '+tel(d.client.telephone)) : null,
      el('button', { classe: 'action secondaire', onclick: () => agir('PATCH', '/demandes/' + d.id, { traitee: true }, async()=>{await PAGES['À rappeler'](); alerte('Demande marquée comme traitée.');}) }, 'Marquer comme traitée'))));
  },
  'Rendez-vous': async () => {
    const r = await api('GET', '/rendez-vous');
    if (r.donnees.length === 0) return afficher(vide('Aucun rendez-vous dans les 14 prochains jours.'));
    const fiche = (v) => carte(
      el('h3', {}, quand(v.debut), ' → ', new Date(v.fin).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })),
      el('p', {}, el('span', { classe: 'puce' }, {confirme:'Confirmé', termine:'Terminé', annule:'Annulé'}[v.statut] || v.statut), v.mission ? el('span', { classe: 'puce' }, 'mission partenaire') : null, v.artisan.prenom),
      el('p', {}, (v.client && v.client.nom) || 'Client', ' — ', tel(v.client && v.client.telephone)),
      el('p', { classe: 'gris' }, [v.demande && v.demande.categorie && v.demande.categorie.nom, v.adresse].filter(Boolean).join(' · ')),
      v.intervention ? el('p', {}, v.intervention.statut === 'realisee' ? 'Intervention réalisée' : 'Intervention non réalisée',
        v.intervention.montant_ht_declare != null ? ' · ' + v.intervention.montant_ht_declare + ' € HT' : '',
        v.intervention.paye ? ' · Client réglé' : '') : null,
      v.statut === 'confirme' && (typeof demoRequest !== 'function' || Date.parse(v.fin) <= Date.now()) ? el('button', { classe: 'action secondaire', onclick: () => declarer(v.id) }, 'Déclarer l’intervention') : null,
      typeof demoRequest !== 'function' && v.intervention?.statut === 'realisee' && !v.intervention.paye ? el('button',{classe:'action secondaire',onclick:()=>declarer(v.id,v.intervention.montant_ht_declare)},'Enregistrer le règlement du client') : null);
    afficher(typeof demoRequest === 'function'
      ? el('button', {classe:'action secondaire', onclick:()=>afficherSemaine(r.donnees, 0, fiche)}, 'Voir la semaine')
      : [], r.donnees.map(fiche));
  },
  'Partenaires': async () => {
    const r = await api('GET', '/partenariats');
    const invitations = typeof demoRequest === 'function' ? null : await api('GET','/partenariats/invitations-sms');
    const formulaire = el('form', { classe: 'carte', onsubmit: async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const submit=e.target.querySelector('input[type=submit]');
      submit.disabled=true;
      try{
        const sent=await api('POST', '/partenariats/invitations', { contact: f.get('contact'), taux_commission: Number(f.get('taux')) });
        if(!sent.ok)return alerte(invitationErrors[sent.donnees?.etat] || sent.donnees?.etat || 'Invitation impossible.');
        await PAGES['Partenaires']();
        alerte(sent.donnees.statut==='sms_envoye'?'SMS fictif envoyé. Le lien est valable 72 heures.':'Invitation disponible dans le tableau du partenaire.');
      }catch{alerte('Vérifiez votre connexion puis la liste des invitations.')}finally{submit.disabled=false;}
    } },
      el('h3', {}, invitations?.ok?'Inviter un artisan':'Inviter un artisan déjà inscrit'),
      invitations?.ok ? el('p',{classe:'gris'},'Un nouveau mobile français recevra un lien d’inscription par SMS fictif. Une entreprise déjà inscrite retrouvera l’invitation dans son tableau.') : null,
      typeof demoRequest === 'function' ? el('p', {}, 'Le contact fictif est prérempli. Aucun message ne sera envoyé.') : null,
      el('label', {for:'contact'}, 'Son e-mail ou son téléphone'), el('input', { id:'contact', name: 'contact', value: typeof demoRequest === 'function' ? demoContact : '', required: true }),
      el('label', {}, 'Commission proposée (% du montant HT)'), el('input', { name: 'taux', type: 'number', min: '0', max: '50', step: '0.5', value: '10', required: true }),
      el('input', { type: 'submit', value: 'Envoyer l’invitation' }));
    const bouton = (texte, action, id) => el('button', { classe: 'action secondaire', onclick: () => agir('POST', '/partenariats/' + id + '/' + action, undefined, PAGES['Partenaires']) }, texte);
    afficher(r.donnees.map((p) => carte(
      el('h3', {}, p.autre_entreprise),
      el('p', {}, el('span', { classe: 'puce' }, p.statut), p.mon_role === 'apporteur' ? 'Je lui transmets des missions' : 'Il me transmet des missions'),
      el('p', { classe: 'gris' }, 'Commission : ', p.taux_commission, ' % · priorité ', p.priorite),
      p.statut === 'invite' && p.mon_role === 'partenaire' ? [bouton('Accepter', 'accepter', p.id), bouton('Refuser', 'refuser', p.id)] : null,
      p.statut === 'actif' ? bouton('Suspendre', 'suspendre', p.id) : null,
      p.statut === 'suspendu' ? bouton('Reprendre', 'reprendre', p.id) : null)), formulaire,
      invitations?.ok ? [
        el('h2',{},'Invitations par SMS'),
        el('p',{},el('a',{href:'/dev/notifications',target:'_blank',rel:'noreferrer'},'Consulter les messages fictifs')),
        invitations.donnees.map(i=>carte(el('h3',{},i.mobile,' · ',i.taux_commission,' % HT'),
          el('p',{},({envoi:'Envoi en cours',envoyee:'En attente jusqu’au '+quand(i.expire_le),refusee:'Refusée',annulee:'Annulée',expiree:'Expirée',echec:'Échec de l’envoi'})[i.statut]),
          i.statut==='envoyee'?bouton('Annuler l’invitation','annuler','invitations-sms/'+i.id):null))
      ].flat() : []);
  },
  'Missions': async () => {
    const [donnees, recues] = await Promise.all([api('GET', '/missions?sens=donnees'), api('GET', '/missions?sens=recues')]);
    afficher(
      el('h2', {}, 'Missions transmises'),
      donnees.donnees.length === 0 ? vide('Aucune.') : donnees.donnees.map((m) => carte(
        el('h3', {}, m.categorie, ' · ', m.commune || ''),
        el('p', {}, el('span', { classe: 'puce' }, m.statut), m.partenaire || 'aucun partenaire pour l’instant'),
        el('p', { classe: 'gris' }, quand(m.lancee_le), m.commission ? ' · commission ' + m.commission.statut : ''))),
      el('h2', {}, 'Missions reçues'),
      recues.donnees.length === 0 ? vide('Aucune.') : recues.donnees.map((m) => carte(
        el('h3', {}, m.categorie, ' · ', m.commune || ''),
        el('p', {}, el('span', { classe: 'puce' }, REPONSES_MISSION[m.reponse] || m.reponse), 'Proposée par ', m.apporteur),
        el('p', { classe: 'gris' }, m.reponse === 'acceptee' && m.rendez_vous_id ? 'Rendez-vous confirmé : ' : 'Créneau proposé : ', quand(m.creneau.debut)),
        m.reponse === 'acceptee' && (m.client || m.adresse)
          ? el('p', {}, [m.client?.nom, m.client?.telephone && tel(m.client.telephone), m.adresse].filter(Boolean).join(' · '))
          : null,
        typeof demoRequest === 'function' ? el('a', {href:LIEN_PROPOSITION + m.id}, 'Ouvrir la proposition · ' + m.categorie) : null)));
  },
  'Commissions': async () => {
    const r = await api('GET', '/commissions');
    if (r.donnees.length === 0) return afficher(vide('Aucune commission pour l’instant.'));
    afficher(el('p', { classe: 'gris' }, 'Suivi uniquement : aucun paiement n’est effectué par la plateforme.'), r.donnees.map((c) => carte(
      el('h3', {}, c.sens === 'a_recevoir' ? 'À recevoir de ' : 'À verser à ', c.autre_entreprise || ''),
      el('p', {}, el('span', { classe: 'puce' }, {prevue:'Prévue',due:'Due',payee:'Payée',annulee:'Annulée'}[c.statut] || c.statut), c.montant_eur ? c.montant_eur + ' €' : 'montant à venir', ' (', c.taux, ' %', c.montant_ht_eur ? ' de ' + c.montant_ht_eur + ' € HT' : '', ')'),
      el('p', { classe: 'gris' }, c.categorie, ' · ', quand(c.date_mission)),
      c.sens === 'a_recevoir' && c.statut === 'due' ? el('button', { classe: 'action', onclick: () => agir('PATCH', '/commissions/' + c.id, { statut: 'payee' }, PAGES['Commissions']) }, 'J’ai reçu ce paiement') : null)));
  },
  'Paramètres': async () => {
    const r = await api('GET', '/entreprise');
    const e = r.donnees; const a = e.assistant || {};
    const coche = (nom, texte, valeur) => el('label', {}, el('input', { type: 'checkbox', name: nom, checked: valeur ? true : false }), texte);
    afficher(carte(el('h3', {}, e.raison_sociale), el('p', { classe: 'gris' }, 'Numéro de l’assistant : ', e.numeros.map(tel).join(', ') || 'aucun'),
      el('p', { classe: 'gris' }, 'Accueil prononcé :'), el('pre', {}, e.accueil_effectif)),
      el('form', { classe: 'carte', onsubmit: (ev) => {
        ev.preventDefault();
        const f = new FormData(ev.target);
        agir('PATCH', '/entreprise/assistant', {
          assistant_actif: f.has('assistant_actif'), transfert_actif: f.has('transfert_actif'),
          partenaires_actifs: f.has('partenaires_actifs'), rappels_actifs: f.has('rappels_actifs'), devis_en_message: f.has('devis_en_message'),
          message_accueil: f.get('message_accueil') || null, numero_transfert: f.get('numero_transfert') || null,
          transfert_debut: f.get('transfert_debut'), transfert_fin: f.get('transfert_fin'),
        }, PAGES['Paramètres']);
      } },
        el('h3', {}, 'Réglages de l’assistant'),
        coche('assistant_actif', 'Assistant activé', a.assistant_actif !== false),
        el('label', {}, 'Message d’accueil personnalisé (l’annonce « assistant virtuel » est toujours ajoutée)'),
        el('textarea', { name: 'message_accueil', rows: '3' }, a.message_accueil || ''),
        coche('transfert_actif', 'Autoriser le transfert d’appel vers moi', a.transfert_actif),
        el('label', {}, 'Numéro de transfert'), el('input', { name: 'numero_transfert', value: a.numero_transfert || '' }),
        el('label', {}, 'Transfert possible de'), el('input', { name: 'transfert_debut', type: 'time', value: a.transfert_debut || '08:00' }),
        el('label', {}, 'à'), el('input', { name: 'transfert_fin', type: 'time', value: a.transfert_fin || '18:00' }),
        coche('partenaires_actifs', 'Proposer un confrère quand je suis complet', a.partenaires_actifs !== false),
        coche('rappels_actifs', 'Rappel SMS au client la veille du rendez-vous', a.rappels_actifs !== false),
        coche('devis_en_message', 'Demandes de devis : prendre un message plutôt qu’un rendez-vous', a.devis_en_message !== false),
        el('input', { type: 'submit', value: 'Enregistrer' })));
  },
  ...(typeof demoRequest === 'function' ? {'Administration': administrationDemo} : {}),
};

async function detailAppel(id) {
  const r = await api('GET', '/appels/' + id);
  const a = r.donnees;
  afficher(el('button', { classe: 'action secondaire', onclick: PAGES['Appels'] }, '← Retour'),
    carte(el('h3', {}, ISSUES[a.issue] || 'En cours', ' · ', quand(a.debut), a.duree_s ? ' · ' + a.duree_s + ' s' : ''),
      el('p', { classe: 'gris' }, 'Outils appelés : ', a.outils.map((o) => o.nom + ' (' + o.etat + ')').join(', ') || 'aucun'),
      el('h3', {}, 'Transcription'), el('pre', {}, a.transcription || 'Transcription non disponible (ou déjà effacée).')));
}
function declarer(id, montant='') {
  afficher(el('form', { classe: 'carte', onsubmit: (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const corps = { statut: f.get('statut'), paye: f.has('paye') };
    if (f.get('montant')) corps.montant_ht = String(f.get('montant'));
    agir('POST', '/rendez-vous/' + id + '/intervention', corps, PAGES['Rendez-vous']);
  } },
    el('h3', {}, 'Déclarer l’intervention'),
    el('label', {}, 'Résultat'), el('select', { name: 'statut' }, el('option', { value: 'realisee' }, 'Réalisée'), el('option', { value: 'non_realisee' }, 'Non réalisée')),
    el('label', {}, 'Montant HT facturé (€)'), el('input', { name: 'montant', inputmode: 'decimal', value:montant||'', placeholder: 'ex. 180,50' }),
    el('label', {}, el('input', { type: 'checkbox', name: 'paye' }), 'Le client a payé'),
    el('input', { type: 'submit', value: 'Enregistrer' }),
    el('button', { type: 'button', classe: 'action secondaire', onclick: PAGES['Rendez-vous'] }, 'Annuler')));
}

async function ouvrir(nom) {
  if (typeof demoRequest === 'function' && location.hash.startsWith(LIEN_PROPOSITION)) {
    history.replaceState(null, '', location.pathname + location.search);
  }
  for (const b of onglets.children) b.classList.toggle('actif', b.textContent === nom);
  document.getElementById('ecran-mobile').value = nom;
  afficher(el('p', { classe: 'gris' }, 'Chargement…'));
  try { await PAGES[nom](); } catch (e) { afficher(el('div', { classe: 'message' }, 'Impossible de charger cette page.')); }
}
function ecranConnexion(message) {
  onglets.hidden = true; document.getElementById('deconnexion').hidden = true; document.getElementById('qui').textContent = '';
  afficher(el('form', { classe: 'carte', onsubmit: async (ev) => {
    ev.preventDefault();
    const r = await api('POST', '/auth/lien-magique', { email: new FormData(ev.target).get('email') });
    ecranConnexion(r.ok ? 'Si un compte existe pour cette adresse, un lien de connexion vient d’être envoyé. En développement, il est visible sur la page /dev/notifications.' : 'Adresse invalide ou trop de demandes. Réessayez dans quelques minutes.');
  } },
    el('h3', {}, 'Connexion'), message ? el('div', { classe: 'message' }, message) : null,
    el('label', {for:'email'}, 'Votre adresse e-mail'), el('input', { id:'email', name: 'email', type: 'email', required: true, autocomplete: 'email' }),
    el('input', { type: 'submit', value: 'Recevoir un lien de connexion' })));
}
${registrationScript}
async function demarrer() {
  if(typeof demoRequest !== 'function' && location.hash.startsWith('#invitation=')){
    return registrationScreen(location.hash.slice('#invitation='.length)).catch(()=>alerte('Invitation inaccessible. Rechargez la page.'));
  }
  const moi = await api('GET', '/moi');
  if (!moi.ok) return ecranConnexion();
  document.getElementById('qui').textContent = moi.donnees.entreprise + ' — ' + moi.donnees.email;
  const bouton = document.getElementById('deconnexion');
  bouton.hidden = false;
  if (typeof demoRequest === 'function') { bouton.textContent = 'Recommencer la démo'; bouton.onclick = () => location.reload(); }
  else bouton.onclick = async () => { await api('POST', '/auth/deconnexion', {}); ecranConnexion('Vous êtes déconnecté.'); };
  const pages = Object.keys(PAGES);
  const menuMobile = el('select', {id:'ecran-mobile', onchange:event=>ouvrir(event.target.value)},
    pages.map(nom=>el('option', {value:nom}, nom)));
  onglets.replaceChildren(el('label', {classe:'navigation-mobile'}, 'Aller à', menuMobile),
    ...pages.map((nom) => el('button', { onclick: () => ouvrir(nom) }, nom)));
  onglets.hidden = false;
  if (typeof demoRequest === 'function') {
    window.addEventListener('hashchange', () => location.hash.startsWith(LIEN_PROPOSITION)
      ? ouvrirPropositionDemo() : ouvrir('Missions'));
    if (location.hash.startsWith(LIEN_PROPOSITION)) return ouvrirPropositionDemo();
  }
  ouvrir('Accueil');
}
demarrer();
`;

const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; " +
  "img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

export function enregistrerPageTableau(app: FastifyInstance, demoEnabled = false): void {
  if (demoEnabled) registerDemo(app, HTML, CSP);
  app.get('/app', (_requete, reponse) =>
    reponse
      .header('content-security-policy', CSP)
      .header('x-content-type-options', 'nosniff')
      .header('referrer-policy', 'no-referrer')
      .header('cache-control', 'no-store')
      .type('text/html; charset=utf-8')
      .send(
        demoEnabled
          ? HTML.replace('<main', '<a href="/demo">Essayer avec des données fictives</a><main')
          : HTML,
      ),
  );
  app.get('/app/app.js', (_requete, reponse) =>
    reponse
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'no-store')
      .type('text/javascript; charset=utf-8')
      .send(JS),
  );
  app.get('/app/style.css', (_requete, reponse) =>
    reponse
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'no-store')
      .type('text/css; charset=utf-8')
      .send(CSS),
  );
}
