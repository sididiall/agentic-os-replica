# Runbook : exploiter le pont `agentic-os-replica`

Procédures d'exploitation sur le poste réel. Environnement : Windows 11, PowerShell 5.1, boucle locale uniquement.

> **Avertissement de jalon.** Le pont n'existe pas encore à la date du 2026-11-25. Les chemins et commandes ci-dessous sont ceux prévus par le TRD, et **seront confirmés au jalon J3** : `src\server.js`, `npm test`, `web\index.html`, `data\kanban.db`. Si un chemin diffère à l'implémentation, corriger ce fichier avant d'exécuter une procédure, jamais l'inverse.

## Chemins de référence

| Élément           | Chemin prévu                                          |
| ----------------- | ----------------------------------------------------- |
| Racine du projet  | `C:\Users\sidi\neotechlab\agentic-os-replica`         |
| Point d'entrée    | `src\server.js`                                       |
| Interface         | `web\index.html`                                      |
| Base du kanban    | `data\kanban.db`                                      |
| Base OpenCode     | `C:\Users\sidi\.local\share\opencode\opencode.db`     |
| Journal WAL       | `C:\Users\sidi\.local\share\opencode\opencode.db-wal` |
| Index partagé WAL | `C:\Users\sidi\.local\share\opencode\opencode.db-shm` |
| Instantané        | `%TEMP%\opencode-snapshot.db`                         |
| Adresse du pont   | `http://127.0.0.1:7799`                               |

Toutes les commandes se lancent depuis la racine du projet, sauf mention contraire. Pour s'y placer sans changer de dossier dans une commande :

```powershell
Set-Location C:\Users\sidi\neotechlab\agentic-os-replica
```

## 1. Démarrer le pont

**But** : lancer le service HTTP local qui lit `opencode.db` et sert l'interface.

**Commande** :

```powershell
Set-Location C:\Users\sidi\neotechlab\agentic-os-replica
node src\server.js
```

**Sortie attendue** : le terminal ne rend pas la main, et affiche une ligne de journal au format JSON contenant `"msg":"Server listening at http://127.0.0.1:7799"`. Le pont n'écoute que sur l'adresse de boucle locale.

**Si la sortie diffère** :

| Symptôme                       | Cause probable                    | Action                                                              |
| ------------------------------ | --------------------------------- | ------------------------------------------------------------------- |
| `EADDRINUSE`                   | un processus écoute déjà sur 7799 | voir la procédure 8, arrêter l'ancien processus, relancer           |
| `Cannot find module`           | dépendances absentes              | `npm install` puis relancer                                         |
| `SQLITE_CANTOPEN`              | ouverture de base refusée         | procédure 7                                                         |
| `ENOENT` sur `opencode.db`     | chemin de base faux               | vérifier que le fichier existe, procédure 7, étape 1                |
| aucune ligne, retour au prompt | erreur de chargement avant écoute | relancer avec `node --trace-uncaught src\server.js` et lire la pile |

## 2. Vérifier `/health`

**But** : confirmer que le pont répond, et lire l'âge de l'instantané ainsi que les chemins réellement résolus.

**Commande** :

```powershell
Invoke-RestMethod -Uri http://127.0.0.1:7799/health -Method Get | ConvertTo-Json -Depth 4
```

**Sortie attendue** : un objet JSON avec `ok` à `true`, les chemins de base résolus, l'âge de l'instantané en secondes, le nombre de requêtes servies et la durée médiane. L'âge de l'instantané reste à `0` quand la base est lue directement.

**Si la sortie diffère** :

- refus de connexion : le pont n'écoute pas, reprendre la procédure 1.
- `ok` à `false` : lire le message joint, il nomme la base en échec. Passer à la procédure 7.
- code 403 `forbidden_origin` : la requête a été refusée par la liste d'origines. `Invoke-RestMethod` n'envoie pas d'en-tête `Origin`, donc un 403 signale une configuration d'amorçage fautive, à corriger dans le pont et non dans la commande.
- âge d'instantané supérieur à 300 secondes : le rafraîchissement de l'instantané ne tourne pas. L'interface affiche ce retard, ce n'est pas une panne silencieuse, mais il faut vérifier la tâche de rafraîchissement avant de lire les chiffres.

