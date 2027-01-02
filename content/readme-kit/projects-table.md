---
Date: 2026-10-06
Dernière révision: 2027-01-02
Statut: actif — le tableau d'une liste de projets du README de l'organisation (une ligne par produit)
Référencé par: content/readme-kit/org-readme.md ({{> projects}}), zurp-o-matic/readme-kit.mjs
Marqueurs: par produit — name, slug, tagline, basedOn (chacun écrit par langue dans la fiche : toutes ses langues, dans l'ordre de la fiche, séparées par ` / ` ; `{{#inLang}}fr|…{{/inLang}}` en vise une), repo, iconPath (son icône, l'image que sa fiche nomme par `icon` pour ce tableau, par son chemin dans son dépôt ; nul sans elle, et quand elle ne peut pas être montrée : seul ce nul sert ici, l'image montrée est celle du site), posterPath (nul pour un produit publié sans affiche : le site ne sert pas `brand/shelf/<slug>.webp` pour lui) (chaque champ d'un produit, vide quand il est absent : jamais la valeur du même nom du README de l'organisation) ; siteUrl (le site, sans `/` final) — la page du produit, `{{{siteUrl}}}/{{{slug}}}/`, et sa miniature : son icône, `{{{siteUrl}}}/brand/icons/{{{slug}}}.webp`, sinon son affiche, `{{{siteUrl}}}/brand/shelf/{{{slug}}}.webp`, l'image que montre l'accueil, sinon aucune
Note: la miniature et le nom mènent au dépôt du produit : ce README se lit sur GitHub, un clic sur un projet n'en fait pas sortir ; le petit badge « Website », et lui seul, mène à la page du produit sur le site. L'accroche est facultative (`zurp-o-matic.yml`) : sans elle, la ligne n'a ni l'accroche ni le « — » qui l'introduit.
---

<table>
{{#products}}
<tr>
<td width="112">{{#iconPath}}<a href="{{{repo}}}"><img src="{{{siteUrl}}}/brand/icons/{{{slug}}}.webp" alt="{{name}} icon" width="100"></a>{{/iconPath}}{{^iconPath}}{{#posterPath}}<a href="{{{repo}}}"><img src="{{{siteUrl}}}/brand/shelf/{{{slug}}}.webp" alt="{{name}} box" width="100"></a>{{/posterPath}}{{/iconPath}}</td>
<td><b><a href="{{{repo}}}">{{name}}</a></b>{{#tagline}} — {{tagline}}{{/tagline}} <a href="{{{siteUrl}}}/{{{slug}}}/"><img src="https://img.shields.io/badge/-Website-181717" alt="Product page on the website"></a>{{#basedOn}}<br><sub>Based on {{basedOn}}</sub>{{/basedOn}}</td>
</tr>
{{/products}}
</table>
