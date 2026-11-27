// ── Mode démo : analyses fictives, sans clé API ni connexion ──
// Activé avec VITE_DEMO_MODE=1 au moment du build. Désactivé par défaut.
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "1";

// Générateur pseudo-aléatoire déterministe : même match → mêmes chiffres.
function rng(seedText) {
  let h = 2166136261;
  for (const ch of seedText) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
}

function parseTeams(text = "") {
  const m = text.match(/(.+?)\s+(?:vs|VS|contre|-|–)\s+(.+)/);
  const clean = (s) =>
    s
      .replace(/[?!.:,].*$/, "")
      .trim()
      .slice(0, 40);
  if (m) return [clean(m[1]) || "Équipe A", clean(m[2]) || "Équipe B"];
  return ["Équipe A", "Équipe B"];
}

const RESULT_ORDER = ["V", "N", "D"];

function formRun(r, opponents, startYear) {
  return Array.from({ length: 10 }, (_, i) => {
    const res = RESULT_ORDER[Math.floor(r() * 3)];
    const gf = Math.floor(r() * 4);
    const ga = res === "V" ? Math.max(0, gf - 1) : res === "D" ? gf + 1 : gf;
    return {
      date: `${startYear}-${String(11 - Math.floor(i / 3)).padStart(2, "0")}-${String(1 + i * 2).padStart(2, "0")}`,
      opponent: opponents[i % opponents.length],
      score: `${gf}-${ga}`,
      result: res,
      competition: i % 3 === 0 ? "Championnat" : "Coupe",
    };
  });
}

