import type { FastifyInstance } from 'fastify';

// Ce script vit uniquement dans l’onglet de démonstration. Aucune requête métier ne sort du navigateur.
const fixture = String.raw`
const start = Date.now();
const at = hours => new Date(start + hours * 3600000).toISOString();
const requests = [
  {id:'devis', client:{nom:'Alix Démo'}, urgence:false, commune:'Annecy', description:'Devis pour un lavabo.', cree_le:at(-2)},
  {id:'fuite', client:{nom:'Camille Démo'}, urgence:true, commune:'Chambéry', description:'Fuite en cours sous l’évier.', cree_le:at(-1)}
];
const calls = requests.map(d => ({id:d.id, debut:d.cree_le, issue:'message', resume:d}));
const commission = {id:'suivi', sens:'a_recevoir', autre_entreprise:'Atelier Démo Lac', montant_eur:20, taux:10, montant_ht_eur:200, categorie:'Chauffage', date_mission:at(-72), statut:'due'};
const visit = {id:'visite', debut:at(24), fin:at(25), statut:'confirme', adresse:'Adresse de démonstration, Chambéry', artisan:{prenom:'Morgan'}, client:{nom:'Lou Démo'}};
const pastVisit = {id:'visite-passee', debut:at(-2), fin:at(-1), statut:'confirme', artisan:{prenom:'Morgan'}, client:{nom:'Sacha Démo'}, intervention:null};
const cancelledVisit = {...visit, id:'visite-annulee', debut:at(48), fin:at(49), statut:'annule', client:{nom:'Noa Démo'}};
const laterVisit = {...visit, id:'visite-suivante', debut:at(168), fin:at(169), client:{nom:'Charlie Démo'}};
const visits = [pastVisit, visit, cancelledVisit, laterVisit];
const receivedMissions = [
  {id:'mission-attente', categorie:'Fuite', commune:'Aix-les-Bains', reponse:'en_attente',
    apporteur:'Atelier Démo des Bains', creneau:{debut:at(12), fin:at(13)}, client:null, adresse:null},
  {id:'mission-acceptee', categorie:'Chauffage', commune:'Chambéry', reponse:'acceptee',
    apporteur:'Atelier Démo Lac', creneau:{debut:visit.debut, fin:visit.fin}, rendez_vous_id:visit.id,
    client:{nom:'Lou Démo', telephone:'+33639980042'}, adresse:visit.adresse},
  {id:'mission-expiree', categorie:'Canalisation bouchée', commune:'Annecy', reponse:'expiree',
    apporteur:'Atelier Démo Lac', creneau:{debut:at(-24), fin:at(-23)}, client:null, adresse:null}
];
function respondToDemoMission(mission, decision) {
  if (mission.reponse !== 'en_attente') return 'Cette proposition a déjà reçu une réponse ou a expiré.';
  if (decision === 'refuser') {
    mission.reponse = 'refusee';
    return null;
  }
  if (decision !== 'accepter') return 'Réponse inconnue.';
  const {debut, fin} = mission.creneau;
  if (Date.parse(debut) <= Date.now() ||
      visits.some(v => v.statut === 'confirme' && v.debut < fin && debut < v.fin)) {
    return 'Ce créneau fictif n’est plus disponible.';
  }
  const booking = {
    id:mission.id, debut, fin, statut:'confirme', adresse:'Adresse de démonstration, Aix-les-Bains',
    artisan:{prenom:'Morgan'}, client:{nom:'Maël Démo', telephone:'+33639980043'}, mission:{id:mission.id}
  };
  visits.push(booking);
  Object.assign(mission, {
    reponse:'acceptee', rendez_vous_id:booking.id, client:booking.client, adresse:booking.adresse,
    sms_client: {
      apporteur:mission.apporteur, partenaire:company.raison_sociale, debut:booking.debut, destinataire:booking.client
    }
  });
  return null;
}
const company = {raison_sociale:'Atelier Démo Alpes', numeros:[], accueil_effectif:'Bonjour, je suis votre assistant virtuel.', assistant:{}};
let demoProfile = {
  entreprise: company.raison_sociale, metier:'Plomberie et chauffage', zone:'Chambéry',
  jours:['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'], ouverture:'08:00', fermeture:'17:00',
  categories:['Fuite', 'Chauffe-eau']
};
const demoContact = 'montagne@example.invalid';
const partners = [
  {id:'lac', autre_entreprise:'Atelier Démo Lac', statut:'actif', mon_role:'apporteur', taux_commission:10, priorite:1},
  {id:'bains', autre_entreprise:'Atelier Démo des Bains', statut:'invite', mon_role:'partenaire', taux_commission:8, priorite:2}
];
function updatePartnership(path, body) {
  const fail = etat => ({ok:false, statut:400, donnees:{etat}});
  if (path === '/partenariats/invitations') {
    if (body.contact.trim().toLowerCase() !== demoContact) return fail('Utilisez le contact fictif ' + demoContact + '.');
    if (!Number.isFinite(body.taux_commission) || body.taux_commission < 0 || body.taux_commission > 50) return fail('Choisissez un taux entre 0 et 50 %.');
    if (partners.some(p => p.id === 'montagne')) return fail('Une invitation est déjà en attente.');
    partners.push({id:'montagne', autre_entreprise:'Atelier Démo Montagne', statut:'invite', mon_role:'apporteur', taux_commission:body.taux_commission, priorite:3});
  } else {
    const [, , id, action] = path.split('/');
    const partner = partners.find(p => p.id === id);
    const transitions = {accepter:['invite','actif'], refuser:['invite','refuse'], suspendre:['actif','suspendu'], reprendre:['suspendu','actif']};
    const transition = transitions[action];
    if (!partner || !transition || partner.statut !== transition[0] || (partner.statut === 'invite' && partner.mon_role !== 'partenaire')) return fail('Cette action est indisponible.');
    partner.statut = transition[1];
  }
  return {ok:true, statut:200, donnees:{}};
}
function demoRequest(method, path, body) {
  if (method === 'POST' && path.startsWith('/partenariats/')) return updatePartnership(path, body);
  const ok = donnees => ({ok:true, statut:200, donnees});
  if (path.startsWith('/propositions-demo/')) {
    const mission = receivedMissions.find(m => path === '/propositions-demo/' + m.id);
    if (!mission) return {ok:false, statut:404, donnees:{etat:'Proposition introuvable.'}};
    if (method === 'GET') return ok(mission);
    if (method !== 'POST') return {ok:false, statut:405, donnees:{etat:'Action indisponible.'}};
    const erreur = respondToDemoMission(mission, body?.decision);
    return erreur ? {ok:false, statut:409, donnees:{etat:erreur}} : ok(mission);
  }
  if (method === 'PATCH' && path === '/configuration-demo') {
    if (!body.entreprise || !body.zone || body.jours.length === 0 || body.categories.length === 0 ||
        !body.ouverture || !body.fermeture || body.ouverture >= body.fermeture) {
      return {ok:false, statut:400, donnees:{etat:'Renseignez le nom et la zone, choisissez au moins un jour et une intervention, puis vérifiez les horaires.'}};
    }
    demoProfile = body;
    company.raison_sociale = body.entreprise;
    return ok(demoProfile);
  }
  if (method === 'POST' && path === '/rendez-vous/visite-passee/intervention') {
    const montant = body.montant_ht?.trim().replace(',', '.');
    if (pastVisit.intervention || !['realisee', 'non_realisee'].includes(body.statut) ||
        (montant !== undefined && !/^\d{1,10}(\.\d{1,2})?$/.test(montant))) {
      return {ok:false, statut:400, donnees:{etat:'Vérifiez le résultat et le montant HT (deux décimales au maximum).'}};
    }
    pastVisit.intervention = {statut:body.statut, montant_ht_declare:montant ?? null, paye:body.paye};
    pastVisit.statut = 'termine';
    return ok({intervention:pastVisit.intervention});
  }
  if (method === 'PATCH' && path.startsWith('/demandes/')) {
    const index = requests.findIndex(d => path === '/demandes/' + d.id);
    if (index >= 0) requests.splice(index,1);
    return ok({});
  }
  if (method === 'PATCH' && path === '/commissions/suivi') { commission.statut='payee'; return ok({}); }
  if (method === 'PATCH' && path === '/entreprise/assistant') {
    company.assistant = body; company.accueil_effectif = 'Bonjour, je suis votre assistant virtuel. ' + (body.message_accueil || ''); return ok({});
  }
  if (method !== 'GET') return {ok:false, statut:400, donnees:{etat:'Cette action est réservée au compte artisan.'}};
  if (path.startsWith('/appels/')) {
    const call = calls.find(c => path === '/appels/' + c.id);
    return ok({...call, outils:[], transcription:call.resume.description});
  }
  const pages = {
    '/admin/entreprises':[
      {id:'alpes', raison_sociale:company.raison_sociale, offre:'Démo', actif:true, appels_30_jours:24, minutes_30_jours:68, cout_voix_30_jours_eur:'8.16'},
      {id:'lac', raison_sociale:'Atelier Démo Lac', offre:'Démo', actif:false, appels_30_jours:0, minutes_30_jours:0, cout_voix_30_jours_eur:'0'}
    ],
    '/admin/appels':[{id:'appel-demo-erreur', entreprise_id:'alpes', debut:at(-3), duree_s:42, issue:'erreur'}],
    '/moi':{entreprise:company.raison_sociale, email:'Démonstration · données fictives'},
    '/configuration-demo':demoProfile,
    '/tableau-de-bord':{appels_7_jours:calls.length, demandes_a_rappeler:requests.length, dont_urgentes:requests.filter(d=>d.urgence).length, rendez_vous_a_venir:visits.filter(v => v.statut === 'confirme' && Date.parse(v.debut) >= start).length, missions_en_cours:1, commissions_a_recevoir:Number(commission.statut==='due')},
    '/demandes?statut=a_rappeler':requests, '/appels':{appels:calls}, '/rendez-vous':[...visits].sort((a,b)=>a.debut.localeCompare(b.debut)),
    '/partenariats':partners,
    '/missions?sens=donnees':[{categorie:'Chauffe-eau', commune:'Annecy', statut:'En recherche', lancee_le:at(-1)}],
    '/missions?sens=recues':receivedMissions,
    '/commissions':[commission], '/entreprise':company
  };
  return ok(pages[path]);
}
`;

export function registerDemo(app: FastifyInstance, html: string, policy: string): void {
  app.get('/demo', (_request, reply) =>
    reply
      .header('content-security-policy', policy.replace("connect-src 'self'", "connect-src 'none'"))
      .type('text/html')
      .send(
        html.replace(
          '<script src="/app/app.js">',
          '<script src="/demo/exemples.js"></script><script src="/app/app.js">',
        ),
      ),
  );
  app.get('/demo/exemples.js', (_request, reply) => reply.type('text/javascript').send(fixture));
}
