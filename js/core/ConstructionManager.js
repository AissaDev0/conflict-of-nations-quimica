/* ============================================
   ConstructionManager — Building queues
   Per-territory queues, prerequisites,
   time tracking, completion events.
   ============================================ */

class ConstructionManager {
    constructor(gameState, territoryManager, economyManager) {
        this.gs = gameState;
        this.tm = territoryManager;
        this.eco = economyManager;
    }

    // ── Start a construction ──────────────────
    startBuilding(playerId, territoryId, buildingId) {
        const t = this.gs.getTerritory(territoryId);
        if (!t || t.owner !== playerId) {
            return { ok: false, reason: 'Not your territory' };
        }

        // Check if we can build here
        const canBuild = this.tm.canBuildHere(territoryId, buildingId);
        if (!canBuild.ok) return canBuild;

        // Determine target level
        const existing = t.buildings.find(b => b.buildingId === buildingId);
        const targetLevel = existing ? existing.level + 1 : 0;
        const def = this.gs.config.buildings[buildingId];

        if (targetLevel >= def.maxLevel) {
            return { ok: false, reason: 'Already max level' };
        }

        const levelDef = def.levels[targetLevel];
        if (!levelDef) {
            return { ok: false, reason: 'Invalid level' };
        }

        // Check cost
        if (!this.eco.canAfford(playerId, levelDef.cost)) {
            return { ok: false, reason: `Not enough resources (${levelDef.cost.gold}G, ${levelDef.cost.materials}M)` };
        }

        // Spend
        this.eco.spend(playerId, levelDef.cost);

        // Add to queue
        this.gs.addConstruction(territoryId, buildingId, targetLevel);

        this.gs.notify(playerId, 'construction',
            `Started building ${def.name} Lv.${targetLevel + 1} in ${t.name} (${levelDef.buildTime} turns)`,
            { territoryId, buildingId, level: targetLevel }
        );

        return { ok: true, turnsLeft: levelDef.buildTime };
    }

    // ── Cancel a construction ─────────────────
    cancelBuilding(playerId, territoryId, buildIndex) {
        const queue = this.gs.getConstructionQueue(territoryId);
        if (buildIndex < 0 || buildIndex >= queue.length) return false;

        const item = queue[buildIndex];
        const def = this.gs.config.buildings[item.buildingId];
        const levelDef = def.levels[item.level];

        // Partial refund
        this.eco.refund(playerId, levelDef.cost, this.gs.config.balance.construction.cancelRefundPercent);

        queue.splice(buildIndex, 1);
        return true;
    }

    // ── Process construction ticks for all territories ──
    processTurn() {
        const completed = [];

        for (const [territoryId, queue] of this.gs.constructionQueues.entries()) {
            const t = this.gs.getTerritory(territoryId);
            if (!t || !t.owner) continue;

            // Process first item in queue (only one at a time progresses)
            if (queue.length > 0) {
                const item = queue[0];
                item.turnsLeft--;

                if (item.turnsLeft <= 0) {
                    // Complete!
                    this.completeBuilding(territoryId, item);
                    queue.shift();
                    completed.push({ territoryId, ...item });
                }
            }
        }

        return completed;
    }

    // ── Complete a building ────────────────────
    completeBuilding(territoryId, queueItem) {
        const t = this.gs.getTerritory(territoryId);
        if (!t) return;

        const existing = t.buildings.find(b => b.buildingId === queueItem.buildingId);
        if (existing) {
            existing.level = queueItem.level;
        } else {
            t.buildings.push({ buildingId: queueItem.buildingId, level: queueItem.level });
        }

        const def = this.gs.config.buildings[queueItem.buildingId];
        this.gs.notify(t.owner, 'construction',
            `✅ ${def.name} Lv.${queueItem.level + 1} completed in ${t.name}!`,
            { territoryId, buildingId: queueItem.buildingId, level: queueItem.level }
        );
        this.gs.emit('buildingComplete', { territoryId, buildingId: queueItem.buildingId, level: queueItem.level });
    }

    // ── Get what can be built in a territory ──
    getAvailableBuildings(playerId, territoryId) {
        const t = this.gs.getTerritory(territoryId);
        if (!t || t.owner !== playerId) return [];

        const result = [];
        for (const [bId, def] of Object.entries(this.gs.config.buildings)) {
            const existing = t.buildings.find(b => b.buildingId === bId);
            const currentLevel = existing ? existing.level : -1;
            const nextLevel = currentLevel + 1;

            if (nextLevel >= def.maxLevel) continue;

            const check = this.tm.canBuildHere(territoryId, bId);
            if (!check.ok && !existing) continue; // Can't build new, but upgrading existing is different

            const levelDef = def.levels[nextLevel];
            if (!levelDef) continue;

            result.push({
                buildingId: bId,
                name: def.name,
                icon: def.icon,
                currentLevel,
                nextLevel,
                cost: levelDef.cost,
                buildTime: levelDef.buildTime,
                canAfford: this.eco.canAfford(playerId, levelDef.cost),
                canBuild: check.ok || (existing && nextLevel < def.maxLevel),
                reason: check.reason,
            });
        }
        return result;
    }
}
