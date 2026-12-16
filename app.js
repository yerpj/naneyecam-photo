'use strict';
const API = 'https://api.github.com/repos/yerpj/naneyecam-relais';
const CLE = 'naneyecam.cle';
const ATTENTE = 90000;
const $ = (id) => document.getElementById(id);
let cle = '';
try { cle = localStorage.getItem(CLE) || ''; } catch { /* stockage indisponible */ }

class Erreur extends Error {
  constructor(code) { super('HTTP ' + code); this.code = code; }
}

async function appel(chemin, options = {}) {
  const r = await fetch(API + chemin, {
    ...options,
    cache: 'no-store',
    headers: { Authorization: 'Bearer ' + cle, Accept: 'application/vnd.github+json' },
  });
  if (!r.ok) throw new Erreur(r.status);
  return r.json();
}

async function fichier(nom, branche) {
  try {
    const f = await appel(`/contents/${nom}?ref=${branche}`);
    return { sha: f.sha, valeur: JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\s/g, '')), (c) => c.charCodeAt(0)))) };
  } catch (e) {
    if (e.code === 404) return null;
    throw e;
  }
}

function montrer(r) {
  if (!r || !/^[A-Za-z0-9+/=]+$/.test(r.jpg || '')) return false;
  $('photo').src = 'data:image/jpeg;base64,' + r.jpg;
  $('photo').hidden = false;
  $('vide').hidden = true;
  $('etat').textContent = 'Photo du ' + new Date(r.t).toLocaleString('fr-CH', { dateStyle: 'long', timeStyle: 'medium' });
  return true;
}

function explique(e) {
  if (e.code === 401) return 'GitHub refuse la clé : elle est fausse ou expirée.';
  if (e.code === 403 || e.code === 404) return 'La clé n’a pas accès au dépôt naneyecam-relais en lecture et écriture.';
  if (e.code) return 'GitHub a répondu par une erreur (' + e.code + '). Réessayez.';
  return 'Pas de connexion à GitHub.';
}

async function demander(id) {
  const contenu = btoa(JSON.stringify({ id, t: Date.now() }));
  for (let essai = 0; ; essai++) {
    const avant = await fichier('demande.json', 'main');
    try {
      return await appel('/contents/demande.json', {
        method: 'PUT',
        body: JSON.stringify({ message: 'Demande', branch: 'main', content: contenu, ...(avant && { sha: avant.sha }) }),
      });
    } catch (e) {
      if (e.code !== 409 || essai === 2) throw e;
    }
  }
}

async function prendre() {
  const bouton = $('prendre');
  const cadre = document.querySelector('figure');
  bouton.disabled = true;
  cadre.classList.add('attente');
  const debut = Date.now();
  const compteur = setInterval(() => {
    $('etat').textContent = `Photo en cours… ${Math.round((Date.now() - debut) / 1000)} s`;
  }, 500);
  let message = 'L’ordinateur du bureau ne répond pas. Il est peut-être éteint, ou sa session Windows est fermée.';
  let recue = null;
  try {
    const id = debut + '-' + Math.random().toString(36).slice(2, 8);
    await demander(id);
    while (Date.now() - debut < ATTENTE) {
      await new Promise((f) => setTimeout(f, 2000));
      let r = null;
      try { r = (await fichier('reponse.json', 'photo'))?.valeur; } catch (e) { if (e.code) throw e; }
      if (r && r.id === id) { recue = r; message = r.erreur || 'Photo illisible.'; break; }
    }
  } catch (e) {
    message = explique(e);
  }
  clearInterval(compteur);
  cadre.classList.remove('attente');
  bouton.disabled = false;
  if (!montrer(recue)) $('etat').textContent = message;
}

async function ouvrir() {
  $('cle').hidden = !!cle;
  $('appareil').hidden = !cle;
  if (!cle) return;
  try { montrer((await fichier('reponse.json', 'photo'))?.valeur); } catch (e) { $('etat').textContent = explique(e); }
}

$('prendre').addEventListener('click', prendre);
$('oublier').addEventListener('click', () => {
  $('cle').hidden = false;
  $('appareil').hidden = true;
  $('jeton').focus();
});
$('cle').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const ancienne = cle;
  cle = $('jeton').value.trim();
  $('refus').textContent = '';
  try {
    await appel('');
  } catch (e) {
    cle = ancienne;
    $('refus').textContent = explique(e);
    return;
  }
  try { localStorage.setItem(CLE, cle); } catch { /* la clé ne vaudra que pour cette visite */ }
  $('jeton').value = '';
  ouvrir();
});
ouvrir();
