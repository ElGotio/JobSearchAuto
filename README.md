# JobSearchAuto

Un assistant qui cherche des offres d'emploi à ta place, les trie en t'expliquant pourquoi, et prépare un CV et une lettre pour chacune. **Il n'envoie jamais rien : tu relis, tu postules.**

Stage, alternance, CDD, CDI ou VIE, en France et à l'étranger. CV et lettre en français ou en anglais, selon l'annonce.

> Première version, testée avec des profils inventés. Dis-moi ce qui coince.

## Ce qu'il te faut

- **Un ordinateur Mac ou Linux.** Mac est la cible, mais personne n'y a encore fait l'essai complet. Windows n'est pas prévu pour le passage automatique.
- **[Node.js](https://nodejs.org) 22 ou plus** (prends la version « LTS ») : le moteur qui fait tourner le programme.
- **[Claude Code](https://code.claude.com/docs/fr/setup)** connecté à un abonnement payant, Pro au minimum.
- **Google Chrome ou Microsoft Edge**, pour fabriquer les PDF.
- Sous Linux, pour le passage automatique : les paquets `bubblewrap` et `socat`.

## Installer avec Claude

Ouvre Claude Code et écris ces deux lignes, l'une après l'autre :

```
/plugin marketplace add ElGotio/JobSearchAuto
/plugin install candidatures@job-search-auto
```

Relance Claude Code, puis écris `/candidatures:demarrer`. Compte 25 minutes de questions. Tu peux t'arrêter et reprendre.

Claude te demande parfois la permission de lancer une commande. Pour chercher ou préparer un dossier, tu peux répondre « toujours ». Pour changer tes réglages ou ajouter un site, réponds oui à chaque fois. Ensuite, parle-lui normalement, ou écris `/candidatures:candidatures`.

## Installer avec OpenBot

Donne ce lien à ton agent principal et écris « Installe Candidatures en suivant ce fichier » :

```
https://github.com/ElGotio/JobSearchAuto/blob/v1.0.1/INSTALLER-OPENBOT.md
```

Il te montre ce qu'il va créer et attend ton accord. Compte 10 minutes d'installation, puis 25 minutes de questions.

## Comment ça se passe

1. **Tu déposes tes anciens CV** dans le dossier `Candidatures` créé sur ton ordinateur.
2. **Tu réponds à des questions** sur les métiers, les missions, les secteurs et ce que tu refuses. Puis tu dis oui ou non à quelques vraies offres.
3. **Tu valides une page de résumé.** Rien ne tourne avant.
4. **Chaque jour**, il cherche, trie et te montre 5 offres au plus. Tu choisis ce nombre.
5. **Pour celles qui te plaisent**, il prépare le CV, la lettre et une fiche de points à relire.

Tu peux aussi lui demander seulement de trouver des offres, sans rien rédiger.

## Lui parler

| Tu veux | Tu dis |
|---|---|
| Des offres maintenant | « Trouve-moi des offres » |
| Un dossier | « Prépare le CV et la lettre pour la 2 » |
| Le corriger | « Non à la 3, trop de prospection » |
| Changer de cap | « Ajoute Lyon » ou « je ne veux plus d'audit » |
| Consommer moins | « Seulement 2 offres par jour » |

## Comment une offre est notée

**1. Puis-je postuler ?** Mauvais contrat, mauvais lieu, langue ou diplôme que tu n'as pas, chose que tu refuses : l'offre est écartée, avec la raison. Aucune note ne la rattrape.

**2. Est-ce que j'en ai envie ?** Tu classes trois critères : missions, secteur, type d'entreprise. Le premier compte 3 parts, le deuxième 2, le troisième 1.

**3. Ai-je mes chances ?** Chaque exigence essentielle vaut 2 points, chaque exigence souhaitée 1, l'expérience 2. Une exigence remplie en partie compte pour moitié.

Exemple inventé :

| Envie | Calcul | Points |
|---|---|---|
| Missions, ton 1er critère | 6 sur 8 te plaisent | 2,25 sur 3 |
| Secteur, ton 2e critère | ton 2e secteur préféré | 1,33 sur 2 |
| Entreprise, ton 3e critère | start-up, comme voulu | 1 sur 1 |
| **Total** | 4,58 sur 6 | **76 sur 100** |

| Chances | Calcul | Points |
|---|---|---|
| Exigences essentielles | 3 remplies sur 4 | 6 sur 8 |
| Exigences souhaitées | 1 remplie sur 2 | 1 sur 2 |
| Expérience | celle demandée | 2 sur 2 |
| **Total** | 9 sur 12 | **75 sur 100** |

Note finale à 50/50 : **76**. Tu peux passer à 60/40 pour favoriser tes envies, ou à 40/60 pour favoriser tes chances. Une offre difficile à décrocher reçoit l'étiquette « ambitieux », et tu décides si tu veux en voir.

L'IA lit l'annonce et relève les faits. Le calcul est fait par un programme, donc tu peux le refaire à la main.

## Tes données

- Ton profil, tes CV et tes lettres restent dans ton dossier `Candidatures`, pas dans ce dépôt.
- Pour lire et rédiger, le texte passe par Claude (Anthropic), avec ton propre abonnement, ou avec le compte du serveur en mode OpenBot. Pour refuser que tes échanges servent à entraîner l'IA : Claude, Réglages, Confidentialité ([aide officielle](https://privacy.claude.com/en/articles/12109829-how-do-i-change-my-model-improvement-privacy-settings)).
- Ton nom et tes coordonnées sont masqués autant que possible avant la lecture de tes CV. Le programme les remet à la fin, sur les PDF.
- Claude Code joint aussi à chaque lecture l'e-mail du compte Claude utilisé, sans option pour l'enlever.
- L'auteur de l'outil ne reçoit rien.
- L'outil n'utilise aucun de tes comptes LinkedIn ou autre, et ne remplit aucun formulaire.
- **Avec OpenBot**, la personne qui gère le serveur peut lire tes fichiers.

## Les limites, franchement

- **Il ne voit pas toutes les offres.** Il lit les pages carrières publiques de nombreuses entreprises, les titres de Welcome to the Jungle et, sur un ordinateur personnel, un peu de LinkedIn.
- **LinkedIn et Welcome to the Jungle n'autorisent pas la lecture automatique.** L'outil fait peu de requêtes, sans compte, et s'arrête s'il est bloqué. Dis « coupe LinkedIn » ou « coupe WTTJ » pour t'en passer.
- **Certaines offres sont « à ouvrir » :** il a le titre mais pas le texte, donc pas de note.
- **Relis tout.** Une IA peut se tromper, et c'est ton nom sur la candidature.
- **5 offres par jour, ce n'est pas garanti.** Ça dépend beaucoup du métier. Aux essais, à Paris : 5 offres pour un CDI en relation client, 1 seule pour un CDI en marketing, 1 pour un stage. En alternance, aucune offre lisible en entier pour l'instant.
- **En mode Claude,** l'ordinateur doit être allumé et l'application ouverte. Le passage automatique donne la liste ; CV et lettre se demandent ensuite.

## Mettre à jour, supprimer

**Avec Claude, mettre à jour :** dans un terminal, `claude plugin marketplace update job-search-auto`, puis `claude plugin update candidatures@job-search-auto`, et relance Claude Code. Si tu as un passage automatique, demande ensuite à Claude de le refaire : l'emplacement du programme a changé.

**Avec Claude, supprimer :** retire la tâche programmée, puis, dans un terminal, `claude plugin uninstall candidatures@job-search-auto`. Ton dossier `Candidatures` reste : mets-le à la corbeille si tu veux tout effacer.

**Avec OpenBot :** suis la fin de [INSTALLER-OPENBOT.md](INSTALLER-OPENBOT.md).

## Licence et remerciements

Licence MIT, voir `LICENSE`. Inspiré de [ai-job-search](https://github.com/ai-job-search-dev/ai-job-search), © 2026 Mads Lorentzen et ses contributeurs. Contrôle du CV : script `audit-cv-ats` et pdf.js, dont les licences sont dans `externe/`.
