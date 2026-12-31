---
Date: 2026-10-06
Dernière révision: 2027-01-01
Statut: actif — le tableau d'une liste de projets du README de l'organisation (une ligne par produit)
Référencé par: content/readme-kit/org-readme.md ({{> projects}}), zurp-o-matic/readme-kit.mjs
Marqueurs: par produit — name, slug, tagline, basedOn (chacun écrit par langue dans la fiche : toutes ses langues, dans l'ordre de la fiche, séparées par ` / ` ; `{{#inLang}}fr|…{{/inLang}}` en vise une), repo, icon (l'image que sa fiche nomme pour ce tableau ; nul sans elle, et quand elle ne peut pas être montrée : le site la retire alors du catalogue, `src/lib/product-icon.mjs`), posterPath (nul pour un produit publié sans affiche : le site ne sert pas `brand/shelf/<slug>.webp` pour lui) (chaque champ d'un produit, vide quand il est absent : jamais la valeur du même nom du README de l'organisation) ; siteUrl (le site, sans `/` final) — la page du produit, `{{{siteUrl}}}/{{{slug}}}/`, et sa miniature : son icône, `{{{siteUrl}}}/brand/icons/{{{slug}}}.webp`, sinon son affiche, `{{{siteUrl}}}/brand/shelf/{{{slug}}}.webp`, l'image que montre l'accueil, sinon aucune
Note: la miniature et le nom mènent à la page du produit sur le site ; le petit badge GitHub, et lui seul, mène au dépôt. L'accroche est facultative (`zurp-o-matic.yml`) : sans elle, la ligne n'a ni l'accroche ni le « — » qui l'introduit.
---

<table>
{{#products}}
<tr>
<td width="112">{{#icon}}<a href="{{{siteUrl}}}/{{{slug}}}/"><img src="{{{siteUrl}}}/brand/icons/{{{slug}}}.webp" alt="{{name}} icon" width="100"></a>{{/icon}}{{^icon}}{{#posterPath}}<a href="{{{siteUrl}}}/{{{slug}}}/"><img src="{{{siteUrl}}}/brand/shelf/{{{slug}}}.webp" alt="{{name}} box" width="100"></a>{{/posterPath}}{{/icon}}</td>
<td><b><a href="{{{siteUrl}}}/{{{slug}}}/">{{name}}</a></b>{{#tagline}} — {{tagline}}{{/tagline}} <a href="{{{repo}}}"><img src="https://img.shields.io/badge/-GitHub-181717?logo=github" alt="GitHub repository"></a>{{#basedOn}}<br><sub>Based on {{basedOn}}</sub>{{/basedOn}}</td>
</tr>
{{/products}}
</table>
