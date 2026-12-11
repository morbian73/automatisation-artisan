// Script de la page /app. Le fragment du SMS n'entre pas dans les URL HTTP.
export const registrationScript = String.raw`
const invitationErrors = {
  invitation_indisponible: 'Ce mobile a déjà une invitation en attente ou un compte. Vérifiez la liste.',
  deja_partenaire: 'Un partenariat ou une invitation existe déjà.',
  entreprise_inconnue: 'Pour inviter un nouvel artisan, utilisez son mobile français. Les e-mails et les fixes sont réservés aux entreprises inscrites.',
  soi_meme: 'Choisissez un confrère extérieur à votre entreprise.',
  sms_indisponible: 'Le SMS n’a pas pu être envoyé. Renvoyez l’invitation après la reprise.',
  email_indisponible: 'L’envoi du code a échoué. Réessayez dans quelques instants.',
  email_invalide: 'Vérifiez votre adresse e-mail.',
  trop_de_demandes: 'Trop de demandes. Réessayez dans 15 minutes.',
  lien_invalide: 'Lien expiré, annulé ou déjà utilisé. Si nécessaire, demandez une nouvelle invitation.',
  compte_existant: 'Ce mobile ou cet e-mail est déjà associé à un compte. Connectez-vous et demandez une invitation à ce compte.',
  code_incorrect: 'Code incorrect. Vérifiez le dernier e-mail reçu et l’adresse indiquée.',
  code_expire: 'Demandez un nouveau code de vérification.',
  profil_invalide: 'Vérifiez votre profil, les jours choisis et les heures de début et de fin.',
  prestations_invalides: 'Choisissez au moins une prestation disponible.'
};
async function registrationScreen(jeton) {
  const post = (action, data={}) => api('POST','/inscription/'+action,{jeton,...data});
  const home = () => el('a',{href:'/app'},'Revenir au tableau de bord');
  const message = el('p',{role:'status',tabindex:'-1'});
  const notice = text => { message.textContent=text; message.className='message'; message.focus(); };
  const error = r => notice(invitationErrors[r.donnees?.etat] || 'Impossible de terminer cette étape. Réessayez.');
  const result = await post('consulter');
  if (!result.ok) { afficher(carte(message,home())); return error(result); }
  const offer = result.donnees;
  const field = (label,name,props={}) => el('label',{}, label, el('input',{name,required:true,maxlength:80,...props}));
  const check = (name,label,value,checked=false) => el('label',{},el('input',{name,type:'checkbox',value,checked}),label);
  const group = (title, items) => el('fieldset',{},el('legend',{},title),items);
  const refusal = el('button',{type:'button',classe:'action secondaire',onclick:async()=>{
    if(!confirm('Refuser cette invitation sans créer de compte ?'))return;
    const r=await post('refuser');
    if(!r.ok)return error(r);
    history.replaceState(null,'','/app');
    afficher(carte(el('h2',{},'Invitation refusée'),el('p',{},'Aucun compte créé.'),home()));
  }},'Refuser l’invitation');
  const email=field('E-mail de connexion','email',{type:'email',autocomplete:'email',maxlength:254});
  const sendCode=el('button',{type:'button',classe:'action secondaire',onclick:async()=>{
    const input=email.querySelector('input');
    if(!input.reportValidity())return;
    sendCode.disabled=true;
    try{
      const r=await post('code',{email:input.value});
      if(!r.ok)return error(r);
      sendCode.textContent='Renvoyer le code';
      notice('Code envoyé par e-mail fictif. Il est valable 15 minutes.');
    }catch{notice('Envoi impossible. Vérifiez la connexion.')}finally{sendCode.disabled=false;}
  }},'Recevoir mon code');
  const days=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
  const form=el('form',{classe:'carte',onsubmit:async ev=>{
    ev.preventDefault();
    const f=new FormData(ev.target);
    if(!f.has('categories')||!f.has('communes')||!f.has('jours'))return notice('Sélectionnez une prestation, une commune et au moins un jour de travail.');
    if(f.get('fin')<=f.get('debut'))return notice('La fin doit être après le début de votre journée.');
    const submit=ev.target.querySelector('input[type=submit]');
    submit.disabled=true;
    try{
      const r=await post('accepter',{...Object.fromEntries(f),categories:f.getAll('categories'),communes:f.getAll('communes'),jours:f.getAll('jours').map(Number),urgences:f.has('urgences'),accepte:f.has('accepte')});
      if(!r.ok)return error(r);
      history.replaceState(null,'','/app');
      afficher(carte(el('h2',{},'Votre partenariat est actif'),el('p',{},'Vous recevrez les propositions compatibles par SMS fictif. Chaque mission nécessitera votre accord.'),home()));
    }catch{notice('Connexion interrompue. Vérifiez votre tableau avant de réessayer.')}finally{submit.disabled=false;}
  }},
    el('h2',{},'Votre entreprise'),field('Nom de l’entreprise','raison_sociale',{autocomplete:'organization'}),
    field('Prénom','prenom',{autocomplete:'given-name'}),field('Nom','nom',{autocomplete:'family-name'}),
    group('Vos prestations',offer.categories.map(c=>check('categories',c.nom,c.code))),
    group('Zone d’intervention',Object.entries(offer.communes).map(([code,label])=>check('communes',label,code))),
    group('Jours de travail',days.map((day,i)=>check('jours',day,i+1,i<5))),
    field('Début de journée (heure de Paris)','debut',{type:'time',value:'08:00'}),
    field('Fin de journée','fin',{type:'time',value:'18:00'}),
    check('urgences','Je peux recevoir des urgences','oui'),
    el('h2',{},'Vérifiez votre adresse'),email,sendCode,
    el('p',{},el('a',{href:'/dev/notifications',target:'_blank',rel:'noreferrer'},'Lire l’e-mail fictif dans un nouvel onglet')),
    field('Code à six chiffres','code',{inputmode:'numeric',pattern:'[0-9]{6}',maxlength:6,autocomplete:'one-time-code'}),
    el('label',{},el('input',{name:'accepte',type:'checkbox',required:true}),'J’accepte de recevoir les missions de ',offer.entreprise,' et de lui verser ',offer.taux_commission,' % du montant HT de chaque intervention réalisée et payée.'),
    el('input',{type:'submit',value:'Créer mon compte et accepter'}));
  afficher(el('section',{classe:'inscription'},el('h1',{},'Devenir partenaire'),
    carte(el('h3',{},offer.entreprise,' vous invite'),el('p',{},'Commission de ',offer.taux_commission,' % HT · ',offer.mobile),
      el('p',{classe:'gris'},'Offre valable jusqu’au ',quand(offer.expire_le),'. Exercice local avec agenda et messages fictifs.'),
      refusal),message,form));
}
`;
