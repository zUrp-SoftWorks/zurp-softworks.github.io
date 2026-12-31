---
Date: 2026-10-06
Dernière révision: 2026-11-30
Statut: actif — gabarit du README de l'organisation (zUrp-SoftWorks/.github → profile/README.md), régénéré à chaque déploiement
Référencé par: zurp-o-matic/readme-kit.mjs
Marqueurs: voir content/README.md — {{x}} échappé pour le HTML, {{{x}}} tel quel ; {{> projects}} = le tableau de projects-table.md ; siteUrl (le site, sans `/` final : la plaque zUrp SoftWorks, servie par le site, `{{{siteUrl}}}/brand/zurp-plate.webp`), name (le nom du site, son texte alternatif)
Note: l'en-tête (la plaque servie par le site, deux badges) est écrit en clair ; seule la liste des projets vient du catalogue.
---

<!-- zUrp-SoftWorks/.github → profile/README.md — {{{generated}}}. Copy the whole file. -->
<div align="center">

<img src="{{{siteUrl}}}/brand/zurp-plate.webp" alt="{{name}}" width="400">

# {{{name}}}

*{{{tagline}}}*

![status](https://img.shields.io/badge/status-work_in_progress-orange)
![license](https://img.shields.io/badge/license-GPL--3.0-blue)

[**🌐 {{{siteHost}}}**]({{{siteUrl}}})

</div>

---

## 👋 Hi here

{{{pitch}}}

## 🚀 Projects

### Work in Progress ⚠ NOT YET VALIDATED ⚠

{{#wipSections}}
#### {{{title}}}

{{> projects}}

{{/wipSections}}
### Released ✅

{{#releasedSections}}
#### {{{title}}}

{{> projects}}

{{/releasedSections}}
{{^releasedSections}}
*Soon ©️*

{{/releasedSections}}
---

<div align="center">

*{{{signature}}}*

</div>