## 3. Ouvrir l'interface

**But** : afficher les quatre zones, bandeau, kanban, inspecteur, consommation.

**Commande** :

```powershell
Start-Process "http://127.0.0.1:7799/"
```

**Sortie attendue** : le navigateur par défaut ouvre la page. Le bandeau affiche le total de sessions, le coût cumulé et l'heure du dernier instantané ; les quatre colonnes kanban s'affichent même vides ; l'inspecteur affiche un message d'attente tant qu'aucun agent n'est sélectionné.

**Si la sortie diffère** :

- page blanche : ouvrir la console du navigateur (F12). Une erreur de script signifie une réponse du pont non conforme au contrat, à comparer avec `docs\api\pont.yaml`.
- bandeau affichant « aucune session » alors que des sessions existent : base lue vide ou instantané périmé, procédures 5 et 7.
- chiffres affichés différents de la requête de contrôle P1 du TRD : arrêt de l'analyse, la cause est une requête fausse, pas un problème d'affichage.
- mise en page cassée à 320 px : défaut d'interface à corriger, ce n'est pas une erreur d'exploitation.

## 4. Lancer les tests

**But** : vérifier les transitions, le parsing du champ `model`, l'égalité avec les requêtes de contrôle et l'absence d'écriture dans `opencode.db`.

**Commande** :

```powershell
Set-Location C:\Users\sidi\neotechlab\agentic-os-replica
npm test; "code de sortie = $LASTEXITCODE"
```

**Sortie attendue** : la sortie de `node --test` avec un bloc récapitulatif `# pass` supérieur à 0, `# fail 0`, et la ligne `code de sortie = 0`. Les tests d'intégration supposent que le pont est arrêté ou qu'ils démarrent leur propre instance sur un port distinct : hypothèse à confirmer au jalon J3.

**Si la sortie diffère** :

- `# fail` non nul : lire le premier échec en entier avant toute modification. Un échec de transition ou de parsing se corrige dans le code, pas dans le test.
- échec du test d'empreinte : **arrêt immédiat**. Comparer `Get-FileHash` de `opencode.db` avec la valeur consignée. Une empreinte qui change signifie une écriture dans la base OpenCode, ce qui viole l'ADR 0001 et le PRD section 5.
- erreur de port déjà utilisé : arrêter le pont avant la suite, procédure 8.

## 5. Faire un instantané de la base

**But** : obtenir une copie cohérente de `opencode.db` sans interrompre OpenCode, utilisable quand l'ouverture en lecture seule du fichier vif échoue.

**Commande** (depuis la racine du projet, pour que `better-sqlite3` soit résolu) :

```powershell
node -e "const D=require('better-sqlite3');const p=require('path');const s=p.join(process.env.USERPROFILE,'.local','share','opencode','opencode.db');const t=p.join(process.env.TEMP,'opencode-snapshot.db');const d=new D(s,{readonly:true,fileMustExist:true});d.exec('VACUUM INTO '+JSON.stringify(t));d.close();console.log(t);"
```

**Sortie attendue** : le chemin complet du fichier créé, par exemple `C:\Users\sidi\AppData\Local\Temp\opencode-snapshot.db`. Contrôle :

```powershell
Get-Item "$env:TEMP\opencode-snapshot.db" | Select-Object FullName, Length, LastWriteTime
```

La taille doit être proche de celle de la base source, 2,89 Go à la date du 2026-11-25.

**Si la sortie diffère** :

- `SQLITE_BUSY` : une écriture OpenCode est en cours. Attendre quelques secondes et relancer, sans boucle serrée.
- `SQLITE_CANTOPEN` alors que la base existe : reprendre la procédure 7, le problème précède l'instantané.
- fichier créé mais de taille très inférieure : l'instantané existe déjà et `VACUUM INTO` a échoué sur un fichier de destination présent. Supprimer le fichier de destination, puis relancer.
- Ne jamais copier `opencode.db` avec `Copy-Item` pendant qu'OpenCode tourne : le fichier copié peut être incohérent avec son journal WAL. `VACUUM INTO` existe précisément pour éviter cela.

## 6. Diagnostiquer `endpoint_unreachable` côté REA

**But** : expliquer et traiter l'échec des commandes web de REA, sans bloquer la capture des sources.

**Commandes** :

