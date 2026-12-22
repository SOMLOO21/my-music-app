# Suivi des pubs Meta dans My Music Link

## Pourquoi
My Music Link sert d'outil de pilotage à Mymusicads. En ouvrant les stats, on doit savoir quelle pub garder, couper ou pousser.

## Approches
- **A. Tout dans My Music Link (choisie par l'utilisateur).** Un texte de suivi collé dans les pubs transmet campagne, ensemble, pub et placement. Compte tous les clics, même sans cookies acceptés. Les dépenses restent dans Meta.
- **B. A + compte publicitaire connecté.** Ajoute le coût par clic Spotify ; demande un accès Meta par compte. Étape suivante possible, elle s'appuie sur A.
- **C. Conversions personnalisées dans Meta.** Presque rien à développer, mais ne voit que les fans qui acceptent les cookies.

## Ce qu'on construit

### 1. Texte de suivi
Affiché avec un bouton « Copier » dans Statistiques et dans Pixel Meta. À coller dans le champ « Paramètres d'URL » de chaque pub :

    utm_source={{site_source_name}}&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&mml_placement={{placement}}&mml_ad={{ad.id}}&mml_campaign={{campaign.id}}&mml_adset={{adset.id}}

Les identifiants regroupent pub, ensemble et campagne même si leur nom change, et servira à B.
Les paramètres sont conservés de l'ouverture jusqu'au clic, y compris lors de la redirection de la racine d'un domaine perso (haikogio.fr) vers le dernier lien, qui les perd aujourd'hui.

### 2. Bloc « Performance des pubs » dans Statistiques
- Campagne > ensemble > pub : ouvertures, clics Spotify, tous les clics, taux de clic Spotify.
- Même lecture par placement.
- Suit les filtres existants (lien, période). Tri par clics Spotify.
- Moins de 30 ouvertures : taux grisé, « trop tôt pour juger ».
- Aucune donnée : le texte de suivi et où le coller.

### 3. Fiabilité
- Clics : un par visiteur, par lien et par plateforme toutes les 30 min, même règle que les ouvertures. La redirection vers la plateforme fonctionne toujours.
- « Pub Meta » = trafic marqué payant (`utm_medium=paid`). `fbclid` seul ne suffit plus : on classe en Instagram ou Facebook selon l'origine, sinon « Meta (non précisé) ».
- Pays et appareil, déjà enregistrés, sont affichés.

### 4. Pixel Meta
- État de la Conversions API : dernier envoi réussi ou erreur renvoyée par Meta. Alerte aussi dans Statistiques si le dernier envoi a échoué.
- Token jamais renvoyé dans la page : seulement ses 4 derniers caractères. Champ vide = on garde le token ; action séparée pour le supprimer.

## Contraintes
- Base partagée entre Preview et Production, migrations lancées au build : ajouts de colonnes seulement.
- Pas de nouvelle donnée personnelle : noms de pubs, pas d'identifiant de fan. La règle des 30 min reste dans le navigateur.
- Les paramètres d'URL viennent de l'extérieur : longueur limitée et texte échappé à l'affichage.
- Aucun ralentissement de la redirection au clic.

## Conséquences à connaître
- Les anciennes données ne peuvent pas être rattachées à une pub.
- Tant qu'une pub n'a pas le texte de suivi, elle apparaît en Instagram, Facebook ou Meta (non précisé), plus en « Pub Meta ».

## Hors périmètre
Dépenses Meta (B), pixels TikTok et Spotify, plusieurs pixels par compte, refonte de la fenêtre cookies et politique de confidentialité, e-mails, pré-save, QR code, nouvelles plateformes.

## Réussi si
Une visite avec les paramètres d'une pub, suivie d'un clic Spotify, apparaît sous la bonne campagne, le bon ensemble et la bonne pub ; un second clic dans les 30 min n'est pas recompté ; un token refusé par Meta déclenche l'alerte.

## Laissé au développeur
Noms des colonnes, découpage du code, mise en page exacte dans le style actuel.
