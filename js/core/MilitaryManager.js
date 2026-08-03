/* ============================================
   MilitaryManager — Army management
   Unit production, army stacks, movement,
   available units by barracks level.
   ============================================ */

class MilitaryManager {
    constructor(gameState, economyManager) {
        this.gs = gameState;
        this.eco = economyManager;
    }

    // ── Get trainable units in a territory ─────
    getTrainableUnits(playerId, territoryId) {
        const t = this.gs.getTerritory(territoryId);
        if (!t || t.owner !== playerId) return [];

        // Find barracks and airfield
        const barracks = t.buildings.find(b => b.buildingId === 'barracks');
        const airfield = t.buildings.find(b => b.buildingId === 'airfield');

        const availableTypes = new Set();
        if (barracks) {
            const def = this.gs.config.buildings.barracks;
            const levelData = def.levels[barracks.level];
            if (levelData && levelData.unlocksUnits) {
                levelData.unlocksUnits.forEach(u => availableTypes.add(u));
            }
        }
        if (airfield) {
            const def = this.gs.config.buildings.airfield;
            const levelData = def.levels[airfield.level];
            if (levelData && levelData.unlocksUnits) {
                levelData.unlocksUnits.forEach(u => availableTypes.add(u));
            }
        }

        const result = [];
        for (const unitType of availableTypes) {
            const unitDef = this.gs.config.units[unitType];
            if (!unitDef) continue;

            // Check production queue limit
            const queue = this.gs.getProductionQueue(territoryId);
            const maxQueue = this.gs.config.balance.military.maxProductionQueuePerBarracks;
            const queueFull = queue.length >= maxQueue;

            result.push({
                unitType: unitDef.id,
                name: unitDef.name,
                icon: unitDef.icon,
                cost: unitDef.cost,
                buildTime: unitDef.buildTime,
                stats: unitDef.stats,
                upkeep: unitDef.upkeep,
                canAfford: this.eco.canAfford(playerId, unitDef.cost),
                queueFull,
            });
        }
        return result;
    }

    // ── Queue a unit for production ────────────
    trainUnit(playerId, territoryId, unitType) {
        const t = this.gs.getTerritory(territoryId);
        if (!t || t.owner !== playerId) {
            return { ok: false, reason: 'Not your territory' };
        }

        const unitDef = this.gs.config.units[unitType];
        if (!unitDef) return { ok: false, reason: 'Invalid unit type' };

        // Check queue limit
        const queue = this.gs.getProductionQueue(territoryId);
        if (queue.length >= this.gs.config.balance.military.maxProductionQueuePerBarracks) {
            return { ok: false, reason: 'Production queue full' };
        }

        // Check cost
        if (!this.eco.canAfford(playerId, unitDef.cost)) {
            return { ok: false, reason: 'Not enough resources' };
        }

        // Spend
        this.eco.spend(playerId, unitDef.cost);

        // Add to queue
        this.gs.addProduction(territoryId, unitType);

        return { ok: true, turnsLeft: unitDef.buildTime };
    }

    // ── Process production ticks ───────────────
    processTurn() {
        const produced = [];

        for (const [territoryId, queue] of this.gs.productionQueues.entries()) {
            const t = this.gs.getTerritory(territoryId);
            if (!t || !t.owner) continue;

            // Process first item in queue
            if (queue.length > 0) {
                // Check barracks build speed bonus
                const barracks = t.buildings.find(b => b.buildingId === 'barracks');
                let speedBonus = 1.0;
                if (barracks) {
                    const def = this.gs.config.buildings.barracks;
                    const levelData = def.levels[barracks.level];
                    speedBonus = levelData?.buildSpeedBonus || 1.0;
                }

                const item = queue[0];
                item.turnsLeft -= (1 / speedBonus); // Faster with upgraded barracks

                if (item.turnsLeft <= 0) {
                    // Unit complete! Add to territory army
                    this.completeUnit(territoryId, t.owner, item.unitType);
                    queue.shift();
                    produced.push({ territoryId, unitType: item.unitType });
                }
            }
        }

        return produced;
    }

