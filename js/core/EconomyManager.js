/* ============================================
   EconomyManager — Per-turn resource calc
   Gold from cities/trade, materials from
   factories, population growth, unit upkeep.
   ============================================ */

class EconomyManager {
    constructor(gameState) {
        this.gs = gameState;
    }

    // ── Process one turn of economy for a player ──
    processPlayerTurn(playerId) {
        const player = this.gs.getPlayer(playerId);
        if (!player || !player.alive) return null;

        const balance = this.gs.config.balance;
        const buildings = this.gs.config.buildings;
        const territories = this.gs.getPlayerTerritories(playerId);

        const report = {
            goldIncome: 0,
            materialsIncome: 0,
            populationGrowth: 0,
            upkeepCost: 0,
            tradeIncome: 0,
            continentBonus: { gold: 0, materials: 0 },
            netGold: 0,
            netMaterials: 0,
        };

        // ── Territory base income ─────────────
        report.goldIncome += territories.length * balance.incomeBase.goldPerTerritory;

        // ── Building production ───────────────
        territories.forEach(t => {
            t.buildings.forEach(b => {
                const def = buildings[b.buildingId];
                if (!def || !def.levels[b.level]) return;
                const levelData = def.levels[b.level];

                // Morale factor (low morale = reduced production)
                const moraleFactor = Math.max(0.3, t.morale / 100);

                // Supply factor (disconnected = 50% production)
                const supplyFactor = t.supplyConnected ? 1.0 : 0.5;

                const factor = moraleFactor * supplyFactor;

                if (levelData.production) {
                    if (levelData.production.gold) {
                        report.goldIncome += Math.round(levelData.production.gold * factor);
                    }
                    if (levelData.production.materials) {
                        report.materialsIncome += Math.round(levelData.production.materials * factor);
                    }
                    if (levelData.production.population) {
                        // Population only grows if morale > threshold
                        if (t.morale >= balance.incomeBase.populationMinMorale) {
                            report.populationGrowth += Math.round(levelData.production.population * factor);
                        }
                    }
                }

                // Trade income from ports
                if (levelData.tradeIncome) {
                    report.tradeIncome += Math.round(levelData.tradeIncome * factor);
                }
            });
        });

        // ── Continent bonuses ─────────────────
        // Uses TerritoryManager (accessed through game state territories, computed here)
        const continents = this.gs.config.territoriesData.continents;
        const allTerritoryDefs = this.gs.config.territoriesData.territories;
        for (const [contId, contData] of Object.entries(continents)) {
            const contTerritories = allTerritoryDefs.filter(td => td.continent === contId);
            const allOwned = contTerritories.every(td => {
                const state = this.gs.getTerritory(td.id);
                return state && state.owner === playerId;
            });
            if (allOwned && contTerritories.length > 0) {
                report.continentBonus.gold += contData.bonus.gold || 0;
                report.continentBonus.materials += contData.bonus.materials || 0;
            }
        }
        report.goldIncome += report.continentBonus.gold;
        report.materialsIncome += report.continentBonus.materials;
        report.goldIncome += report.tradeIncome;

        // ── Unit upkeep ───────────────────────
        const armies = this.gs.getPlayerArmies(playerId);
        armies.forEach(army => {
            army.units.forEach(unit => {
                const unitDef = this.gs.config.units[unit.unitType];
                if (unitDef) {
                    report.upkeepCost += unitDef.upkeep;
                }
            });
        });

        // ── Apply to player ───────────────────
        report.netGold = report.goldIncome - report.upkeepCost;
        report.netMaterials = report.materialsIncome;

        player.gold += report.netGold;
        player.materials += report.netMaterials;
        player.population += report.populationGrowth;
        player.totalPopulation += report.populationGrowth;

        // ── Bankruptcy effects ────────────────
        if (player.gold < 0) {
            player.gold = 0;
            // Morale penalty for all territories
            territories.forEach(t => {
                t.morale = Math.max(0, t.morale - balance.upkeepRules.moraleDropPerTurnBroke);
            });
            // Chance of desertion
            armies.forEach(army => {
                army.units = army.units.filter(u => {
                    if (Math.random() < balance.upkeepRules.deserterChanceWhenBroke) {
                        return false; // Deserted
                    }
                    return true;
                });
            });
            this.gs.notify(playerId, 'economy', '⚠️ Treasury empty! Troops are deserting!');
        }

        return report;
    }

    // ── Check if player can afford something ──
    canAfford(playerId, cost) {
        const player = this.gs.getPlayer(playerId);
        if (!player) return false;
        if (cost.gold && player.gold < cost.gold) return false;
        if (cost.materials && player.materials < cost.materials) return false;
        if (cost.population && player.population < cost.population) return false;
        return true;
    }

    // ── Spend resources ───────────────────────
    spend(playerId, cost) {
        const player = this.gs.getPlayer(playerId);
        if (!player) return false;
        if (!this.canAfford(playerId, cost)) return false;
        if (cost.gold) player.gold -= cost.gold;
        if (cost.materials) player.materials -= cost.materials;
        if (cost.population) player.population -= cost.population;
        return true;
    }

    // ── Refund (partial) ──────────────────────
    refund(playerId, cost, percent = 0.5) {
        const player = this.gs.getPlayer(playerId);
        if (!player) return;
        if (cost.gold) player.gold += Math.round(cost.gold * percent);
        if (cost.materials) player.materials += Math.round(cost.materials * percent);
    }

    // ── Get income preview for UI ─────────────
    getIncomePreview(playerId) {
        // Run a dry calculation without modifying state
        const player = this.gs.getPlayer(playerId);
        if (!player) return null;

        const savedGold = player.gold;
        const savedMats = player.materials;
        const savedPop = player.population;

        const report = this.processPlayerTurn(playerId);

        // Restore
        player.gold = savedGold;
        player.materials = savedMats;
        player.population = savedPop;

        return report;
    }
}
