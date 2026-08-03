/* ============================================
   Chemical Reactions — Armor Crafting Recipes
   ============================================ */

const Reactions = (() => {

    // ── Armor Types mapped to sprite ranges ────
    const ARMOR_TYPES = {
        iron: {
            id: 'iron',
            name: 'Iron Armor',
            description: 'Balanced protection. Standard issue.',
            color: 0x44aa44,
            colorHex: '#44aa44',
            spriteOffset: 0,      // Frames 0–23 (green)
            recipe: null,         // Unlocked by default
            unlocked: true,
            stats: { hpMult: 1.0, atkMult: 1.0, defMult: 1.2, spdMult: 1.0 }
        },
        carbon: {
            id: 'carbon',
            name: 'Carbon Fiber',
            description: 'Lightweight. Fast movement.',
            color: 0x886644,
            colorHex: '#886644',
            spriteOffset: 24,     // Frames 24–47 (brown)
            recipe: ['C', 'O'],   // Carbon + Oxygen → Carbon Fiber
            unlocked: false,
            stats: { hpMult: 0.8, atkMult: 1.1, defMult: 0.9, spdMult: 1.5 }
        },
        gold: {
            id: 'gold',
            name: 'Gold Plate',
            description: 'Elite. Superior in every way.',
            color: 0xddaa00,
            colorHex: '#ddaa00',
            spriteOffset: 48,     // Frames 48–71 (yellow)
            recipe: ['Au', 'Fe'], // Gold + Iron → Gold Plate
            unlocked: false,
            stats: { hpMult: 1.5, atkMult: 1.4, defMult: 1.5, spdMult: 0.8 }
        },
        crystal: {
            id: 'crystal',
            name: 'Crystal Armor',
            description: 'Salt crystal. Extremely tanky.',
            color: 0x44cccc,
            colorHex: '#44cccc',
            spriteOffset: 72,     // Frames 72–95 (cyan)
            recipe: ['Na', 'Cl'], // Sodium + Chlorine → NaCl Crystal
            unlocked: false,
            stats: { hpMult: 2.0, atkMult: 0.7, defMult: 1.8, spdMult: 0.6 }
        }
    };

    // ── Base soldier stats ─────────────────────
    const BASE_STATS = {
        hp: 100,
        attack: 15,
        defense: 8,
        speed: 80,
        cost: 20
    };

    // ── Get soldier stats for an armor type ────
    function getSoldierStats(armorId) {
        const armor = ARMOR_TYPES[armorId];
        if (!armor) return null;
        return {
            hp:      Math.round(BASE_STATS.hp * armor.stats.hpMult),
            maxHp:   Math.round(BASE_STATS.hp * armor.stats.hpMult),
            attack:  Math.round(BASE_STATS.attack * armor.stats.atkMult),
            defense: Math.round(BASE_STATS.defense * armor.stats.defMult),
            speed:   Math.round(BASE_STATS.speed * armor.stats.spdMult),
            cost:    Math.round(BASE_STATS.cost * (armor.stats.hpMult + armor.stats.atkMult) / 2),
            armorId: armorId,
            armorName: armor.name,
            color: armor.color,
        };
    }

    // ── Craft armor (check recipe) ─────────────
    function craftArmor(armorId, availableElements) {
        const armor = ARMOR_TYPES[armorId];
        if (!armor || !armor.recipe) return false;
        if (armor.unlocked) return true;

        // Check if player has the required elements
        const hasAll = armor.recipe.every(el => availableElements.includes(el));
        if (hasAll) {
            armor.unlocked = true;
            return true;
        }
        return false;
    }

    function getUnlockedArmors() {
        return Object.values(ARMOR_TYPES).filter(a => a.unlocked);
    }

    function getAllArmors() {
        return Object.values(ARMOR_TYPES);
    }

    function resetUnlocks() {
        Object.values(ARMOR_TYPES).forEach(a => {
            a.unlocked = a.recipe === null;
        });
    }

    return {
        ARMOR_TYPES,
        BASE_STATS,
        getSoldierStats,
        craftArmor,
        getUnlockedArmors,
        getAllArmors,
        resetUnlocks
    };
})();