    // ── Complete a unit ────────────────────────
    completeUnit(territoryId, owner, unitType) {
        const unitDef = this.gs.config.units[unitType];
        
        // Find or create army in this territory
        let army = this.gs.getArmiesInTerritory(territoryId).find(a => a.owner === owner);
        if (!army) {
            army = this.gs.createArmy(owner, territoryId);
        }

        // Check stack limit
        if (army.units.length >= this.gs.config.balance.military.maxArmyStackSize) {
            this.gs.notify(owner, 'production', `⚠️ Army in ${this.gs.getTerritory(territoryId).name} is full!`);
            return;
        }

        // Add unit
        army.units.push({
            unitType,
            hp: unitDef.stats.hp,
            maxHp: unitDef.stats.hp,
            veteranLevel: 0,
        });

        const t = this.gs.getTerritory(territoryId);
        this.gs.notify(owner, 'production',
            `${unitDef.icon} ${unitDef.name} trained in ${t.name}!`,
            { territoryId, unitType }
        );
        this.gs.emit('unitTrained', { territoryId, unitType, owner });
    }

    // ── Move army to adjacent territory ────────
    moveArmy(armyId, targetTerritoryId) {
        const army = this.gs.getArmy(armyId);
        if (!army) return { ok: false, reason: 'Army not found' };

        const from = this.gs.getTerritory(army.territoryId);
        const to = this.gs.getTerritory(targetTerritoryId);
        if (!from || !to) return { ok: false, reason: 'Invalid territory' };

        // Check adjacency
        if (!from.adjacency.includes(targetTerritoryId)) {
            return { ok: false, reason: 'Not adjacent' };
        }

        // Check if it's an attack
        if (to.owner && to.owner !== army.owner) {
            return { ok: false, reason: 'enemy_territory', isAttack: true, targetOwner: to.owner };
        }

        // Movement cost
        const terrain = this.gs.config.territoriesData.terrainTypes[to.terrain];
        const moveCost = terrain?.moveCost || 1;

        // Get army speed (slowest unit)
        const slowest = this.getArmySpeed(army);
        if (slowest < moveCost) {
            return { ok: false, reason: 'Insufficient movement points' };
        }

        // Move
        army.territoryId = targetTerritoryId;
        army.state = 'idle';

        // Merge with existing friendly army if present
        this.mergeArmiesInTerritory(targetTerritoryId, army.owner);

        return { ok: true };
    }

    // ── Get army speed (slowest unit dictates) ─
    getArmySpeed(army) {
        if (army.units.length === 0) return 0;
        return Math.min(...army.units.map(u => {
            const def = this.gs.config.units[u.unitType];
            return def ? def.stats.speed : 1;
        }));
    }

    // ── Merge armies ──────────────────────────
    mergeArmiesInTerritory(territoryId, owner) {
        const armies = this.gs.getArmiesInTerritory(territoryId)
            .filter(a => a.owner === owner);
        
        if (armies.length <= 1) return;

        const maxStack = this.gs.config.balance.military.maxArmyStackSize;
        const primary = armies[0];

        for (let i = 1; i < armies.length; i++) {
            const secondary = armies[i];
            for (const unit of secondary.units) {
                if (primary.units.length < maxStack) {
                    primary.units.push(unit);
                }
            }
            this.gs.removeArmy(secondary.id);
        }
    }

    // ── Get total military strength ───────────
    getArmyStrength(army) {
        if (!army) return 0;
        return army.units.reduce((sum, u) => {
            const def = this.gs.config.units[u.unitType];
            return sum + (def ? def.stats.attack + def.stats.defense : 0);
        }, 0);
    }

    getPlayerMilitaryStrength(playerId) {
        const armies = this.gs.getPlayerArmies(playerId);
        return armies.reduce((sum, a) => sum + this.getArmyStrength(a), 0);
    }

    // ── Remove empty armies ───────────────────
    cleanupEmptyArmies() {
        for (const [id, army] of this.gs.armies.entries()) {
            if (army.units.length === 0) {
                this.gs.armies.delete(id);
            }
        }
    }
}