// Renvoie une chaîne JSON au même format que la réponse réelle du modèle.
export function demoAnalysis(userText) {
  const [t1, t2] = parseTeams(userText);
  const r = rng(`${t1}|${t2}`);
  const now = new Date();
  const year = now.getFullYear();
  const iso = now.toISOString().slice(0, 10);
  const opp1 = ["Adversaire Alpha", "Adversaire Bravo", "Adversaire Charlie", "Adversaire Delta"];
  const opp2 = ["Club Echo", "Club Foxtrot", "Club Golf", "Club Hotel"];
  const pct = (a, b) => Math.round(a * 100) / 100 + (b ? 0 : 0);
  const avg = (lo, hi) => Math.round((lo + r() * (hi - lo)) * 10) / 10;

  const xG1 = avg(1.4, 2.6),
    xG2 = avg(1.1, 2.2);
  const goals = (xg) => Math.min(5, Math.max(0, Math.round(xg + (r() - 0.5) * 2)));
  const s1 = goals(xG1),
    s2 = goals(xG2);
  const pW1 = Math.round(35 + r() * 30),
    pD = Math.round(18 + r() * 8);
  const pW2 = Math.max(5, 100 - pW1 - pD);

  const h2hLast5 = Array.from({ length: 5 }, (_, i) => {
    const a = Math.floor(r() * 3),
      b = Math.floor(r() * 3);
    const winner = a > b ? "équipe1" : a < b ? "équipe2" : "nul";
    return {
      date: `${year - 1 - i}-0${(i % 9) + 1}-1${i % 9}`,
      score: `${a}-${b}`,
      winner,
      competition: i % 2 ? "Championnat" : "Coupe",
    };
  });

  const teamInternal = (name, xg, xgc, poss, comp, style, strengths, weaknesses, players) => ({
    avgGoalsScored: pct(xg),
    avgGoalsConceded: pct(xgc),
    avgCorners: avg(4.5, 7.5),
    avgShotsOnTarget: avg(3.8, 6.5),
    avgPossession: poss,
    yellowCardsPerMatch: avg(1.4, 2.4),
    yellowCardsTotal: Math.round(30 + r() * 25),
    redCards: Math.round(r() * 3),
    xGPerMatch: xg,
    xGConcededPerMatch: xgc,
    cleanSheets: Math.round(6 + r() * 10),
    scoringFirstRate: Math.round(45 + r() * 30),
    winWhenScoringFirst: Math.round(65 + r() * 25),
    composition: comp,
    tacticalStyle: style,
    strengths,
    weaknesses,
    keyPlayers: players,
  });

  const analysis = {
    type: "analysis",
    meta: {
      team1: t1,
      team2: t2,
      competition: "DÉMO · données fictives",
      matchDate: "À venir",
      season: `${year - 1}-${year}`,
      analysisDate: iso,
      mode: "real",
      webQueries: [],
    },
    liveData: {
      team1: {
        last10: formRun(r, opp1, year),
        injuries: [
          { name: "Joueur fictif A", position: "MIL", returnDate: "inconnue", severity: "modérée" },
        ],
        suspensions: [],
        recentTransfers: [],
      },
      team2: {
        last10: formRun(r, opp2, year),
        injuries: [],
        suspensions: [{ name: "Joueur fictif B", reason: "3 cartons jaunes", matchesMissed: 1 }],
        recentTransfers: [],
      },
      h2h: {
        last5: h2hLast5,
        team1Wins: h2hLast5.filter((m) => m.winner === "équipe1").length,
        team2Wins: h2hLast5.filter((m) => m.winner === "équipe2").length,
        draws: h2hLast5.filter((m) => m.winner === "nul").length,
        avgGoals: avg(2, 3),
        lastMeeting: h2hLast5[0].date,
        h2hNote: "Données fictives de démonstration : aucune tendance réelle.",
      },
    },
    internalData: {
      team1: teamInternal(
        t1,
        xG1,
        avg(0.8, 1.4),
        Math.round(50 + r() * 15),
        "4-3-3",
        "Pressing haut, possession (fictif)",
        ["Pressing"],
        ["Transitions"],
        [
          { name: "Attaquant fictif", role: "Attaquant", stat: "18 buts", impact: "crucial" },
          {
            name: "Milieu fictif",
            role: "Milieu",
            stat: "7 passes décisives",
            impact: "important",
          },
        ],
      ),
      team2: teamInternal(
        t2,
        xG2,
        avg(0.9, 1.6),
        Math.round(45 + r() * 15),
        "4-2-3-1",
        "Bloc médian, contre-attaques (fictif)",
        ["Solidité"],
        ["Créativité"],
        [{ name: "Attaquant fictif 2", role: "Attaquant", stat: "12 buts", impact: "crucial" }],
      ),
    },
    prediction: {
      score1: s1,
      score2: s2,
      winner: s1 > s2 ? t1 : s2 > s1 ? t2 : "Nul",
      confidence: Math.round(50 + r() * 25),
      resultProbs: { team1Win: pW1, draw: pD, team2Win: pW2 },
      btts: s1 > 0 && s2 > 0,
      over25: s1 + s2 > 2,
      predictedCorners: { team1: 6, team2: 5, total: 11, over85: true, over105: false },
      predictedYellowCards: { team1: 2, team2: 2, total: 4, over35: true },
      predictedShotsOnTarget: { team1: 5, team2: 4 },
      keyReason: "Prédiction de démonstration générée sans données réelles.",
    },
    keyFactors: [
      {
        icon: "🔄",
        label: "Forme récente",
        tag: "LIVE",
        detail: "Données fictives : forme générée pour la démo.",
      },
      {
        icon: "🚑",
        label: "Blessés/Suspendus",
        tag: "LIVE",
        detail: "Un blessé modéré côté Éq1, un suspendu côté Éq2 (fictif).",
      },
      { icon: "🤝", label: "H2H", tag: "LIVE", detail: "Historique fictif sur 5 confrontations." },
      {
        icon: "🎯",
        label: "Tirs cadrés",
        tag: "LOCAL",
        detail: `Éq1 xG ${xG1} vs Éq2 xG ${xG2} (fictif).`,
      },
    ],
    tacticalNote:
      "Ceci est une analyse de démonstration. Les chiffres, les joueurs et les résultats sont fictifs et ne reflètent aucun match réel. Elle sert uniquement à tester la mise en page et le comportement de l'interface.",
    sources: ["DÉMO — aucune recherche web effectuée"],
  };
  return JSON.stringify(analysis);
}
