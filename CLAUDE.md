# CLAUDE.md — zurp-softworks-site

Site vitrine statique de **zUrp SoftWorks** (des logiciels professionnels pour l'ordinateur
personnel), en Astro, publié sur GitHub Pages (`https://zurp-softworks.github.io`) par
`.github/workflows/deploy.yml`. Son catalogue est lu par le moteur commun, `zurp-o-matic/` (une copie,
identique à l'octet près à celui de zurp-o-matic, qui ne se modifie jamais ici), configuré pour
l'organisation GitHub **zUrp-SoftWorks** par `zurp-o-matic.yml`. Le site est en anglais et en français.
Son style est un **premier jet** de la charte de l'humain, « Computer Store, 1986 » : le rayon
logiciel d'une boutique de micro-informatique. Il va bouger : préfère ce qui se change facilement.

## Stack

- Astro (Node 24, la version exacte de `.node-version`, la même pour la CI et le déploiement), ESM. Une structure fixe d'un côté (`src/`,
  `scripts/`), les ressources de l'autre : **`content/`**, à la racine, porte tout texte destiné au
  lecteur, en anglais (YAML pour les données courtes, Markdown pour la prose et les gabarits,
  marqueurs Mustache) ; **`content/fr/`** porte, sous le même nom de fichier, le français de chaque
  texte qu'une page montre, et rien d'autre. `content/README.md` dit ce qui est où ;
  `src/lib/` le lit : `content.mjs` (les textes que placent les pages), `translations.mjs` (chaque langue, ce qui
  est montré ou non), `vocabulary.mjs` (sections, statuts, onglets, licences), sur `content-files.mjs` (les
  fichiers).
- **Le moteur, `zurp-o-matic/`**, lit les dépôts membres de l'organisation et en tire le catalogue
  (sources GitHub et simulateur, lecture et validation des fiches, snapshot `.zurp-catalog/`,
  assemblage, rapport, manuel), le kit README (`readme-kit.mjs`), la vérification de ses URL contre
  `dist/` (`kit-urls.mjs`), la porte de publication (`publish-gate.mjs`), l'outil d'installation
  (`install/`), le mécanisme des langues (`lang/page.mjs`) et le tampon de build
  (`build-stamp.mjs` : le jour et le commit construits, et la version du moteur, que le pied de page
  affiche). Le site l'importe par chemin relatif. Il a aussi une page 404 par défaut (`not-found.mjs`, qui
  l'écrit dans `dist/` quand il n'y en a pas) : le site ne s'en sert pas, `deploy.yml` ne la lance pas,
  parce qu'il a la sienne, `public/404.html`. Il porte enfin sa documentation, que le site ne lit pas :
  `zurp-o-matic/setup/` (sa mise en place), `INSTALL.md`, `USAGE.md`, `FOR-AGENTS.md`, `CHANGELOG.md`.
- **Sa configuration, `zurp-o-matic.yml`** : l'org, l'URL du site, les noms qu'aucun membre ne peut prendre (`reservedSlugs` : les
  dossiers du site, un de plus s'y ajoute), les dossiers d'un dépôt membre, le
  vocabulaire du catalogue (sections, statuts, onglets du manuel : leurs textes sont dans `content/`,
  les deux se changent ensemble), les champs de fiche propres à l'org (`sheetFields` : `tagline` et
  `category` attendus, les autres facultatifs ; `measurements`, `fileStatus`, `installCommand` en
  `opaque`), les artefacts de release, et le module d'interprétation du site.
- **L'interprétation, `src/lib/interpretation.mjs`**, dit ce que le moteur a lu veut dire ici, pendant
  la lecture et au rendu par la même fonction : les trois données facultatives jugées par
  `src/lib/sheet-data.mjs` (une donnée fautive n'écarte qu'elle-même, jamais le produit),
  l'installation (`src/lib/install.mjs`), la licence matérielle (`src/lib/license-stamp.mjs`), la norme
  du manuel (`src/lib/manual.mjs`).
- **Le catalogue** est lu au build dans les dépôts de l'organisation (`9_Assets/zurp.yml`, les images
  que la fiche nomme, releases, licence). Seul ce qui ne peut pas se publier écarte un produit
  (`name`, `section` ou `status` absent ou mal formé, slug impossible) ; tout autre défaut est dit au
  rapport, le produit publié. Un texte de membre, fiche ou manuel, se publie tel qu'écrit et n'arrête pas la
  publication : les gardes de `scripts/` refusent les défauts du site, pas un mot, une langue, un lien ou un
  signe qui est à lui (`test/member.test.mjs`). Une section ou un statut hors du vocabulaire est publié tel qu'écrit. La
  source est toujours nommée par `ZURP_CATALOG` : `github` (déploiement) ou `simulator`
  (`catalog-simulator/`, hors ligne — voir son `README.md`).
