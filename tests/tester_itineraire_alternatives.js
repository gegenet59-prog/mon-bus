// Test des « autres façons d'y aller » de l'itinéraire (Lille) : sur le trajet Villeneuve-d'Ascq Hôtel de Ville → République Beaux-Arts,
// le métro est le plus rapide ; l'appli doit AUSSI proposer le bus 18 (« Autre façon, sans Métro 1 »), même si le métro roule sur le plan.
// Il faut les horaires locaux : python3 scripts/build_ville.py LILLE <gtfs.zip>   (le GTFS : https://media.ilevia.fr/opendata/gtfs.zip)
// Usage : node tests/tester_itineraire_alternatives.js [adresse]   (par défaut http://localhost:8765/)
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8765/";
(async () => {
  const nav = await chromium.launch();
  const page = await (await nav.newContext({ viewport: { width: 390, height: 780 }, timezoneId: "Europe/Paris" })).newPage();
  const erreurs = []; page.on("pageerror", e => erreurs.push(String(e)));
  const maintenant = new Date(); maintenant.setHours(21, 40, 0, 0);   // jeudi soir : les horaires locaux couvrent aujourd'hui et demain
  await page.clock.install({ time: maintenant });
  await page.route(/geoserver\/wfs/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ type: "FeatureCollection", features: [] }) }));
  await page.route(/workers\.dev/, r => r.fulfill({ contentType: "application/json", body: "{}" }));
  await page.goto(BASE); await page.evaluate(() => localStorage.setItem("ville", "LILLE")); await page.reload();
  await page.evaluate(() => ouvrirItineraire());
  await page.fill("#itiDepart", "Villeneuve d'Ascq Hotel de Ville"); await page.waitForTimeout(1500);
  await page.click("#itiSuggestions >> text=/Hotel De Ville/i"); await page.waitForTimeout(300);
  await page.fill("#itiArrivee", "Republique Beaux Arts"); await page.waitForTimeout(1500);
  await page.click("#itiSuggestions >> text=/Beaux Arts/i"); await page.waitForTimeout(300);
  await page.evaluate(() => lancerItineraire()); await page.waitForTimeout(3000);
  const cartes = await page.$$eval("#itiResultats .carteIti", c => c.map(x => x.innerText.replace(/\s+/g, " ").trim().slice(0, 220)));
  console.log(JSON.stringify(cartes, null, 1));
  await page.screenshot({ path: "/tmp/iti_alternatives.png", fullPage: true });
  const metro = cartes.some(c => /M1|Métro/i.test(c) && !/Autre façon/.test(c));
  const bus18 = cartes.some(c => /Autre façon, sans Métro 1/i.test(c) && /\b18\b/.test(c));
  console.log(`${metro ? "✅" : "❌"} le métro est proposé · ${bus18 ? "✅" : "❌"} une alternative avec le bus 18 est proposée · ${cartes.length} trajet(s)`);
  if (erreurs.length) console.log("Erreurs JS :", erreurs);
  await nav.close(); process.exit(metro && bus18 && !erreurs.length ? 0 : 1);
})();
