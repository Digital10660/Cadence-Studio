# Mettre Kadro en ligne (VPS Hostinger, Ubuntu)

## 1. Dans le panneau Hostinger (hPanel)
- VPS > choisis le système **Ubuntu 24.04** (ou 22.04), sans panneau de contrôle.
- Note l'**adresse IP** du VPS.
- Ouvre le **terminal navigateur** (bouton « Terminal » / « Browser terminal ») : tu es connecté en `root`.

## 2. Nom de domaine (recommandé)
Chez ton registraire (Hostinger ou autre), crée un enregistrement DNS :
- Type **A**, nom **@** (ou `app`), valeur = **l'IP du VPS**.
Attends quelques minutes que le domaine pointe vers le serveur.

## 3. Installation (une seule commande)
Avec un domaine (HTTPS automatique) :
```
curl -fsSL https://raw.githubusercontent.com/Digital10660/Cadence-Studio/main/deploy/install.sh -o install.sh && bash install.sh mondomaine.com moi@email.com
```
Sans domaine (test par l'IP, sans HTTPS) :
```
curl -fsSL https://raw.githubusercontent.com/Digital10660/Cadence-Studio/main/deploy/install.sh -o install.sh && bash install.sh
```
À la fin, le script affiche les adresses du site, du studio et de l'admin.

## 4. Premier démarrage
- Ouvre `https://mondomaine.com/studio` et **crée ton compte en premier** : le premier compte est l'administrateur.
- Le modèle de transcription se télécharge au premier lancement (quelques minutes).

## Adresses
- `/` : landing page
- `/studio` : le studio
- `/admin` : tableau de bord admin

## Mettre à jour après une modification
```
bash /opt/kadro/deploy/update.sh
```

## Utile
- Voir si Kadro tourne : `systemctl status kadro`
- Voir les journaux : `journalctl -u kadro -f`
- Redémarrer : `systemctl restart kadro`
- Les comptes et projets sont dans `/opt/kadro/data/` : sauvegarde ce dossier régulièrement.
