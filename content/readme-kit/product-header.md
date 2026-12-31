---
Date: 2026-10-06
Dernière révision: 2026-12-31
Statut: actif — gabarit de l'en-tête de README de chaque produit (zUrp-SoftWorks/.github → readme-kit/repos/<slug>.md), collé une fois en tête du README du dépôt, et recollé seulement quand la fiche nomme une autre image pour lui (readmeImage ajouté, changé ou retiré ; sans lui, poster), ou quand ce gabarit change
Référencé par: zurp-o-matic/readme-kit.mjs
Marqueurs: header.begin, header.end, header.notice, header.readmeImageAlt, header.posterAlt, header.statusAlt, header.softwareAlt, header.hardwareAlt (kit.yml) ; siteUrl (le site, sans `/` final), slug (celui du produit), repo (l'adresse de son dépôt sur GitHub), readmeImagePath (l'image que la fiche nomme pour ce README, son champ `readmeImage:`, chemin relatif dans le dépôt du produit ; nul quand la fiche n'en nomme pas, ou quand l'image est écartée : absente, illisible, mal nommée), posterPath (l'affiche dans le dépôt du produit, le fichier que nomme le champ `poster:` de sa fiche, chemin relatif : un clone hors ligne l'affiche ; nul pour un produit publié sans affiche) — le bloc montre readmeImagePath, sinon posterPath, sinon aucune image ; {{#urlencode}}…{{/urlencode}} encode une adresse pour la passer dans une autre (le JSON de statut au badge shields.io « endpoint » ; le chemin de l'image du README, posé par {{{…}}}, dans l'adresse de son fichier). Les adresses du site s'écrivent ici : la page du produit, le JSON de statut, les badges de licence (SVG dessinés par le site, vides quand le dépôt ne déclare pas la licence)
Note: aucun texte de la fiche ici (nom, slogan, accroche, « based on », alt de l'affiche) — le bloc n'est pas recollé quand un texte de la fiche change, un tel texte se périmerait. Sans readmeImage, le bloc ne change pas d'un octet : les README le portent collé, tout écart est signalé au build ; c'est pourquoi header.notice, qui en fait partie, dit toujours « never again » (l'exception est dite par le guide, § 2), et pourquoi le chemin de l'affiche reste écrit sans échappement. L'image du README, une capture, mène à son propre fichier, en grand, sur la branche par défaut du dépôt (raw/HEAD/ : le fichier, pas la page de GitHub qui l'entoure) ; l'affiche, à la page du produit : le bloc qui montre une image du README n'a donc aucun lien vers cette page, à dessein. Le texte du README s'écrit à la main, sous le bloc. Dans l'ordre : l'image du README ou l'affiche, le badge de statut, le badge logiciel, le badge matériel.
---

<!-- {{{header.begin}}} — {{{header.notice}}} -->
<div align="center">

{{#readmeImagePath}}
<a href="{{{repo}}}/raw/HEAD/{{#urlencode}}{{{readmeImagePath}}}{{/urlencode}}"><img src="{{readmeImagePath}}" alt="{{header.readmeImageAlt}}" width="800"></a>
{{/readmeImagePath}}
{{^readmeImagePath}}
{{#posterPath}}
<a href="{{{siteUrl}}}/{{{slug}}}/"><img src="{{{posterPath}}}" alt="{{header.posterAlt}}" width="420"></a>
{{/posterPath}}
{{/readmeImagePath}}

![{{{header.statusAlt}}}](https://img.shields.io/endpoint?url={{#urlencode}}{{{siteUrl}}}/brand/status/{{{slug}}}.json{{/urlencode}})
![{{{header.softwareAlt}}}]({{{siteUrl}}}/brand/badges/{{{slug}}}/software.svg)
![{{{header.hardwareAlt}}}]({{{siteUrl}}}/brand/badges/{{{slug}}}/hardware.svg)

</div>

<!-- {{{header.end}}} -->
