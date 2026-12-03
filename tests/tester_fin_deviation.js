// Test de la règle « horaire réel aux arrêts déviés = déviation finie » (Lille), avec de FAUSSES données :
//  - scénario « manif en cours » : les arrêts non desservis de la C1 n'ont aucun passage → le message RESTE affiché
//  - scénario « manif finie »    : ces arrêts ont de nouveau des passages               → le message DISPARAÎT
//  - scénario « panne réseau »   : la vérification échoue                               → le message RESTE (par prudence)
// Usage : node tests/tester_fin_deviation.js [adresse]   (par défaut http://localhost:8765/)
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8765/";
const TEXTE = "Ce 28/11, à partir de 11h00 - en raison d’une manifestation dans le centre-ville de Lille, votre ligne est déviée.►Dans le sens C1B :Les arrêts Cormontaigne, Colbert, Rue du Port, Sacré Cœur, Nationale, République Beaux-Arts, Jeanne D'Arc, Artois, Rue de Wazemmes, Arago et Porte d'Arras ne sont pas desservis.Vous pouvez vous reporter aux arrêts :Fulton et Faubourg d'Arras de la C1B.";
const DEVIES = ["CORMONTAIGNE", "COLBERT", "RUE DU PORT", "SACRE COEUR", "NATIONALE", "REPUBLIQUE BEAUX ARTS", "JEANNE D'ARC", "ARTOIS", "RUE DE WAZEMMES", "ARAGO", "LILLE PORTE D'ARRAS"];
const passage = (nom, sens = "LILLE PORTE DES POSTES") => ({ type: "Feature", properties: { nom_station: nom, code_ligne: "C1", sens_ligne: sens, heure_estimee_depart: "2026-11-09T21:10:00Z" } });
// Déviation dans UN seul sens (comme la ligne 10 le 28/11) : l'autre sens circule normalement et affiche des passages aux mêmes arrêts
const TEXTE_UN_SENS = "Actuellement, en raison de difficulté de circulation, votre ligne est déviée : ► En direction de Gare Lille Flandres, les arrêts Colbert et Nationale ne sont pas desservis. Vous pouvez vous reporter aux arrêts Artois et Arago.";
async function scenario(nav, nom, passagesDeviees, texte = TEXTE) {   // passagesDeviees : liste des arrêts déviés qui ont des passages, ou "erreur"
  const page = await (await nav.newContext({ viewport: { width: 390, height: 780 }, timezoneId: "Europe/Paris" })).newPage();
  const erreurs = []; page.on("pageerror", e => erreurs.push(String(e)));
  const soir = new Date(); soir.setHours(21, 0, 0, 0);   // 21h aujourd'hui : les horaires locaux couvrent aujourd'hui et demain
  await page.clock.install({ time: soir });
  await page.route(/geoserver\/wfs/, r => {
    const u = decodeURIComponent(r.request().url().replace(/\+/g, " "));
    if (u.includes("perturbations")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ type: "FeatureCollection", features: [
      { type: "Feature", properties: { type_perturbation: "Information", cible: "ILEVIA:LineRef::C1:LOC", message: texte, date_modification: new Date(Date.now() - 3600000).toISOString(), heure_fin_prevue: new Date(Date.now() + 86400000).toISOString() } }] }) });
    if (u.includes("code_ligne IN")) {
      if (passagesDeviees === "erreur") return r.abort();
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ type: "FeatureCollection", features: [passage("WAGNER"), passage("FULTON"), ...passagesDeviees.map(x => typeof x === "string" ? passage(x) : passage(...x))] }) });
    }
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ type: "FeatureCollection", features: [] }) });
  });
  await page.goto(BASE); await page.evaluate(() => localStorage.setItem("ville", "LILLE")); await page.reload();
  await page.fill("#question", "C1 Wagner"); await page.press("#question", "Enter"); await page.waitForTimeout(3500);
  const trafic = await page.$eval("#trafic", e => e.textContent.trim()).catch(() => "");
  const affiche = trafic.includes("déviée");
  await page.screenshot({ path: `/tmp/fin_deviation_${nom}.png` });
  await page.context().close();
  return { affiche, erreurs };
}
(async () => {
  const nav = await chromium.launch(); let ok = true;
  const cas = [
    ["manif_en_cours", ["LILLE PORTE D'ARRAS"], true],        // 1 arrêt sur 11 (l'autre sens passe) → reste
    ["manif_finie", DEVIES, false],                            // 11 arrêts sur 11 → disparaît
    ["manif_presque_finie", DEVIES.slice(0, 9), false],        // 9 sur 11 (82 %) → disparaît
    ["moitie_des_arrets", DEVIES.slice(0, 7), true],           // 7 sur 11 (64 %) → reste (un sens seulement a peut-être repris)
    ["panne_reseau", "erreur", true],                          // vérification impossible → reste
    ["un_sens_autre_sens_passe", [["COLBERT", "HAUBOURDIN LE PARC"], ["NATIONALE", "HAUBOURDIN LE PARC"]], true, TEXTE_UN_SENS],   // seul l'autre sens repasse → reste
    ["un_sens_repris", [["COLBERT", "GARE LILLE FLANDRES"], ["NATIONALE", "GARE LILLE FLANDRES"]], false, TEXTE_UN_SENS],           // le sens dévié repasse → disparaît
  ];
  for (const [nom, passages, attendu, texte] of cas) {
    const { affiche, erreurs } = await scenario(nav, nom, passages, texte);
    const bon = affiche === attendu && !erreurs.length; ok = ok && bon;
    console.log(`${bon ? "✅" : "❌"} ${nom} : message ${affiche ? "affiché" : "retiré"} (attendu : ${attendu ? "affiché" : "retiré"})`, erreurs.length ? erreurs : "");
  }
  await nav.close(); process.exit(ok ? 0 : 1);
})();