- **Ce que le site dit d'un produit** est calculé par `src/lib/sheet-page.mjs`, dont l'en-tête dit les
  règles ; les pages placent, les gardes comparent. Rien n'est inventé, rien ne tient la place d'une
  donnée absente ; le porte-étiquette, lui, dit qu'il n'y a pas de licence ou de version. Le
  comique est dans l'habillage, jamais dans les informations.
  - **Le porte-étiquette** (`shelfLabel`, `src/components/ShelfLabel.astro`), sous chaque boîte : le
    nom, puis toujours quatre données, dans cet ordre : la licence que GitHub détecte (son nom complet en
    infobulle, et en clair sur la page du produit), ou `NONE`, le mot de l'humain dans les deux langues (`label.noLicence`) ; la version (tag
    de la dernière release, ou qu'il n'y en a pas) ; le statut ; le prix (`$0.00`, dans
    `content/site.yml`).
  - **La boîte** (`productBox`, `src/components/Box.astro`) : l'affiche du dépôt, entière, dans ses
    proportions, carrée ou en hauteur ; sans affiche, une boîte provisoire à son nom que le site
    dessine (`src/lib/provisional-box.mjs`, servie à `<slug>/box.webp`). Elle se pose par son bas
    visible, pas par le bord du fichier : une marge transparente sous la boîte est mesurée au build
    (`src/lib/box-foot.mjs`) et la descend d'autant. Son ombre suit sa forme, la même règle pour toutes
    (`--standing`, `src/styles/shelf.css`, pour tout objet posé) : rien devant, où l'arête touche la
    tablette, qu'un trait de contact ; l'ombre douce est derrière, vers la droite et le fond.
    Sa place est gardée avant l'arrivée de son image, pour que rien ne bouge sur la page : sa largeur est
    calculée (`--box-width` et `--box-height`, données là où elle est posée, et `--ratio`, ses proportions),
    jamais `auto`, et sa hauteur suit par les attributs de l'image. `--box-width` et `sizes` disent la même
    largeur au CSS et au navigateur : les changer ensemble.
    L'accueil et la page du produit montrent la même. L'affiche est servie à deux adresses stables, la
    même image : `/brand/posters/<slug>.webp`, et `/brand/shelf/<slug>.webp`, la vignette du README de
    l'organisation pour un produit sans icône ; ni l'une ni l'autre pour un produit sans affiche.
    Une affiche trop lourde n'écarte jamais son produit et n'arrête pas la publication : les images qu'on
    en sert sont pesées au build (`src/lib/poster-images.ts`) et, au-dessus de 600 Ko, allégées, la qualité
    d'abord, puis la largeur (l'ordre est dans `src/lib/poster-weight.mjs`, le même fichier sur les trois sites
    de la maison : il ne se modifie pas ici seul). Une affiche qui tient garde ses réglages. Partout, elle est
    montrée droite, selon son orientation EXIF : ce qui lit ses pixels ou ses dimensions l'applique
    (`autoOrient`).
  - **Ce qui se clique**, sur l'accueil seulement (`href` donné à `Box.astro` et à `ShelfLabel.astro` ; la
    page d'un produit n'en donne pas) : la boîte et son étiquette dans le catalogue, la boîte et le bouton de
    la plaque au premier niveau, et rien autour. Un seul lien par place pour le clavier et le lecteur d'écran :
    le nom sur l'étiquette, le bouton sur la plaque. Celui de l'étiquette est étendu par son `::after` à toute
    l'étiquette : rien entre lui et elle ne doit être positionné, ni conteneur (`container-type`), ni
    transformé, il s'arrêterait là. Celui de la plaque est le bouton que l'on voit, et rien de plus, à
    dessein : le reste de la plaque ne se clique pas, et le bouton ne devient jaune que sous le pointeur, ni
    avec la plaque, ni avec la boîte. L'étiquette, elle, s'allume avec sa boîte.
    Sur la boîte, un second lien, posé sur l'image et descendu comme elle (`data-box-link`), est pour le
    pointeur seul : hors tabulation et `aria-hidden`, à dessein, pour que l'image garde son texte
    alternatif et la place un seul arrêt.
- **L'en-tête** (`src/components/SiteHeader.astro`) a deux formes, sans menu ni lien vers le catalogue ou
  GitHub : le site n'a qu'une section, et GitHub est au pied de page (nouvel onglet, flèche
  `product.newTabArrow` cachée des lecteurs d'écran). Le **grand en-tête**, sur l'accueil seulement :
  l'enseigne (le `h1`, et dedans un lien vers `/`, le seul du grand en-tête : la page se recharge et le néon se
  rallume, à dessein), dessous la devise puis le pitch, centrés, et le bouton des langues, à droite ; il
  défile avec la page. Le **bandeau**, en haut de l'écran et au-dessus de tout, du même noir uni que
  le grand en-tête, sans tôle, avec une lèvre jaune, comme les frontons : la petite enseigne (lien vers `/`,
  le seul du bandeau), la devise, sous elle le pitch (dès 860 px seulement), un second bouton des langues. Sur la page
  d'un produit, il est le seul en-tête, collant, affiché dès le départ. Sur l'accueil, il est invisible et
  inerte en haut de page, puis apparaît en fondu au défilement (`src/lib/header-fade.mjs`, joué par
  `src/components/HeaderFade.astro`, que l'accueil seul charge) : proportionnel au défilement, d'un coup
  si le lecteur demande moins de mouvement ; il finit quand son bas rejoint celui du grand en-tête, ou en bas
  de page si elle s'arrête avant, et n'y reste donc jamais à moitié transparent ; redevenu inerte, il rend le focus au grand en-tête (une
  langue, à la même langue ; la petite enseigne, à la grande). Le titre et le lien de la grande se lisent « zUrp SoftWorks », l'`alt` de
  l'image : pas d'`aria-label` sur ce lien, il renommerait le titre. Sans
  JavaScript, l'accueil n'a que le grand en-tête. Les ancres (`#catalog`, une adresse déjà partagée)
  arrivent sous le bandeau (`scroll-padding-top`) : le suivre si sa hauteur change.
  - **Deux versions, un seul seuil de l'une à l'autre**, 860 px, le même pour les deux formes et sur toutes les
    pages (`test/home.test.mjs`, test 14) : ordinateur à partir de là, téléphone en dessous. C'est aussi là que se
    met, à côté de la grande boîte, ce qu'on en dit : la plaque de l'accueil, la fiche de la page d'un produit. Cette
    largeur est à ce site seul, par décision de l'humain ; les cotes de chaque version, non. Ce qui change à 720 et à 1040 px est le rayonnage (plus bas). **Les
    cotes du tableau sont communes aux trois sites de la maison** (Astronomics, Embedded, SoftWorks) : elles
    ne se changent pas ici seul, sauf la fin du grand en-tête et, sur un téléphone, celle de la lèvre du bandeau,
    propres à ce site. L'image de l'enseigne, les textes et leur corps sont aussi à ce site. En px, depuis le
    haut de la page :

    | | Ordinateur (dès 860) | Téléphone |
    |---|---|---|
    | Largeur de la grande enseigne | 450 | 300, moins sous 390 px d'écran |
    | Haut de la grande enseigne | 50 | 30, quand elle fait 300 ; son milieu toujours à 76 |
    | Milieu de la ligne de la devise | 225 | 150 |
    | Milieu de la ligne du pitch | 270 | 185 |
    | Fin du grand en-tête, filet compris (propre à ce site) | 320 | 225 |
    | Fin du noir du bandeau | 92 | 81 |
    | Fin de sa lèvre, donc sa hauteur | 100 | 89 (propre à ce site) |
    | Largeur de l'enseigne du bandeau | 170 | 120 |
    | Haut de l'enseigne du bandeau | centrée dans le noir | 12 |
    | Milieu de la ligne de la devise du bandeau | au-dessus du pitch | 64 |
    | Bouton des langues | son haut à 30, dans les deux formes | dans le grand en-tête, son milieu à celui de l'enseigne ; dans le bandeau, son haut à 12, comme elle |

    Dans chaque version, ces places sont les mêmes à toute largeur. Sur un écran trop étroit pour une enseigne
    de 300 à côté des langues, elle rétrécit autour de son milieu, et rien d'autre ne bouge. Celle du bandeau d'un
    téléphone est au centre de l'écran ; là où elle toucherait les langues (sous 360 px), elle glisse à gauche
    juste assez pour en rester à 6 px, sans changer de taille ni de hauteur.
    Aucun test ne tient ces mesures, à dessein : elles sont dites dans `SiteHeader.astro`, en hauteurs
    minimales, pour qu'un texte agrandi par le lecteur ne soit pas coupé.
  - **La devise** (`header.subtitle`) tient sur une ligne dès 320 px, dans les deux langues et les deux
    formes. Son corps, dans le grand en-tête, suit la largeur de l'écran sur un téléphone, jusqu'à 32 px, et
    est fixe sur un ordinateur, 3,3rem ; dans le bandeau, il est fixe : 1rem sur un téléphone, 1,5rem sur un
    ordinateur, où la devise française laisse plus de 200 px libres à 860 px (le pitch y est à 1rem). Une devise
    plus longue passe à la ligne et le fait revoir.
    **Le pitch** (`home/pitch.md`), coupé entre ses phrases quand il ne tient pas sur une ligne
    (`sentenceSpans` ; rien dans `content/`), est sous la devise, plus petit qu'elle, dans les deux formes ; dans
    le bandeau, dès 860 px seulement : sur un téléphone la place manque, il n'y est ni affiché ni lu
    (`display: none`). Aucune page ne répète l'une ni l'autre sous son en-tête (`frameProblems`), sauf ce qu'un
    membre écrit : les textes de sa fiche, son manuel. Dans le bandeau d'un
    ordinateur, les deux sont au milieu de l'espace entre l'enseigne et les langues, à dessein : au milieu de la
    page, ils paraissaient collés à l'enseigne, plus large que les langues. Ils ne sont donc pas à l'aplomb de ceux
    du grand en-tête. Dans celui d'un téléphone, la devise, sous l'enseigne, est au milieu de la page.
  - **Le bouton des langues** (`LangChoice.astro`, son habillage dans `src/styles/shop.css`) : deux touches de
    44 × 32 px, à 6 px l'une de l'autre, EN puis FR, dans cet ordre dans le document ; jamais sur l'enseigne
    ni sur un texte. Ordinateur : au bord droit de la colonne, qui est celui des frontons de l'accueil
    (`test/home.test.mjs`, test 20). Téléphone : dans le grand en-tête, les touches
    empilées à droite de l'enseigne, centrées sur elle, qui n'est donc plus au milieu de l'écran, à dessein ;
    dans le bandeau, côte à côte au bord droit, leur haut à celui de l'enseigne, pas leur milieu, à dessein.
  - **La lumière des deux enseignes** est celle d'un vieux tube néon. L'allumage, pour la grande seule, à
    chaque chargement de l'accueil : une lumière basse, deux hoquets, puis la pleine lumière, en CSS seul ;
    la petite, dans le bandeau, est à sa pleine lumière dès qu'elle paraît. Le raté, sur toutes les pages :
    deux fléchissements en moins d'une demi-seconde, toutes les 40 à 60 s, au hasard
    (`src/lib/sign-light.mjs`, joué par `src/components/SignLight.astro`, que chaque page charge). Une seule
    enseigne le joue, celle qu'on voit (`signToFalter`) : la petite si le bandeau est affiché (il n'est plus
    `inert`), moins profondément parce qu'elle reste sous les yeux pendant la lecture ; sinon la grande si
    elle est à l'écran ; sinon aucune. Aucun raté si l'onglet est caché, si les animations sont réduites,
    ni sans JavaScript. **FORK**, un clin d'œil de l'humain, rare à dessein : un raté de la grande enseigne
    sur cinq, au hasard (`falterOf`), est un autre raté, sous les mêmes conditions ; tout s'éteint sauf les
    lettres f, o, r, k de « SoftWorks », seules éclairées une seconde, puis l'enseigne se rallume, 1,6 s en
    tout. Il joue à toutes les tailles de la grande enseigne, jamais sur la petite, où il ne se lirait pas ;
    rien ne le dit au lecteur, ni dans `content/`. L'image ne change jamais : seules varient les opacités
    d'un voile posé sur la vitre, dans le cadre (`::after` de `.sign`), et du halo (`::before`). Pour FORK,
    ce voile a deux fenêtres, en centièmes du voile, mesurées sur l'image : une autre image les fait revoir,
    et aucune garde ne le dirait. Le halo est le même aux deux enseignes, à
    l'échelle de chacune (`--glow`). Il ne tombe jamais sur la devise ni sur le pitch, et aucune garde ne
    le dirait : sous la grande enseigne, à 10 px de la devise, il est plus court qu'autour, et le fond de
    `.words` éteint ce qu'il en reste ; dans le bandeau, il s'arrête avant eux. Entre deux ratés, rien ne tourne, une seule minuterie attend : à dessein, pour la machine du visiteur ; ne pas en faire une boucle CSS.
    Animations réduites : la pleine lumière, toujours.
