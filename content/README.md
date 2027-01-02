# content/ — les textes et les ressources du site

**Date** : 2026-10-06
**Dernière révision** : 2027-01-02
**Statut** : actif — tout texte destiné au lecteur vit ici ; le code (`src/`, `scripts/`) ne fait que le placer
**Référencé par** : `src/lib/content.mjs`, `src/lib/content-files.mjs`, `src/lib/translations.mjs`, `src/lib/vocabulary.mjs`, `src/lib/status-badge.mjs`, `src/lib/license-stamp.mjs`, `src/lib/license-badge.mjs`, `src/lib/signature-image.mjs`, `src/lib/listing.mjs`, `zurp-o-matic/readme-kit.mjs`, `CLAUDE.md`

Une structure fixe d'un côté (`src/`, `scripts/`), les ressources de l'autre : ce dossier. Pour
changer un mot du site ou du README de l'organisation, on édite un fichier d'ici, jamais du code. Le
changement part au déploiement suivant (push sur `main`).

## Les deux langues du site

Les fichiers de ce dossier sont en anglais. Le site est en anglais et en français : **`fr/`** porte,
sous le même nom de fichier, le français de chaque texte qu'une page montre — `fr/site.yml`,
`fr/catalog.yml`, `fr/licences.yml` (les mêmes clés, les mêmes marqueurs `{{…}}`, une section ou un
onglet du manuel retrouvé par son `id`) et `fr/home/pitch.md` —, et rien d'autre. Chaque page porte
les deux langues ; le lecteur voit la sienne (celle du bouton, sinon de son navigateur, sinon
l'anglais), et sans JavaScript l'anglais. Un texte changé ici se change aussi dans `fr/` quand une
page le montre : le build échoue sur un texte qui manque à `fr/`, ou qu'aucune page ne montre. Ce qui
reste en anglais dans toutes les langues n'est pas dans `fr/` : les noms (zUrp SoftWorks,
zurp-o-matic, les licences), le titre de la page, sa description et ses balises de partage, les
textes du README de l'organisation et du kit (le moteur ne lit que les fichiers anglais), et ceux
des images (badges, signature, boîtes provisoires, cartes d'aperçu). La liste des uns et des
autres, avec la raison de chaque texte laissé en anglais, est dans `src/lib/translations.mjs`
(`SHOWN_TEXTS`, `UNSHOWN_TEXTS`). Le français s'écrit avec tous ses accents et l'espace insécable
avant « : », dans le ton du site, jamais au mot à mot.

## Ce qui est où

| Fichier | Ce qu'il porte | Où ça sort |
|---|---|---|
| `site.yml` | le nom, l'accroche, la description des pages (`description`, pour les moteurs de recherche et les liens partagés, en anglais seulement ; la page d'un produit donne l'accroche de sa fiche), l'affiliation (pour la signature, qui la reprend ; la case du fabricant, au pied de page, porte aussi la phrase, dans chaque langue : les changer ensemble), la signature, l'organisation GitHub ; la devise (`header.subtitle`), le pied de page, l'étiquette du magasin (`footer` : cinq cases, chacune un intitulé et sa valeur ; `maker.phrase`, la phrase du fabricant, en deux morceaux, écrits l'un après l'autre, joints par une espace ; la version du moteur, sous son nom, donnée par lui, ne s'écrit pas ; le nombre en stock, compté au build, ne s'écrit pas ; son nom est `name`), le bouton des langues (`languages`) ; le produit à mettre en avant, facultatif (`featured`, voir « L'accueil ») ; les titres de l'accueil et les textes alternatifs de son autocollant et de son petit carton (`home`) ; les libellés du porte-étiquette et le prix (`label`) ; les textes alternatifs des boîtes (`box`) ; les mots de la page d'un produit (`product` : ses liens, ses blocs, les mesures, l'état du dossier) ; le vocabulaire des onglets du manuel (`product.manual.tabs` : identifiant, titre, ce qu'il porte, dans l'ordre du § 7 du guide) | tout le site ; nom, accroche et signature aussi dans le README de l'org ; la signature et la devise aussi sur `/brand/signature.png`, la devise aussi sur `/brand/site-card.jpg` ; la devise et l'adresse de l'organisation aussi dans le listing pour les curieux (`src/lib/listing.mjs` : le code source et la console de chaque page, en anglais seulement) |
| `catalog.yml` | les sections (ordre, titres), les libellés de statut, la couleur de leur badge README et `soon` (un statut encore à venir : sans release, la page l'annonce), les textes du badge de statut (`statusBadge`) ; une section ou un statut qu'une fiche écrit hors de ces listes s'affiche sous sa valeur, telle qu'écrite, sa section après les autres | accueil, pages produit, README de l'org et JSON de statut des badges (`/brand/status/<slug>.json`, rendu par shields.io dans l'en-tête de chaque README produit) |
| `licences.yml` | le vocabulaire des deux licences d'un produit : le libellé générique d'une licence non reconnue, le libellé et la couleur des badges de licence, la table des titres de licences matérielles (titre officiel → libellé court, nom complet) | porte-étiquette (licence logicielle), page produit (nom complet de la licence logicielle, licence matérielle), en-tête de README de chaque produit (badges `/brand/badges/<slug>/software.svg` et `hardware.svg`) |
| `home/pitch.md` | le pitch, écrit sur une ligne | toutes les pages, sous la devise (dans le grand en-tête de l'accueil, et dans le bandeau dès 860 px de large), README de l'org (« Hi here ») ; en anglais, le listing pour les curieux |
| `fr/site.yml`, `fr/catalog.yml`, `fr/licences.yml`, `fr/home/pitch.md` | le français des textes que les pages montrent (« Les deux langues du site », ci-dessus) | toutes les pages, pour un lecteur en français |
| `readme-kit/org-readme.md` | le gabarit du README de l'organisation | `zUrp-SoftWorks/.github` → `profile/README.md` |
| `readme-kit/projects-table.md` | le tableau d'une liste de projets de ce README | idem |
| `readme-kit/product-header.md` | le gabarit de l'en-tête de README d'un produit, collé une fois, et recollé seulement quand la fiche nomme une autre image pour lui ou quand ce gabarit change : que des adresses (l'image du README, `readmeImage`, qui mène à son fichier en grand, ou à défaut l'affiche, qui mène à la page du produit ; badge de statut, badges de licence logicielle et matérielle), aucun texte de la fiche | `…/.github` → `readme-kit/repos/<slug>.md` |
| `readme-kit/product-footer.md` | le gabarit du pied de page des README produit, le même pour tous, collé une fois à la fin à la place de la signature écrite à la main : la plaque (le logo) et la signature (images servies par le site), les liens vers le site et l'org | `…/.github` → `readme-kit/footer.md` |
| `readme-kit/guide.md` | le gabarit du mode d'emploi du kit (en français), dont les normes des dépôts produit : README (§ 2), arborescence (§ 5), publication d'un logiciel (§ 6), manuel d'un produit (§ 7) | `…/.github` → `readme-kit/README.md` |
| `readme-kit/kit.yml` | les textes courts partagés par ces gabarits (dont `header` : marqueurs, commentaire et textes alternatifs de l'en-tête produit ; `footer` : ceux du pied de page, et les libellés de ses liens) | idem |

**Les licences des produits ne sont pas ici**, seulement leur vocabulaire (`licences.yml`). Un
produit a deux licences, chacune déclarée par un fichier à la racine de son dépôt :

- la licence **logicielle**, le fichier `LICENSE`, telle que GitHub la détecte : le porte-étiquette
  dit son identifiant SPDX (« GPL-3.0 »), ou le libellé générique (`software.unrecognised`) quand
  GitHub ne la reconnaît pas ;
- la licence **matérielle**, le fichier `LICENSE-HARDWARE`, reconnue à sa première ligne non vide
  dans la table `hardware.titles` (casse et espaces ignorés) : la page du produit dit son
  libellé court (« OCL v1.1 ») et, dessous, son nom complet, ou le libellé générique (`hardware.unrecognised`) pour un titre absent
  de la table.

Un fichier absent (ou vide) : rien pour cette licence, ni ligne ni badge — jamais une erreur. Seul le
porte-étiquette fait exception : sa ligne de licence est toujours là, et dit `NONE` (`label.noLicence`
de `site.yml`, le même mot dans les deux langues) sans licence logicielle. Le site
n'invente ni ne corrige aucune licence : il affiche ce que le dépôt déclare, à l'endroit où il
le déclare. Le README de l'organisation n'en affiche aucune. Pour changer la licence d'un produit,
on change le fichier de son dépôt ; pour qu'une licence matérielle de plus soit nommée, on ajoute son
titre officiel à `hardware.titles`.

## Les formats

- **YAML** (`.yml`) pour les données courtes. Un texte long s'écrit en bloc replié (`>-`) : les
  retours à la ligne y deviennent des espaces.
- **Markdown** (`.md`) pour la prose et les gabarits. Chaque fichier commence par un en-tête entre
  deux lignes `---` (date, statut, où il sert) : il ne fait jamais partie du texte. Dans la prose du
  site, un paragraphe se termine par une ligne vide ; `[texte](url "titre")` fait un lien ;
  `&nbsp;` est une espace insécable, gardée telle quelle.
- **Marqueurs** `{{…}}` (Mustache, sans logique) : le code les remplit, l'humain les place.
  `{{x}}` insère une valeur échappée pour le HTML (dans une balise : `alt="{{name}}"`), `{{{x}}}` la
  valeur telle quelle (dans du Markdown). `{{#liste}}…{{/liste}}` se répète pour chaque élément (et
  s'affiche si la valeur existe), `{{^x}}…{{/x}}` s'affiche quand `x` est absent ou vide.
  `{{> projects}}` insère `readme-kit/projects-table.md`. Dans les gabarits du kit,
  `{{#badge}}libellé|message|couleur{{/badge}}` écrit un badge shields.io. Ce que chaque gabarit
  reçoit est listé dans son en-tête (`Marqueurs`).

## L'accueil

Le grand en-tête porte l'enseigne (un lien vers l'accueil, qui se lit `name`), le bouton des langues, la devise (`header.subtitle`), sur une seule
ligne à toutes les largeurs (nettement plus longue, elle passerait à la ligne sur un téléphone), et le pitch
(`home/pitch.md`), que la page coupe entre ses phrases quand il ne tient pas sur une ligne (rien à écrire
pour cela dans le texte). Un bandeau réduit le relaie au défilement, avec la petite enseigne
(`header.homeLabel`), la même devise, le même pitch dessous (sur un téléphone, la place manque : la devise
seule) et les langues ; c'est aussi l'en-tête de la page d'un produit. Il n'y a pas de menu. Dessous, un
rayonnage à trois niveaux. Le premier porte sur son fronton `home.newTitle` et l'autocollant de l'humain,
une image dont `home.sticker` est le texte alternatif : le produit mis en avant, sa boîte et sa plaque, qui dit
son nom, son accroche, sa catégorie et, quand sa fiche en écrit un, son slogan, puis le bouton vers sa page,
`home.tellMore`. Le second porte
`home.catalogTitle` : le catalogue, chaque produit une boîte au-dessus de son porte-étiquette. Le titre
d'une section de `catalog.yml` n'y est affiché que si deux sections au moins ont des produits. La place
qui suit le dernier produit porte une étiquette, `home.moreTitle` et `home.moreText` ; les places libres
de sa rangée n'ont aucun texte. Le troisième, tout en bas, n'est qu'un décor : une étagère basse, sans
titre ni étiquette, et un petit carton posé à l'envers, une image dont `home.carton` est le texte
alternatif ; rien à l'écran n'explique le gag. La boîte montrée aux deux premiers niveaux est celle de la page du produit : son
affiche, avec le texte alternatif de sa fiche (`posterAlt`), sinon `box.alt` ; sans affiche, la boîte
provisoire, avec `box.provisional`.

**Le produit mis en avant** est, sans réglage, celui de la release la plus récente, sinon le premier du
catalogue (`src/lib/shelves.mjs`). Pour le choisir, on écrit `featured: <slug>` à la racine de
`site.yml` : le slug est la partie `/<slug>/` de l'adresse de la page du produit (le nom de son dépôt, en
minuscules ; entre guillemets s'il n'a que des chiffres). Il vaut pour les deux langues : rien à écrire
dans `fr/`. Réglage absent ou vide, ou slug qu'aucun produit ne porte : le choix automatique
s'applique, et dans ce dernier cas le journal du build avertit, sans échouer. Pour ne plus choisir, on
vide la valeur ou on supprime la ligne ; on ne remet pas un `#` devant une ligne qui porte un vrai slug :
`npm test` échoue si le fichier nomme le premier produit du site ailleurs que dans le réglage. **Aucun autre texte de
l'accueil ne nomme un produit.**

Sous chaque boîte, le porte-étiquette (`label`) dit toujours quatre données du produit, dans cet ordre :
la licence que GitHub détecte (ou `noLicence`), la version (ou `noRelease`), le statut, et le prix,
`amount`, le même pour tous.

## Les produits : dans leur dépôt, pas ici

Aucun produit n'est décrit dans ce dossier. Chaque produit a son dépôt dans l'organisation, qui porte
sa fiche `9_Assets/zurp.yml` et son affiche : le site les lit au build, avec ses releases et ses
licences (le moteur, `zurp-o-matic/catalog/`), et publie ce qu'il y découvre — aucune liste de produits n'est tenue à
la main. Le lien « Source code included » de la page d'un produit mène à son dépôt. Pour changer le texte d'un produit, on change
sa fiche, dans son dépôt.

## La page d'un produit

La page d'un produit (`/<slug>/`) montre sa fiche telle que le catalogue la porte, et rien d'autre :
sa boîte et son porte-étiquette ; son nom, son accroche, sa catégorie, le nom complet de ses licences ; le lien
vers sa dernière release (`product.copy`), seulement quand il y en a une — sinon `product.soon`, pour
un statut encore à venir ; le lien vers son dépôt (`product.source`) ; puis ses blocs, chacun seulement
quand sa donnée existe : la commande d'installation, le manuel, les mesures, l'état du dossier.

Sur de vraies mesures, le bloc des mesures porte le tampon `measurements.stamp` (MEASURED) ; sur des
données de test (`illustrative: true` dans la fiche), le tampon `measurements.specimen` (SPECIMEN) et,
en toutes lettres, `measurements.illustrative`. Les marqueurs de chaque texte sont dits dans les
commentaires du fichier. Les données (les mesures, leurs conditions, l'état du dossier, la commande)
sont celles de la fiche, dans le dépôt du produit (la norme : § 5 de `readme-kit/guide.md`).

## Les logiciels : dans les releases des produits, pas ici

Un produit publie son logiciel dans une release de son dépôt (§ 6 de `readme-kit/guide.md`, qui dit
ce que la page en montre ; la norme de ces fichiers y sera écrite quand un produit en aura besoin) :
pour un ESP, un `manifest.json` d'ESP Web Tools et ses images ; pour un STM32, un `.hex` ; pour un
Raspberry Pi, un `.img.xz` ; et un banc web à côté. Le site les lit et
sert les fichiers d'ESP Web Tools et le banc à leurs adresses (`<slug>/firmware/…`,
`<slug>/bench/…`), mais la page du produit ne les montre pas : son bloc « Installation » est la commande de
la fiche. Aucun mot de ces publications n'est donc ici.

## Les manuels : dans les dépôts des produits, pas ici

Le manuel d'un produit est écrit par son projet, dans son dépôt : `9_Assets/manual/`, un fichier
Markdown par onglet et par langue (la norme : § 7 de `readme-kit/guide.md`). Le site le lit, sert
ses images (`<slug>/manual/…`), et la page du produit en montre chaque onglet écrit comme un bloc,
ancré `#<onglet>`. Ici vit le
**vocabulaire des onglets** (`site.yml`, `product.manual.tabs`), le même pour tous les produits :
pour chaque onglet, son identifiant (le nom de son fichier), son titre et une
ligne en français qui dit ce qu'il porte (la table du § 7 du guide, qui est en français), et, sur un
seul onglet au plus, `replacesAbout: true` (l'onglet qui a pris la place de « About » : les blocs
du manuel jusqu'à lui précèdent « Measurements »). Les identifiants sont aussi dans `zurp-o-matic.yml`
(`vocabulary.manualTabs`) : les deux se changent ensemble. Quand un onglet s'ajoute, et qui en décide :
« Demander un élément nouveau », dans `readme-kit/guide.md`. Le texte qui marque un onglet montré dans sa
langue de repli est `product.manual.fallback`. Un `.md` de `9_Assets/manual/` hors du vocabulaire est
signalé au build et n'est pas publié ; une entrée mal formée de la liste fait échouer le build.
