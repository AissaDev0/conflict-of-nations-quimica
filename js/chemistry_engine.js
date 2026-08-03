/* ============================================
   Chemistry Engine
   Provides element data & stat calculations.
   Optional DeepSeek V3.2 API integration.
   ============================================ */

const ChemistryEngine = (() => {
  // ── DeepSeek API config ────────────────────
  const DEEPSEEK_API_URL = "https://api.deepseek.com/chat/completions";
  let DEEPSEEK_API_KEY = ""; // Set via ChemistryEngine.setApiKey()

  // ── Fallback Element Database ──────────────
  const ELEMENTS = {
    H: {
      name: "Hydrogen",
      symbol: "H",
      atomicNumber: 1,
      atomicMass: 1.008,
      electronegativity: 2.2,
      reactivity: 0.9,
      group: "nonmetal",
      color: 0x00ffcc,
    },
    He: {
      name: "Helium",
      symbol: "He",
      atomicNumber: 2,
      atomicMass: 4.003,
      electronegativity: 0.0,
      reactivity: 0.0,
      group: "noble-gas",
      color: 0xd4a0ff,
    },
    Li: {
      name: "Lithium",
      symbol: "Li",
      atomicNumber: 3,
      atomicMass: 6.941,
      electronegativity: 0.98,
      reactivity: 0.85,
      group: "alkali-metal",
      color: 0xff4444,
    },
    C: {
      name: "Carbon",
      symbol: "C",
      atomicNumber: 6,
      atomicMass: 12.011,
      electronegativity: 2.55,
      reactivity: 0.5,
      group: "nonmetal",
      color: 0x888888,
    },
    N: {
      name: "Nitrogen",
      symbol: "N",
      atomicNumber: 7,
      atomicMass: 14.007,
      electronegativity: 3.04,
      reactivity: 0.3,
      group: "nonmetal",
      color: 0x3399ff,
    },
    O: {
      name: "Oxygen",
      symbol: "O",
      atomicNumber: 8,
      atomicMass: 15.999,
      electronegativity: 3.44,
      reactivity: 0.8,
      group: "nonmetal",
      color: 0xff3333,
    },
    Na: {
      name: "Sodium",
      symbol: "Na",
      atomicNumber: 11,
      atomicMass: 22.99,
      electronegativity: 0.93,
      reactivity: 0.95,
      group: "alkali-metal",
      color: 0xff8800,
    },
    Mg: {
      name: "Magnesium",
      symbol: "Mg",
      atomicNumber: 12,
      atomicMass: 24.305,
      electronegativity: 1.31,
      reactivity: 0.7,
      group: "alkaline-earth",
      color: 0x66ff66,
    },
    Al: {
      name: "Aluminum",
      symbol: "Al",
      atomicNumber: 13,
      atomicMass: 26.982,
      electronegativity: 1.61,
      reactivity: 0.6,
      group: "post-transition",
      color: 0xcccccc,
    },
    Cl: {
      name: "Chlorine",
      symbol: "Cl",
      atomicNumber: 17,
      atomicMass: 35.453,
      electronegativity: 3.16,
      reactivity: 0.85,
      group: "halogen",
      color: 0x00ff88,
    },
    K: {
      name: "Potassium",
      symbol: "K",
      atomicNumber: 19,
      atomicMass: 39.098,
      electronegativity: 0.82,
      reactivity: 0.98,
      group: "alkali-metal",
      color: 0xff6644,
    },
    Ca: {
      name: "Calcium",
      symbol: "Ca",
      atomicNumber: 20,
      atomicMass: 40.078,
      electronegativity: 1.0,
      reactivity: 0.65,
      group: "alkaline-earth",
      color: 0xaaffaa,
    },
    Fe: {
      name: "Iron",
      symbol: "Fe",
      atomicNumber: 26,
      atomicMass: 55.845,
      electronegativity: 1.83,
      reactivity: 0.4,
      group: "transition-metal",
      color: 0x8899bb,
    },
    Cu: {
      name: "Copper",
      symbol: "Cu",
      atomicNumber: 29,
      atomicMass: 63.546,
      electronegativity: 1.9,
      reactivity: 0.3,
      group: "transition-metal",
      color: 0xdd8844,
    },
    Ag: {
      name: "Silver",
      symbol: "Ag",
      atomicNumber: 47,
      atomicMass: 107.868,
      electronegativity: 1.93,
      reactivity: 0.2,
      group: "transition-metal",
      color: 0xccddee,
    },
    Au: {
      name: "Gold",
      symbol: "Au",
      atomicNumber: 79,
      atomicMass: 196.967,
      electronegativity: 2.54,
      reactivity: 0.05,
      group: "transition-metal",
      color: 0xffd700,
    },
  };

  // ── Stat Calculation Formulas ──────────────
  function calculateStats(element) {
    const { atomicMass, electronegativity, reactivity } = element;
    return {
      power: Math.round(reactivity * 15 + atomicMass * 0.3),
      speed: Math.max(40, Math.round(200 - atomicMass * 0.8)),
      cost: Math.max(5, Math.round(atomicMass * 2 + electronegativity * 10)),
      hp: Math.round(atomicMass * 3 + (1 - reactivity) * 50),
      maxHp: Math.round(atomicMass * 3 + (1 - reactivity) * 50),
    };
  }

  // ── Get element with computed game stats ───
  function getElement(symbol) {
    const el = ELEMENTS[symbol];
    if (!el) return null;
    return { ...el, ...calculateStats(el) };
  }

  // ── Get all available elements ─────────────
  function getAllElements() {
    return Object.keys(ELEMENTS).map((s) => getElement(s));
  }

  // ── Playable elements for the unit bar ─────
  const PLAYABLE = ["H", "O", "Na", "Cl", "Fe", "Au"];

  function getPlayableElements() {
    return PLAYABLE.map((s) => getElement(s));
  }

  // ── DeepSeek API integration (optional) ────
  function setApiKey(key) {
    DEEPSEEK_API_KEY = key;
  }

  async function fetchElementData(symbol) {
    if (!DEEPSEEK_API_KEY) return getElement(symbol);

    try {
      const response = await fetch(DEEPSEEK_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify({
          model: "deepseek-chat",
          messages: [
            {
              role: "user",
              content: `Return ONLY a JSON object (no markdown, no explanation) with these exact keys for the chemical element ${symbol}: {"atomicMass": number, "electronegativity": number, "reactivity": number_between_0_and_1}`,
            },
          ],
          temperature: 0.1,
          max_tokens: 150,
        }),
      });

      const data = await response.json();
      const content = data.choices[0].message.content.trim();
      const parsed = JSON.parse(content);

      // Merge API data with our fallback
      const base = ELEMENTS[symbol] || {
        name: symbol,
        symbol,
        group: "unknown",
        color: 0xffffff,
      };
      const merged = { ...base, ...parsed };
      return { ...merged, ...calculateStats(merged) };
    } catch (err) {
      console.warn(`DeepSeek API error for ${symbol}, using fallback:`, err);
      return getElement(symbol);
    }
  }

  // ── Public API ─────────────────────────────
  return {
    ELEMENTS,
    getElement,
    getAllElements,
    getPlayableElements,
    calculateStats,
    setApiKey,
    fetchElementData,
    PLAYABLE,
  };
})();
