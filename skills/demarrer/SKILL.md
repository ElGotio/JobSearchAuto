---
name: demarrer
description: Première installation de Candidatures. Lit les anciens CV, pose les questions, fait trier 10 offres et prépare le passage quotidien. À utiliser quand la personne veut commencer, n'a pas encore de dossier Candidatures, ou veut tout reprendre.
allowed-tools: Bash("${CLAUDE_PLUGIN_ROOT}/candidatures" demarrer *), Bash("${CLAUDE_PLUGIN_ROOT}/candidatures" verifier *), Bash("${CLAUDE_PLUGIN_ROOT}/candidatures" depot *), Bash("${CLAUDE_PLUGIN_ROOT}/candidatures" echantillon *), Bash("${CLAUDE_PLUGIN_ROOT}/candidatures" avis *), Bash("${CLAUDE_PLUGIN_ROOT}/candidatures" resume *), Bash("${CLAUDE_PLUGIN_ROOT}/candidatures" trouver *), Skill(candidatures:candidatures)
---

# Démarrer

`M` = `"${CLAUDE_PLUGIN_ROOT}/candidatures"`. `D` = `~/Candidatures`, ou le dossier que la personne indique. Charge d'abord le skill `candidatures:candidatures` : ses règles valent ici. Parle simplement : la personne n'est pas développeuse. Une étape à la fois, 25 minutes en tout, elle peut s'arrêter et reprendre.

## 1. Préparer
`M demarrer D claude`, puis `M verifier D` : règle chaque ✗ avec elle. Demande-lui de déposer ses anciens CV dans `D/Depot` ; ne les ouvre pas, `M depot` les lit sans le contact.
Dis une fois : ses fichiers restent sur cet ordinateur ; son CV, nom et contact masqués autant que possible, et les annonces sont lus par Claude avec son propre compte ; LinkedIn et Welcome to the Jungle n'autorisent pas la lecture automatique, l'outil reste à petit volume, « coupe LinkedIn » l'arrête.

## 2. Lire les CV
`M depot D`. Remplis `cv.md` : tous les faits, sans rien ajouter ni arrondir. Titres attendus : `### Poste | Entreprise | Ville | dates`, puis une ligne `-` par fait. Montre ce que tu as lu (diplôme, expériences, langues) à corriger. Ce que les CV disent n'est plus demandé. Elle relit `coordonnees.md` elle-même et complète ce qui manque.

## 3. Questions
Au plus 24, par groupes courts. Propose des réponses tirées du CV, elle coche et corrige. Écris au fur et à mesure dans `profil.md` et `reglages.md`, sans changer leurs titres ni leurs clés.

1. **Cadre** : contrat (stage, alternance, CDD, CDI, VIE) ; durée et début, sauf CDI ; villes, pays, télétravail ; à l'étranger, pays où travailler sans visa.
2. **Métiers** : 3 au plus, classés ; intitulés français et anglais à cocher ; missions voulues ; missions refusées, même sous un bon titre ; compétences à utiliser ou développer (vont dans missions voulues et `## Niveau`), à ne plus utiliser (vont dans missions refusées) ; `ouverture` : ce métier seulement, métiers voisins, surprises.
3. **Secteurs** : voulus, classés et précis (« compagnies aériennes », pas « transport ») ; refusés ; `ce qui compte` : classer missions, secteur, entreprise ; `types` : start-up, PME, grand groupe, conseil, public, association ; entreprises de rêve, exclues ; une offre qui lui a fait envie, et pourquoi.
4. **Priorités** : parmi tout cela, ce qui est non négociable, salaire minimum compris.
5. **Candidature** : `annonces en` ; ton des lettres avec une phrase d'exemple, dans `## Écriture` ; si le CV est faible, retouché ou refait.
6. **Fonctionnement** : trouver seulement ou préparer aussi ; nombre par jour ; s'arrêter ou compléter ; jours et heure.

Deux réglages en un clic : ce qui me plaît d'abord (60/40), équilibré (50/50, par défaut) ou mes chances d'abord (40/60) ; offres ambitieuses oui, quelques-unes (par défaut) ou non.

`diplôme` s'écrit « bac+5 obtenu » ou « bac+5 en cours », `domaines` donne ses domaines d'études, `expérience` un nombre d'années.
Annonces en anglais : traduis `cv.md` dans `cv.en.md`, mêmes titres `##` et mêmes chiffres, nom officiel du diplôme gardé avec une courte explication, niveau d'anglais qu'elle déclare. Elle le relit.

## 4. Dix offres
`M valider D`, puis `M echantillon D` (3 à 5 minutes : délai de 10 minutes). Donne la page à remplir ; elle colle ses réponses ici. `M avis D e1 oui, e2 non lieu…`. Si ses réponses contredisent le profil, propose la correction.

## 5. Résumé
Montre `M resume D` en entier. Après son oui : `M valider D`, puis `M trouver D`, son premier passage.

## 6. Chaque jour
Si elle veut un passage automatique : `M automatiser D`, puis guide-la pour créer la tâche avec les lignes affichées, et fais-lui lancer « Run now » une fois. L'ordinateur doit être allumé et l'application ouverte ; elle met la tâche en pause au même endroit. Après une mise à jour de l'outil, refais cette étape.