- **L'accueil** (`src/pages/index.astro`), dans l'ordre : le grand en-tête, qui porte la devise et le pitch ;
  puis **le rayonnage**, un meuble d'un seul tenant à trois niveaux, les deux premiers chacun sous son fronton.
  **Trois largeurs où il change** : 720 px, le catalogue passe d'un à deux emplacements par rangée, et le meuble
  prend ses montants et ses côtés larges ; 860 px, la plaque se met à côté de la grande boîte ; 1040 px, le
  catalogue passe à trois emplacements, et tout est à sa taille finale : l'étagère, 956 px de large, montants
  compris (`--rack`), et le titre du premier fronton. Une fenêtre plus large n'ajoute que du mur de chaque côté, à
  dessein (`test/home.test.mjs`, test 20). L'étagère est pleine un peu avant 1040, de 3 à 20 px selon la barre de
  défilement : c'est la marge qui fait que rien ne rétrécit à ce seuil. Premier
  niveau, « New on the shelf », au fronton plus haut, qui porte l'autocollant « Low-Tech & DIY » de
  l'humain (`src/assets/brand/diy-sticker.png`, repris à l'octet près ; texte alternatif :
  `home.sticker` ; ni lien ni bouton) : le produit mis en avant — celui dont le réglage facultatif
  `featured` de `content/site.yml` porte le slug ; réglage absent, vide ou inconnu (le build avertit,
  sans échouer), celui de la release la plus récente, sinon le premier du catalogue (`featuredOf`,
  `src/lib/shelves.mjs`) ; nommé nulle part ailleurs dans le code ni dans `content/` — : sa boîte sur la
  tablette et sa plaque, verticale, tenue au fond par quatre plots en plastique
  (`src/components/PlateBack.astro`), qui dit son nom, son accroche, sa catégorie, puis, quand sa fiche en écrit
  un, son slogan (`slogan`), plus petit que l'accroche et détaché d'elle, à dessein : il se lit avec le bouton,
  dessous, « Tell me more! » (`home.tellMore`). L'espace que la fiche y met avant un « ? », ou un autre signe
  double, est rendue insécable par la page, pour qu'il ne soit jamais seul sur une ligne ;
  la boîte et le bouton mènent à sa page, le reste de la plaque nulle part. **Ce niveau a deux
  dispositions**, et 860 px est la seule largeur où il saute ; seuls le meuble et la tôle du fronton y changent à
  720. Jusqu'à 859 px, la plaque est sous la tablette, d'un bord à l'autre de l'étagère, le bouton et la ligne
  sous lui alignés sur les textes ; sa moitié droite est vide dès 600 px environ, à dessein. Dès 860 px, elle
  est à droite de la boîte et n'a qu'une taille, 9 pas de trous sur 13 (260 × 372 px), le bouton centré ; un texte plus long
  l'allonge, sans l'élargir. Là, la boîte aussi n'a qu'une taille, 395 px de large, et l'étagère une seule hauteur,
  avec ou sans barre de défilement : une barre, de 15 à 17 px,
  compte dans la largeur des media queries et dans `vw`, pas dans la place de la boîte, et 395 px est ce que la plaque
  lui laisse à 860 px à côté d'une barre de 17. Toujours 60 px d'air
  au-dessus d'une boîte comme celle de Starminator, jamais moins pour une autre ; la place en trop est de l'air entre la
  boîte et la plaque, de 10 px à 860 à 99 dès 1040. À toute largeur, le
  bouton fait 204 px ; l'autocollant, 170 px dès 460 px d'écran, et le titre du fronton suit la fenêtre, sans
  saut, jusqu'à 72,8 px, à 1040. Ces tailles sont de l'humain, et un test les tient (`test/home.test.mjs`, test 18). Les plots de la plaque
  à côté de la boîte tombent dans les trous à toute largeur : les trous se
  comptent depuis la droite du fond (`--holes-from`), comme elle se place, et sa tôle grandit par pas entiers de la grille (`--hole`) quand le texte l'exige. Second niveau, le
  catalogue (`#catalog`) : chaque produit une boîte au-dessus de son porte-étiquette, par rangées de
  trois emplacements au plus selon la largeur (`--places` ; un jusqu'à 719 px, deux jusqu'à 1039), chaque rangée
  avec sa tablette et son rebord. Dès 720 px, une petite boîte fait 240 px de large au plus et ne rétrécit jamais quand
  la fenêtre s'élargit ; toute étiquette, et tout support vide, fait 240 px de large, son support transparent compris
  (`--card`, son papier : 232), à toute largeur qui en a la place, centrée sous sa boîte (`test/home.test.mjs`,
  tests 19 et 21) ; en dessous de 720, la boîte est plus large que son étiquette, à dessein. Le titre d'une section n'est affiché que s'il y en a au moins deux ;
  « More software » est l'étiquette de l'emplacement qui suit le dernier produit, et les places libres
  de sa rangée portent un porte-étiquette vide, ignoré des lecteurs d'écran (`freePlaces`,
  `src/lib/shelves.mjs`). Troisième niveau, tout en bas, un décor (`src/components/LowShelf.astro`) : une
  étagère basse, là quel que soit le catalogue, sans fronton, titre, étiquette ni emplacement, vide sauf le
  petit carton « zUrp Industries » de l'humain, posé à droite et à l'envers
  (`src/assets/brand/zurp-industries-carton.webp`, repris à l'octet près ; texte alternatif :
  `home.carton`, qui seul dit le gag) ; ni lien ni bouton, rien n'y réagit au pointeur. Son coin avant
  dépasse un peu de la tablette, devant le rebord : une ombre courte sous ce coin, sur la face avant du
  rebord seulement, en plus de celle de tout objet posé (`--standing`). Puis la plinthe et le pied de
  page, sur lequel le meuble est posé, sans vide, ombre ni trait entre les deux ; dans une fenêtre plus
  haute que l'accueil, c'est le pied de page qui grandit (`main` ne s'étire pas). Un rayonnage presque
  vide, et la boîte montrée deux fois quand il n'y a qu'un produit, sont voulus : aucun remplissage parmi
  les produits ; l'étagère du bas n'en est pas un, c'est le décor voulu par l'humain.
- **Le pied de page** (`src/components/SiteFooter.astro`), le même sur toutes les pages : une étiquette de
  rayon, celle du magasin, et rien d'autre, sous la ligne de séparation. Le papier, le cadre et les lettres
  de celle d'un produit (`src/styles/shelf.css`) ; le nom, puis toujours cinq cases, dans cet ordre
  (`src/lib/foot-label.mjs`) : le fabricant, « A zUrp Industries company », la phrase entière, traduite, qui dit
  le lien avec la maison mère, jamais réduite au nom ; le moteur et, dessous, sa version, telle qu'il la donne
  (`buildStamp().version`, jamais écrite dans le site ni dans ses tests), ou le nom seul quand elle n'est pas
  connue ; si le catalogue contient sa page, un seul lien y mène, les deux lignes dedans ; le réassort, la date
  de construction et, dessous, la révision, ou la date seule quand elle n'est pas connue ; le code source, lien
  vers l'organisation ; le stock, le nombre de produits du catalogue qui ont une release, compté au build
  (`inStock`), avec l'aspect du prix (`.label-figure`) : 0 est la blague de l'humain, ni adouci,
  ni caché, ni remplacé par un mot. Ce n'est pas l'étiquette d'un produit : jamais de `data-label`, ni de
  place (`.slot`).
  - **Deux formes, un seuil**, 576 px, à cette étiquette seule, à dessein : étiré au-delà, le carré laisse des
    vides. Sous 576 px, le carré :
    le nom, le fabricant sur toute la largeur, puis deux colonnes, le moteur et le réassort, le code et le
    stock. Dès 576 px, deux rangées sur une même grille : le nom et le fabricant, sa phrase sur une
    ligne ; dessous, le moteur, le réassort, le code, le stock. La moitié gauche est le magasin et son rayon, la
    droite la maison mère et ce qu'on emporte : le fabricant est à la verticale du code, le nom à celle du
    moteur. C'est la largeur de la fenêtre qui choisit, pas celle de l'étiquette, plus
    étroite à 720 px qu'à 719. La place dans l'étiquette (`@container foot`) ne fait que retenir une forme dont
    les textes n'auraient pas la leur : un texte agrandi par le lecteur prend la forme plus étroite, des deux
    rangées au carré, puis à une colonne. Là où l'étiquette est le plus étroite, à 320 px, et à l'accueil de 720 à
    740 px environ, des lettres un peu plus petites tiennent la phrase française sur une ligne.
  - **Sa place** : dès 720 px, elle est centrée, son bord gauche sous celui de l'étiquette du premier produit à
    l'accueil, sous celui de l'étiquette du produit sur sa page, à toute largeur, et son bord droit au symétrique.
    Deux largeurs, donc, 800 px au plus à l'accueil et 864 sur la page d'un produit, à dessein, chacune
    calculée d'après le mobilier, dont chaque cote partagée n'est écrite qu'une fois, sur `:root` : à l'accueil,
    le meuble (`--rack`, `--rack-side`, `--post`) et la largeur d'une étiquette (`--card`) ; sur la page d'un produit, la colonne et le cadre de la niche
    (`--aisle`, `--aisle-side`, `--band`) et la marge de l'étiquette (`--label-side`) ; pour les deux, `--cheek`. En
    changer une déplace les deux étiquettes (`test/home.test.mjs`, test 17). Son papier la couvre sans être étiré (`background-size: cover`).
- **La page d'un produit** (`src/pages/[slug]/index.astro`), une colonne de 980 px au plus, celle des frontons de
  l'accueil (`--aisle`, ses marges comprises) : le bandeau ; la boîte et son
  porte-étiquette, dans une niche du mur : l'étagère de l'accueil, seule, son ouverture bordée en haut et sur
  les côtés d'un cadre de tôle (`--band`), fermée en bas par le rebord, d'où l'étiquette pend devant le mur,
  sans le fond sombre du meuble ; à partir de 860 px, c'est la fiche qui cède la largeur du cadre, pas la
  boîte ; le nom (`h1`), l'accroche, la catégorie, le
  nom complet de la licence logicielle (rien si GitHub ne la reconnaît pas), la licence matérielle, son nom
  court puis complet ; « Get your copy » vers la release, seulement quand il y en a une ; sans release,
  « Coming to a shelf near you » pour un statut à venir (`soon: true` de `content/catalog.yml`), et
  seulement lui ; « Source code included » vers le dépôt ; la liste des blocs ; puis les blocs, chacun
  seulement quand sa donnée existe : Installation, Overview, Measurements, Assembly, Setup, Usage, File
  status. Tous sont affichés, l'un sous l'autre, sans JavaScript. Leurs ancres sont stables :
  `#installation`, `#measurements`, `#conditions`, `#status`, et l'identifiant de chaque onglet du
  manuel. Un titre d'un manuel a la sienne, `<onglet>.<langue>.<ancre de GitHub>` (`usage.en.focus`), jamais
  celle d'un bloc. Ce que désigne un lien d'un manuel et l'ancre de chaque titre viennent du moteur
  (`manualLink` et `manualHeadings`, `zurp-o-matic/catalog/manual-links.mjs`) ; où il mène, de `linkOf`
  (`src/lib/manual.mjs`) : à la section visée, dans son fichier ou un autre (`usage.en.md#focus`), pour un
  lecteur à qui ce fichier est montré ; au bloc de l'onglet pour celui qui le lit dans une autre langue, l'adresse
  étant alors écrite par langue (`data-lang-attrs`) ; au bloc aussi si le fichier visé n'a pas la section, ce
  que dit le rapport du catalogue (`manualProblems`). Un lien `#section` cherche le titre dans son propre
  fichier avant le bloc du même nom ; vers une ancre inconnue, il est publié tel qu'écrit, et signalé. Une
  adresse qui nomme un titre d'une version que le lecteur ne voit pas (`#usage.en.focus` ouverte en français)
  est remplacée par celle du bloc (`src/lib/manual-arrival.mjs`, joué par `src/components/ManualArrival.astro`,
  que seule charge la page d'un produit dont un onglet est écrit en plusieurs langues) ; sans JavaScript, elle
  reste sans effet. On ne fait pas correspondre les titres d'une langue à l'autre, à dessein. Tout cadre qui défile en largeur (bloc de code, tableau) est un arrêt de clavier,
  avec un rôle et un nom dans les deux langues, à dessein même quand il ne déborde pas : Safari ne le fait pas
  de lui-même ; dans un manuel, le cadre est dans la langue du lecteur, son contenu dans celle du fichier.
  L'invite de la commande d'installation, et son espace, ne se sélectionnent pas : seule la commande se copie. Des données de test (`measurements.illustrative: true`) portent SPECIMEN et la mention
  `ILLUSTRATIVE DATA — NOT A MEASUREMENT`, jamais MEASURED. La page ne montre ni firmware ni banc : le
  site les sert à leurs routes (`<slug>/firmware/<id>/`, `<slug>/bench/<id>/`), et les images des
  manuels, réencodées, à `<slug>/manual/<id>.webp`.
- **La page 404** (`public/404.html`) : celle de zUrp Industries, la même sur les trois sites de la
  maison, à l'octet près ; fournie par l'humain, son image comprise, copiée telle quelle par le build et
  servie par GitHub Pages pour toute adresse qui n'existe pas. Elle ne se modifie pas ici, ni ne se
  reformate : elle change sur les trois sites à la fois, avec son empreinte (`test/not-found.test.mjs`).
  Sans texte, langue, en-tête ni lien visible, hors de la palette et des polices du site : c'est voulu ; un
  clic n'importe où mène à l'accueil. Rien sur le site n'y mène.
- **Les langues** : la page porte toutes les langues, dans les groupes du mécanisme du moteur
  (`src/lib/languages.mjs`, `Lang.astro`, `LangBox.astro`, `LangHead.astro`), et le lecteur en voit
  une : celle du bouton (`LangChoice.astro`), sinon celle du navigateur, sinon l'anglais. En plus de
  celles du site, une page n'offre que les langues de ce qu'elle montre (`shownFieldsOf`, `slotFieldsOf`) :
  l'accueil, l'accroche, la catégorie et le slogan du seul produit mis en avant ; un `posterAlt`, avec son affiche seulement. Sans
  JavaScript : l'anglais, et aucun bouton. Une page calcule ses textes dans chaque langue du site par
  `inSiteLangs`. Un texte de membre écrit une seule fois est en anglais : son élément porte `lang="en"`
  (`memberLang`, `src/lib/languages.mjs`), une grandeur ou une statistique dans une phrase française comprise ;
  un nom propre, une unité et un texte du site, même identique dans les deux langues, ne portent rien
  (`memberLangProblems`). Ce qui reste en anglais, avec sa raison, est dans `UNSHOWN_TEXTS`
  (`src/lib/translations.mjs`) : les noms, le `<title>`, la description, les textes du kit et
  des images.
- **Le listing pour les curieux** (`src/lib/listing.mjs`, posé par `src/layouts/Layout.astro`), un clin
  d'œil voulu par l'humain à qui regarde sous le capot : trois lignes de BASIC (`10 PRINT` de la devise,
  `20 PRINT` de la petite phrase, `30 GOTO 10` : tout recommence, comme elle le dit), puis l'adresse de
  l'organisation. Sur chaque page, à deux endroits : un commentaire en tête du code source, dans les vingt
  premières lignes, et un message ordinaire dans la console, jamais rien qui ressemble à une erreur. Rien à
  l'écran, rien pour un lecteur d'écran. En anglais dans toutes les langues (du BASIC de 1986), les textes
  et l'adresse lus dans `content/` ; mis en capitales au build, pas dans le navigateur : la page servie à un
  lecteur français ne porte pas ces phrases anglaises telles qu'écrites. Un guillemet y devient une
  apostrophe, deux tirets de suite sont séparés d'une espace : aucun texte ne casse le commentaire ni le script.
- **Le style** : `src/styles/shop.css` (couleurs, polices, focus, `.titling`, `.paper`, `.screen`, `.button`, le
  bouton des langues),
  `src/styles/shelf.css` (le rayonnage, commun à l'accueil et à la page d'un produit : fond perforé,
  côtés, tablette, rebord, fronton, plaque et ses plots, étiquette ; son en-tête dit l'ordre des
  couches), le reste, dont le cadre de la niche, dans le `<style>` de chaque composant ou page. Le mobilier
  est en CSS, sans photo. **Sa matière**, l'usure de la tôle, des tablettes, des étiquettes et du mur, est calculée
  par `scripts/draw-wear.mjs`, en nuances de la charte, dans des fichiers versionnés
  (`src/assets/furniture/`, 200 Ko au plus pour l'accueil) : pour la changer, éditer le script, le
  jouer, commiter les deux. Elle passe sous les trous et les ombres. Sous un texte, un fond opaque et
  une matière calme seulement (`wall`, `metal`, `paper`) ; le métal nu, les plots et les ombres sont à
  côté du texte, jamais dessous. Sept couleurs (`src/lib/palette.mjs`, les mêmes sur `:root`) ; toute
  autre est un `color-mix()` d'elles ; le vert phosphore ne sert qu'à ce qui est sur un écran
  (`.screen`). Trois polices : Barlow Condensed ExtraBold Italic (titres), Archivo (texte), IBM Plex
  Mono (références). Le rouge et l'orange sont peu lisibles en petit : en aplat ou en ornement ; en
  texte sur le papier, `--red-ink`. Deux mouvements seulement, dans
  l'en-tête : le fondu du bandeau, sur l'accueil, et la lumière de l'enseigne, sur toutes les pages.
  - **Les navigateurs** : le CSS demande au moins **Safari 16.4** (`@media (width >= 720px)`), **Firefox 121**
    (`:has()`) et **Chrome 117** (`subgrid`), Edge comme Chrome. Avec `color-mix()`, `@container` et `cqi`, un peu
    plus anciens, ce sont les propriétés les plus récentes du site. Aucun repli, à dessein : un navigateur plus
    ancien montre une page mal disposée. Une propriété plus récente relève ces versions : les changer ici.
  - **Les seuils**, les quatre largeurs de fenêtre où la mise en page change (720, 860 et 1040 px, et 576 pour la
    seule étiquette du pied de page), ont chacun leur nom et leur valeur
    dans `src/lib/breakpoints.mjs`, et nulle part ailleurs. Une feuille les nomme, `@media (width >= --desktop)`, et le
    build comme `npm run dev` écrivent la valeur à la place du nom (une fonction PostCSS, branchée dans
    `astro.config.mjs`) : le CSS servi est ordinaire. Un `sizes` les lit par `under('desktop')`. Un nom inconnu
    arrête le build. Les requêtes de conteneur (`@container`) n'en sont pas.
  - **Les polices sont servies par le site**, jamais par un tiers : `src/styles/fonts.css` déclare les
    fichiers des paquets npm `@fontsource/barlow-condensed`, `@fontsource-variable/archivo` et
    `@fontsource/ibm-plex-mono` (OFL, version exacte, verrouillés), tels quels. Chaque graisse est en trois
    fichiers (`latin`, `latin-ext`, `vietnamese`) ; le navigateur ne charge les deux derniers que pour une
    lettre rare ; les autres écritures sont laissées à la police du système. Celle des titres est demandée
    dès le début du `<head>` (`src/layouts/Layout.astro`). Leurs licences sont servies à
    `/fonts/<police>-OFL.txt` (`src/lib/fonts.mjs`). Les deux fichiers de `src/assets/fonts/` ne servent
    qu'aux images que le site dessine et à mesurer les noms.
- **Les images de marque** (`src/lib/brand-images.ts` dit leurs adresses, qui ne changent jamais : les
  README des membres les citent) : `src/lib/drawing.mjs` porte ce qu'elles partagent (les deux polices
  de `src/assets/fonts/`, chacune avec sa licence OFL, les trois bandes, l'étagère), puis les icônes et
  l'avatar (`site-icons.mjs`), la signature (`signature-image.mjs`), les cartes (`social-card.mjs` ;
  celle du site porte l'enseigne et, dessous, la devise en anglais, lue dans `content/site.yml`), la
  boîte provisoire. L'enseigne, `src/assets/brand/zurp-softworks-sign.png`, est un logo : affichée
  entière, jamais retouchée ni recomposée avec une police.
- **Les gardes** (`scripts/check-dist.mjs`, dont l'en-tête dit ce que chacune tient, et
  `scripts/lib/`) tiennent des propriétés, **aucune mesure du dessin**, à dessein : déplacer une marge ne
  doit pas coûter une garde. Chacune a un nom, que le script imprime (`Checks: …`) et met devant ce qu'elle
  refuse (`[contrast] …`). Elles lisent les pages comme un arbre, le même pour toutes (`scripts/lib/html.mjs`), par leurs
  attributs `data-*`, jamais par une classe, sauf `.screen`, que la règle du vert nomme ; et le CSS par sa cascade
  (`scripts/lib/cascade.mjs`), sans navigateur ; les images de la matière, par leurs pixels
  (`scripts/lib/matter.mjs`). Un fichier par rôle : les gardes des styles sont dans `check-style.mjs` (feuilles,
  palette, polices), dont l'en-tête nomme les autres. Une page est lue avec les seules feuilles de style qu'elle appelle,
  `!important` pris en compte comme dans un navigateur ; sans feuille, ou sans celle d'un de ses composants, elle
  est refusée. La largeur d'un conteneur (`@container`, l'étiquette du pied de page) dépend de la mise en page, que
  personne ne calcule ici : ce qu'il contient est lu à chaque largeur que ses conditions distinguent, jusqu'à
  celle de l'écran. Une page est lue une fois par jeu de règles, pas à chaque largeur
  (`readingsOf`) : un contrôle qui tient compte de la largeur autrement que par la cascade (`vw`, un
  message qui la dit) lit toutes les vues. Le fondu du bandeau est la seule opacité admise sur un texte :
  le contraste se lit à ses deux bouts, le grand en-tête au repos et le bandeau affiché.
- **Le kit README** de l'organisation est généré au déploiement depuis le même catalogue, par le moteur
  et les gabarits de `content/readme-kit/` (cinq gabarits du moteur restent les siens :
  `signal-workflow.md`, `check-workflow.md`, `member-check.md`, `member-sheet.md`, `member-readme.md`), et poussé dans
  `zUrp-SoftWorks/.github` ; `readme-kit/README.md` dit où. L'en-tête
  d'un produit montre l'image que sa fiche nomme par `readmeImage`, sinon l'affiche ; cette image n'est nulle
  part sur le site. Un clic sur elle ouvre son fichier en grand, dans le dépôt ; un clic sur l'affiche mène à la
  page du produit : le bloc qui montre une `readmeImage` n'a donc pas de lien vers cette page, à dessein. Son
  commentaire d'ouverture (`header.notice`, `content/readme-kit/kit.yml`) dit « never again », à dessein, bien
  qu'on recolle le bloc quand cette image ou son gabarit change : il fait partie du bloc collé dans les dépôts,
  comparé à l'octet près, et le changer ferait un écart partout. Le déploiement ne tourne que si le
  propriétaire du dépôt est `zUrp-SoftWorks`, à chaque push sur `main`, au signal d'un membre, une
  fois par jour, ou à la main.
  - **L'icône d'un produit** (`icon` de sa fiche, facultatif, écrit une fois) : la vignette de sa ligne du README
    de l'organisation, à la place de l'affiche, servie à `/brand/icons/<slug>.webp` ; nulle part ailleurs. Le
    moteur la lit et la juge, comme l'affiche ; une icône qui ne peut pas être montrée n'écarte qu'elle-même, dite au
    rapport et, en avertissement, par le contrôle d'un membre. Le site n'a que son adresse et sa taille
    (`src/lib/product-icon.mjs` : entière, dans 300 px, sans perte). Pour savoir si un produit en a une : `icon` dans la
    collection, le chemin de son fichier ou `null` ; `iconPath` et `iconFile` dans le snapshot, le kit et les scripts,
    où `icon` n'existe pas. À dessein, `src/content.config.ts` n'en fait pas un import d'image : Astro en copierait
    l'original, même trop lourd, dans `dist/_astro/`.

## Commands

- `ZURP_CATALOG=simulator npm run dev` — serveur de développement (catalogue du simulateur).
- `ZURP_CATALOG=simulator npm run build` — build du site dans `dist/` ; `ZURP_CATALOG=github` lit
  l'organisation sur GitHub (jeton facultatif dans `ZURP_GITHUB_TOKEN`).
- `node scripts/check-dist.mjs` — après un build : poids des images, une page par produit, adresses
  stables et taille des cartes, fichiers d'installation et de manuel, listing pour les curieux sur chaque page, chaque page contre le catalogue et
  `content/` dans chaque langue, chaque affiche entière, chaque icône celle du dépôt, entière, langues, langue de chaque texte de membre, palette, polices (celles de la
  charte, chacune un fichier de `dist/`, rien demandé à un autre site, 100 Ko au plus pour l'accueil en
  français ou en anglais, licences servies), feuilles de style, images du CSS, icônes et cartes de partage
  (`og:image`, `twitter:image`) présentes dans `dist/`, contraste de chaque
  texte (4,5:1, au repos, au survol, au focus, sur chaque pixel de la matière qui est dessous), boîtes
  posées sur leur tablette, leur place gardée avant l'arrivée de l'image, boîte et étiquette de l'accueil menant à la page du produit sur toute
  leur surface, la plaque par son seul bouton, qui ne s'allume que sous le pointeur, un seul arrêt de tabulation par place, rangées complètes, bandeau au-dessus
  de tout, couleur donnée au navigateur (`theme-color`) celle du fond de l'en-tête et du bandeau, poids de la matière, anneau de focus, mouvement (réduit sur demande, jamais sans fin, peu coûteux, trois éclats au plus par seconde), rien de plus large qu'un écran de 320 px, chaque cadre qui défile atteint au clavier et nommé, aucun tableau démonté, étagère du bas sans autre chose que son décor.
- `node scripts/draw-wear.mjs` — redessine la matière du mobilier (`src/assets/furniture/`) ; le build ne
  le joue pas.
- `npm run readme-kit` (`node zurp-o-matic/readme-kit.mjs`) — après un build : écrit le kit README
  dans `.zurp-catalog/readme-kit/` ; échoue sans rien écrire si un gabarit nomme une valeur absente.
- `node zurp-o-matic/kit-urls.mjs` — après le kit : chaque URL du site que cite le kit est un
  fichier de `dist/`, sinon échec.
- `node zurp-o-matic/publish-gate.mjs` — après un build, avant toute publication (`deploy.yml`) :
  échoue si le snapshot du build n'a pas été lu sur GitHub.
- `node zurp-o-matic/config.mjs <org | site | org-readme-repo>` — imprime une valeur de
  `zurp-o-matic.yml` (pour un workflow).
- `npm test` — les tests du site (`test/`) ; un seul :
  `node --test --test-name-pattern='<motif>' test/catalog.test.mjs`. `test/single.test.mjs` construit
  une copie du site avec un seul produit et lui fait passer toute la chaîne.
- `node --test zurp-o-matic/test/*.test.mjs` — la suite du moteur embarqué, sur ses propres données.
- `node zurp-o-matic/integrity.mjs` — le dossier du moteur contre son manifeste
  (`zurp-o-matic/SHA256SUMS`) : échoue sur un fichier modifié, ajouté ou manquant. Joué hors de
  `## Test`, à dessein : par une étape de la CI après la suite, et avant le build dans `deploy.yml`.

## Conventions

- Changer un texte : éditer `content/` (jamais `src/` ni `scripts/`), et sa version dans `content/fr/`
  quand une page le montre. Aucun texte destiné au lecteur dans le code (`test/languages.test.mjs`,
  test 10). Un texte ajouté à `content/` est dit montré (`SHOWN_TEXTS`, et écrit en français) ou non
  (`UNSHOWN_TEXTS`, avec sa raison). Le français s'écrit avec tous ses accents, dans le ton du site,
  jamais au mot à mot ; les noms ne se traduisent pas. Le mode d'emploi du kit
  (`content/readme-kit/guide.md`) est en français seulement.
- Une taille de texte s'écrit en rem, jamais en px : elle suit la taille que le lecteur choisit.
- Changer le dessin : le CSS, et les modules de `src/lib/` pour les images. Une couleur de plus est un
  `color-mix()` des sept. Employée une seule fois, elle reste où elle sert ; à plusieurs endroits, elle a un nom,
  déclaré sur `:root` avec ce qu'elle habille : le mobilier dans `src/styles/shelf.css`, le reste dans
  `src/styles/shop.css`. Un fond qui porte un lien ou un texte discret fixe avec lui `--text`, `--quiet`, `--link`
  et `--ring`, comme `.paper` ; un fond qui ne porte qu'un texte simple (`.screen`, un état du dossier, la touche de
  langue choisie), la couleur de ce texte. La garde du contraste ne lit pas les
  ombres (`box-shadow`, `text-shadow`) : aucune ne doit tomber sur un texte.
- Changer un seuil : sa valeur dans `src/lib/breakpoints.mjs`, et rien d'autre dans le code ; relancer `npm run dev`
  s'il tourne. Suivent à la main ce qui dit le nombre : les commentaires, ce fichier, et les tests qui tiennent une
  largeur choisie par l'humain (`breakpoints`, `home`, `header` et `page`, dans `test/`). Un `@media` ou un `sizes` qui écrit une
  largeur de fenêtre en dur est refusé (`test/breakpoints.test.mjs`).
- Une transition ou une animation se pose dans `@media (prefers-reduced-motion: no-preference)`. Une
  animation s'écrit par le raccourci `animation`, se joue une fois, ne fait varier qu'`opacity` ou
  `transform`, et donne trois éclats au plus par seconde (`animationProblems`,
  `scripts/lib/check-motion.mjs`).
- Un test qui construit une copie du site (`withSite`) ou y joue `scripts/check-dist.mjs` est ce que la suite
  a de plus cher : les altérations qui ne se masquent pas vont dans la même copie, lue une fois, chacune
  cherchée par son propre message.
- Une garde de plus dans `scripts/check-dist.mjs` = un appel `check('<nom>', …)` et un défaut du même nom dans
  `test/check-dist.test.mjs`, qui échoue si l'un des deux manque : débrancher une garde fait rougir la suite.
- Le code ne porte pas d'en-tête de révision : les lignes `SOURCE:` et `REVISED: …` héritées restent
  telles quelles ; n'en ajoute pas.
- Mettre à jour le moteur : remplacer le dossier `zurp-o-matic/` entier par celui de zurp-o-matic (son
  manifeste compris), puis `node zurp-o-matic/integrity.mjs` et `## Test`.
- Aucune liste de produits n'est tenue à la main. Un produit de plus = un dépôt de plus dans
  l'organisation (et dans `catalog-simulator/repos/` pour le build hors ligne).

## Gotchas

- `ZURP_CATALOG` n'a aucun défaut : un build sans source échoue. En local et en CI Gitea, toujours
  `ZURP_CATALOG=simulator` ; la publication refuse le simulateur (`zurp-o-matic/publish-gate.mjs`).
- `npm run readme-kit` et `scripts/check-dist.mjs` lisent le catalogue construit (`.zurp-catalog/`,
  ignoré par git) : lance un build avant ; `zurp-o-matic/kit-urls.mjs` lit le kit écrit et `dist/`.
- Une fiche qui ne peut pas se publier ne fait pas échouer le build : le produit est sauté, et seul le rapport du
  catalogue le dit (`strict: false`).
- Un catalogue vide fait échouer `scripts/check-dist.mjs` : c'est voulu.
- Une table dont **toutes** les clés ont deux ou trois lettres minuscules (`{ own, src, alt }`) se lit
  comme un contenu écrit par langue (`zurp-o-matic/catalog/languages.mjs`, `langEntries`) : ne la passe
  pas à `inSiteLangs`.
- Le seul attribut d'une image importée à lire est `fsPath` (`src/lib/source-path.ts`) :
  en lire un autre fait copier l'original, trop lourd, dans `dist/_astro/`.
- `sharp` : `resize(largeur, hauteur)` rogne une image qui n'est pas aux mêmes proportions ;
  `fit: 'inside'` la garde entière.
- Le catalogue a une seule section (`content/catalog.yml`), `software`, titrée « SoftWare » dans les deux
  langues. `future` est un statut, pas une section : `readmeKit.futureSection` n'est donc pas écrite.
- Le simulateur est une donnée de test : ses fiches gardent des produits d'astronomie, et le nom de
  l'ancienne organisation dans quelques adresses ; `test/identity.test.mjs` refuse ce nom partout
  ailleurs. Starminator y est le produit de la première mise en ligne ; Berserker, à dessein, celui sans
  affiche ; Wyvern, Golem et Sphinx, les cas de bord (`catalog-simulator/README.md`).

## Test

```sh
command -v node >/dev/null && command -v npm >/dev/null && [ "$(node -v)" = "v$(cat .node-version)" ] || { echo "Prérequis absent : node et npm (la version de .node-version)."; exit 75; }
{ node -v && cat package-lock.json; } | cmp -s - node_modules/.pret || { rm -rf node_modules && npm ci --no-audit --no-fund --no-update-notifier && { node -v && cat package-lock.json; } >node_modules/.pret; } || { echo "Prérequis absent : les dépendances npm de package-lock.json."; exit 75; }
ZURP_CATALOG=simulator ASTRO_TELEMETRY_DISABLED=1 node_modules/.bin/astro build
node scripts/check-dist.mjs
node zurp-o-matic/readme-kit.mjs
node zurp-o-matic/kit-urls.mjs
node --test test/*.test.mjs
node --test zurp-o-matic/test/*.test.mjs
```

## Harness

```
scripts/check-dist.mjs scripts/lib/cascade.mjs scripts/lib/check-bar.mjs scripts/lib/check-clicks.mjs scripts/lib/check-contrast.mjs scripts/lib/check-fonts.mjs scripts/lib/check-icons.mjs scripts/lib/check-install.mjs scripts/lib/check-languages.mjs scripts/lib/check-manual.mjs scripts/lib/check-motion.mjs scripts/lib/check-page.mjs scripts/lib/check-parts.mjs scripts/lib/check-reflow.mjs scripts/lib/check-shelves.mjs scripts/lib/check-style.mjs scripts/lib/html.mjs scripts/lib/keep.mjs scripts/lib/matter.mjs scripts/lib/page-style.mjs test/box.test.mjs test/breakpoints.test.mjs test/catalog.test.mjs test/check-dist.test.mjs test/featured.test.mjs test/fonts.test.mjs test/header.test.mjs test/home.test.mjs test/icon.test.mjs test/identity.test.mjs test/images.test.mjs test/install.test.mjs test/languages.test.mjs test/listing.test.mjs test/manual.test.mjs test/member.test.mjs test/not-found.test.mjs test/page.test.mjs test/posters.test.mjs test/single.test.mjs test/style.test.mjs test/support.mjs zurp-o-matic/test/artifacts.test.mjs zurp-o-matic/test/catalog.test.mjs zurp-o-matic/test/config.test.mjs zurp-o-matic/test/data/lib/reading.mjs zurp-o-matic/test/frontier.test.mjs zurp-o-matic/test/integrity.test.mjs zurp-o-matic/test/kit.test.mjs zurp-o-matic/test/languages.test.mjs zurp-o-matic/test/manual-links.test.mjs zurp-o-matic/test/manual.test.mjs zurp-o-matic/test/member-check.test.mjs zurp-o-matic/test/natures.test.mjs zurp-o-matic/test/packages.test.mjs zurp-o-matic/test/problems.test.mjs zurp-o-matic/test/publish.test.mjs zurp-o-matic/test/seedfault-release.mjs zurp-o-matic/test/seedfault.test.mjs zurp-o-matic/test/snapshot.test.mjs zurp-o-matic/test/stamp.test.mjs zurp-o-matic/test/support.mjs zurp-o-matic/test/text-line.test.mjs
```