```powershell
rea doctor
Get-NetTCPConnection -LocalPort 9222 -State Listen -ErrorAction SilentlyContinue
opencli daemon status
```

**Sortie attendue** : `rea doctor` renvoie `healthy: false`, la seconde commande ne renvoie rien, et `opencli daemon status` renvoie un état actif avec extension connectée. Cet ensemble est le constat normal décrit dans l'ADR 0005 : REA n'a pas d'endpoint CDP joignable, OpenCLI fonctionne.

**Si la sortie diffère** :

- `Get-NetTCPConnection` renvoie une ligne : un processus écoute sur 9222. Identifier son propriétaire avec `Get-Process -Id <OwningProcess>`. Ne pas fermer un navigateur de travail sans accord, et ne jamais saisir d'identifiant depuis une automatisation.
- `rea doctor` renvoie `healthy: true` : le constat de l'ADR 0005 est périmé, l'ADR doit être rouvert. Ne pas changer la procédure de capture dans la foulée sans mesure.
- `opencli daemon status` renvoie `running: false` : lancer `opencli daemon restart`, puis relancer la capture.
- capture obtenue mais titre de type « Se connecter », ou `final_url` pointant vers `/login` : session expirée. Demander une connexion manuelle à l'utilisateur, ne jamais la faire depuis l'automatisation.

Commande de capture retenue quand OpenCLI est actif :

```powershell
opencli web read --url "<URL>" --output "C:\Users\sidi\neotechlab\agentic-os-replica\shots" --download-images false --wait 6 -f json
```

## 7. Diagnostiquer une ouverture WAL en échec

**But** : expliquer un refus d'ouverture en lecture seule alors que `opencode.db` existe, et choisir entre lecture directe et instantané.

**Commandes de constat** :

```powershell
$db = "C:\Users\sidi\.local\share\opencode\opencode.db"
Test-Path $db
(Get-Item $db).Length
(Get-Item $db).Attributes
Get-ChildItem "$db-wal", "$db-shm" -ErrorAction SilentlyContinue | Select-Object Name, Length, LastWriteTime
```

**Sortie attendue** : `True`, une longueur de 2 890 948 608 octets, des attributs sans `ReadOnly` sur le fichier, et deux entrées `opencode.db-wal` (environ 17 Mo) et `opencode.db-shm`.

**Si la sortie diffère** :

- `Test-Path` renvoie `False` : le chemin est faux ou la base a été déplacée. Arrêt, ne pas créer de fichier à cette place.
- `opencode.db-shm` absent alors qu'OpenCode tourne : l'index partagé n'est pas créé, donc une ouverture `readonly` en mode WAL peut échouer. Ce n'est pas une corruption : passer par l'instantané (procédure 5) et laisser le pont lire le snapshot, l'interface affichant alors son âge.
- attribut `ReadOnly` sur le fichier ou droits d'écriture absents sur le dossier : le mode WAL exige un accès en écriture à `-shm` et `-wal`, même en lecture seule côté données. Corriger les droits du dossier, sans toucher au fichier.
- dossier situé sur un partage réseau : sortir du cas, un fichier SQLite en WAL n'est pas fiable sur partage réseau. Copier par instantané vers un disque local.
- Ne jamais supprimer `-wal` ni `-shm` pendant qu'OpenCode tourne : cela détruit des transactions non encore reportées.
- Un échec qui persiste après correction des droits se traite par l'instantané, jamais par une ouverture en écriture.

## 8. Arrêter le pont

**But** : libérer le port 7799 et laisser les fichiers dans un état propre.

**Commande** : dans le terminal qui héberge le pont, `Ctrl+C`.

Puis contrôle :

```powershell
Get-NetTCPConnection -LocalPort 7799 -State Listen -ErrorAction SilentlyContinue
```

**Sortie attendue** : aucune ligne. Le port est libre.

**Si la sortie diffère**, un processus résiduel écoute encore :

```powershell
Get-NetTCPConnection -LocalPort 7799 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

Relancer le contrôle pour confirmer que la sortie est vide avant de redémarrer. Vérifier au passage, avec `Get-Process node`, qu'aucune autre instance du pont ne tourne sur un port voisin : deux instances écrivant `data\kanban.db` produisent des transitions incohérentes.
