# Consignes pour les agents (et pour Lucas)

Le fonctionnement du site, les fichiers et la direction artistique sont décrits dans `README.md`.
Ce fichier dit comment publier, et ce qui ne doit jamais partir en ligne.

## Où vit le site

- **Code source** : https://github.com/HNTZ/bonjour (public), branche `main`. C'est ce dossier.
- **Site en ligne** : https://heintz.dev, servi par GitHub Pages depuis https://github.com/HNTZ/HNTZ.github.io,
  branche `master`, dossier racine. Ce dépôt ne contient qu'une copie des fichiers de `bonjour`, plus le
  fichier `CNAME` (`heintz.dev`), qu'il faut toujours garder.
- L'ancien site (pages meteo, playlist, oldcv, etc.) a été remplacé le 14 décembre 2026 ; il reste dans
  l'historique git de `HNTZ.github.io` si besoin.

## Publier une modification

1. Si le paysage a changé (couleurs, formes, arbres dans `LAYERS`), régénérer `index.html` :

   ```powershell
   node tools/generate-scene.mjs
   ```

2. Vérifier en local avec `node serve.mjs` (http://localhost:4321).
3. Committer et pousser sur `bonjour` :

   ```powershell
   git add -A
   git commit -m "Description du changement"
   git push
   ```

4. Copier la version committée dans le dépôt du site, sans toucher à `CNAME`, et pousser :

   ```powershell
   $site = "$env:TEMP\hntz.github.io"
   if (Test-Path $site) { git -C $site pull } else { git clone https://github.com/HNTZ/HNTZ.github.io.git $site }
   git -C $site config user.email "33927260+HNTZ@users.noreply.github.com"
   Get-ChildItem $site -Force | Where-Object { $_.Name -notin '.git', 'CNAME' } | Remove-Item -Recurse -Force
   git archive -o "$env:TEMP\bonjour.tar" main
   tar -xf "$env:TEMP\bonjour.tar" -C $site
   git -C $site add -A
   git -C $site commit -m "Met à jour Bonjour"
   git -C $site push
   ```

5. GitHub Pages reconstruit le site en une à deux minutes (onglet **Actions** de `HNTZ.github.io`).

Ne jamais faire de `push --force` sur l'un ou l'autre dépôt.

## HTTPS sur heintz.dev

Les domaines `.dev` imposent HTTPS dans tous les navigateurs. Si heintz.dev affiche une erreur de
confidentialité (certificat `*.github.io` au lieu de `heintz.dev`), le certificat n'a pas été émis :
dans **Settings → Pages** de `HNTZ.github.io`, retirer le domaine personnalisé (**Remove**), le
remettre (`heintz.dev`, **Save**), puis vérifier que **Enforce HTTPS** est coché. Le DNS pointe déjà vers
GitHub Pages (185.199.108-110.153). Ces deux actions créent chacune un commit automatique sur `CNAME` :
faire un `git pull` dans la copie du site avant d'y pousser.

## Ce qui ne doit jamais être publié

Les deux dépôts sont publics. Avant chaque commit :

- **Pas de numéro de téléphone**, ni d'adresse postale.
- **Pas d'adresse e-mail professionnelle** : la seule adresse visible est `lucas@heintz.dev`.
  La configuration git globale de ce poste utilise l'adresse pro : ce dépôt a sa propre identité
  (`git config user.email` = `33927260+HNTZ@users.noreply.github.com`), à garder et à reprendre dans toute
  nouvelle copie ou tout nouveau clone.
- **Pas d'autre photo** que `soleil-lucas.jpg` (visage dans le soleil, choisi par Lucas). Toute nouvelle
  image doit être débarrassée de ses métadonnées (EXIF, position GPS).
- **Rien du dossier parent** de `portfolio` : CV, documents personnels, chemins locaux. Le dépôt git
  vit uniquement dans `portfolio` ; ne jamais créer de dépôt au-dessus.
- **Pas de fichiers d'outils locaux** : `.claude/` est exclu par `.gitignore`.
- Pas de jetons, clés ou mots de passe.

Vérification rapide avant de pousser :

```powershell
git ls-files
git grep -n -E "@|\+33|[0-9]{2}[ .][0-9]{2}[ .][0-9]{2}[ .][0-9]{2}" -- ":!AGENTS.md" ":!index.html"
git log --format="%an <%ae>" | Sort-Object -Unique
```

La première liste les fichiers publiés (rien d'inattendu) ; la deuxième montre chaque adresse e-mail ou
numéro qui ressemble à un téléphone (seuls `lucas@heintz.dev` et des valeurs de code doivent apparaître) ;
la troisième ne doit montrer que l'adresse noreply.
