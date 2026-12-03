# Mon bus Ilevia

Mini-appli web : prochains passages Ilevia (Lille) par arrêt, au clavier ou à la voix.

- **Temps réel** : flux open data de la Métropole (`data.lillemetropole.fr`), 1 à 2 bus par ligne.
- **Horaires prévus** : GTFS officiel Ilevia, transformé chaque nuit par `scripts/build_ville.py`
  (GitHub Actions, `.github/workflows/horaires.yml`) en petits fichiers `horaires/<ARRÊT>.json`.
- **C1A / C1B** : distinguées par le quai (code d'arrêt physique), voir `BOUCLES` dans `index.html`.

Réglage GitHub Pages requis : *Settings → Pages → Source : GitHub Actions*.

## Moteur commun (autres villes)

`scripts/build_ville.py <VILLE> <url_gtfs>` fabrique `horaires/<ville>/` au format compacté
(chaque nom écrit une seule fois puis remplacé par son numéro). Vérifié sur Lille : 0 différence
sur 299 849 horaires par rapport à l'ancien format. Temps réel : flux GTFS-RT déclaré dans `VILLES` (index.html).

## Sources et licences des données

- Ilevia / Métropole Européenne de Lille : data.lillemetropole.fr (licence du flux temps réel à confirmer auprès de la MEL)
- SNCF Voyageurs (TER) : GTFS et GTFS-RT, licence ODbL
- Bordeaux Métropole (TBM) et Rennes (STAR) : GTFS / GTFS-RT, via transport.data.gouv.fr
- Montpellier Méditerranée Métropole (TaM) et Nice (Lignes d'Azur) : temps réel via le relais Cloudflare (dossier relais/)
- Île-de-France Mobilités (PRIM) : licences ODbL / Licence Mobilités / Etalab selon les jeux
Les fichiers générés dans `horaires/` sont des bases dérivées de ces données.

## Tests

`node tests/tester_villes.js [adresse]` : pose une série de questions à chaque ville (arrêt trouvé, directions, doublons, homonymes). En local, générer `horaires/` puis lancer `python3 -m http.server 8765`. La nuit, beaucoup de lignes ne roulent pas.
`node tests/tester_prediction.js [adresse]` : tape le début d'un arrêt dans 10 cas (Lille, Paris, Bordeaux…), vérifie la liste de propositions, le clic, et la croix ✕. En local, seuls Lille et Paris ont leurs horaires complets.
`node tests/tester_retard_moment.js [adresse]` : vérifie que le « retard du moment » (relais `?flux=retards-actuels`) décale bien les départs des 90 prochaines minutes de la ligne concernée, et rien d'autre.
`node tests/tester_pastille_retard.js [adresse]` : avec un faux temps réel (horloge fixée au 9 nov. 2026), vérifie que la pastille orange « +N » n'apparaît que pour un bus en direct à 3 min de retard ou plus (pas pour un bus à l'heure, à 1-2 min ou en avance).

`node tests/tester_fin_deviation.js [adresse]` : avec de fausses données, vérifie que le message de déviation (manifestation…) disparaît quand les bus repassent aux arrêts « non desservis » (au moins 80 % d'entre eux, dans le sens cité), et reste dans les autres cas (manif en cours, un seul sens dévié, vérification impossible).

`node tests/tester_itineraire_alternatives.js [adresse]` : sur Villeneuve-d'Ascq Hôtel de Ville → République Beaux-Arts, vérifie que l'itinéraire propose le métro ET d'autres façons d'y aller (bus CO1+14, bus 18) quand on écarte la ligne principale. Demande les horaires locaux : `python3 scripts/build_ville.py LILLE https://media.ilevia.fr/opendata/gtfs.zip`.
`node tests/robot_noms.js BORDEAUX NICE …` : tape le nom de **chaque** arrêt de la ville et vérifie que l'appli retrouve le bon (liste aussi les homonymes).
`node tests/grandes_stations.js BORDEAUX NICE …` : les 30 stations les plus desservies avec le temps réel (doublons, direction = l'arrêt lui-même, flux en panne).

`python3 tests/verifier_itineraire.py lille [AAAAMMJJ]` : vérifie que l'heure calculée par l'itinéraire est exacte pour tous les trajets de toutes les lignes, à chaque arrêt.

`node tests/verifier_stations_paris.js` : vérifie les 996 stations ferrées d'Île-de-France et le badge des 2 029 lignes, sans consommer de quota PRIM.

## Pannes métro / tram et alertes

- Bandeau rouge à l'accueil quand une ligne de métro / tram / RER de la ville est en panne (info trafic officielle, lue par le relais : `?flux=pannes&ville=LILLE`).
- 🔔 en haut : on coche ses lignes, le téléphone reçoit une notification en cas de panne puis quand le trafic reprend.
  Le relais (Durable Object `Alertes`, `relais/src/alertes.js`) vérifie toutes les 5 min (Paris tous les quarts d'heure, quota PRIM).
  Sur iPhone, il faut d'abord ajouter l'appli à l'écran d'accueil.
- Villes : Lille, Paris, Bordeaux, Montpellier (Rennes : le STAR ne publie que les alertes des bus pour l'instant).

## Itinéraire

Bandeau « 🧭 Itinéraire » à l'accueil → écran séparé (départ, arrivée : arrêt, favori, adresse ou ma position).
`build_ville.py` écrit chaque nuit `reseau.json` (suite des arrêts de chaque ligne, temps entre arrêts, nombre de trajets par heure).
Toute la saison : départs de chaque trajet par « groupe de jours ». Calcul horaire sur le téléphone (Dijkstra), 4 critères + trajet habituel avec l'état de chaque ligne ; partir maintenant ou à une date et heure.
les lignes qui ne roulent pas à l'heure demandée sont écartées. Paris : lien Google Maps.

## Relevé des retards (Lille)

Depuis le 3 novembre 2026, le relais (Durable Object `Retards`, `relais/src/retards.js`) compare toutes les 5 minutes l'heure annoncée
en temps réel par Ilevia à l'heure prévue (`horaires/lille/prevu_quais.json`, refait chaque nuit) pour chaque bus sur le point de passer.
Il garde des totaux par ligne, quai, type de jour et heure. Contrôle : `?flux=retards-bilan`. Servira à corriger l'itinéraire aux heures de bouchons.
