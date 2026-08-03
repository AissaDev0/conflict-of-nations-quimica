/* ============================================
   TerritoryManager — Graph + Pathfinding
   Manages territory ownership, adjacency,
   supply lines via BFS, and initialization.
   ============================================ */

class TerritoryManager {
    constructor(gameState) {
        this.gs = gameState;
    }

    // ── Initialize territories from JSON data ──
    initialize() {
        const data = this.gs.config.territoriesData;
        data.territories.forEach(td => {
            this.gs.territories.set(td.id, {
                id: td.id,
                name: td.name,
                continent: td.continent,
                terrain: td.terrain,
                owner: null,
                population: td.startPop,
                morale: this.gs.config.balance.morale.baseValue,
                buildings: [],     // Array of { buildingId, level }
                adjacency: td.adj,
                supplyConnected: false,
                cx: td.cx,
                cy: td.cy,
            });
        });
    }

    // ── Assign starting territories ────────────
    assignStartingTerritories(playerTerritories) {
        // playerTerritories: { playerId: [territoryId, ...] }
        for (const [playerId, territories] of Object.entries(playerTerritories)) {
            territories.forEach(tId => {
                const t = this.gs.getTerritory(tId);
                if (t) {
                    t.owner = playerId;
                    // Give starting buildings
                    t.buildings.push({ buildingId: 'city', level: 0 });
                    t.buildings.push({ buildingId: 'barracks', level: 0 });
                }
            });
        }
        this.updateAllSupplyLines();
        this.updatePlayerTerritoryCounts();
    }

    // ── Capture territory ──────────────────────
    captureTerritory(territoryId, newOwner) {
        const t = this.gs.getTerritory(territoryId);
        if (!t) return;
        const oldOwner = t.owner;
        t.owner = newOwner;
        t.morale = Math.max(0, t.morale - this.gs.config.balance.morale.conquestDrop);
        
        this.updateAllSupplyLines();
        this.updatePlayerTerritoryCounts();

        this.gs.emit('territoryCapture', { territoryId, oldOwner, newOwner });
        this.gs.notify(newOwner, 'combat', `Captured ${t.name}!`, { territoryId });
        if (oldOwner) {
            this.gs.notify(oldOwner, 'combat', `Lost ${t.name} to the enemy!`, { territoryId });
        }
    }

    // ── Get buildings in territory ─────────────
    getBuilding(territoryId, buildingId) {
        const t = this.gs.getTerritory(territoryId);
        if (!t) return null;
        return t.buildings.find(b => b.buildingId === buildingId) || null;
    }

    addBuilding(territoryId, buildingId, level = 0) {
        const t = this.gs.getTerritory(territoryId);
        if (!t) return false;
        
        const existing = t.buildings.find(b => b.buildingId === buildingId);
        if (existing) {
            existing.level = level;
        } else {
            t.buildings.push({ buildingId, level });
        }
        return true;
    }

    canBuildHere(territoryId, buildingId) {
        const t = this.gs.getTerritory(territoryId);
        if (!t) return { ok: false, reason: 'Territory not found' };

        const def = this.gs.config.buildings[buildingId];
        if (!def) return { ok: false, reason: 'Invalid building' };

        // Check terrain requirement
        if (def.requiresTerrain && t.terrain !== def.requiresTerrain) {
            return { ok: false, reason: `Requires ${def.requiresTerrain} terrain` };
        }

        // Check max per territory
        const count = t.buildings.filter(b => b.buildingId === buildingId).length;
        if (count >= def.maxPerTerritory) {
            return { ok: false, reason: `Max ${def.maxPerTerritory} per territory` };
        }

        // Check prerequisite
        if (def.prerequisite) {
            const prereq = t.buildings.find(b => b.buildingId === def.prerequisite);
            if (!prereq) {
                return { ok: false, reason: `Requires ${this.gs.config.buildings[def.prerequisite].name}` };
            }
        }

        // Check queue limit
        const queue = this.gs.getConstructionQueue(territoryId);
        if (queue.length >= this.gs.config.balance.construction.maxQueuePerTerritory) {
            return { ok: false, reason: 'Construction queue full' };
        }

        return { ok: true };
    }

    // ── Supply line check (BFS from capital) ───
    updateAllSupplyLines() {
        // For each player, BFS from their territories to verify connectivity
        const players = this.gs.getAllPlayers();
        const allTerritories = this.gs.getTerritoryList();
        
        // Reset all
        allTerritories.forEach(t => { t.supplyConnected = false; });

        players.forEach(player => {
            const owned = allTerritories.filter(t => t.owner === player.id);
            if (owned.length === 0) return;

            // Find capital (first territory or the one with highest-level city)
            const capital = owned.reduce((best, t) => {
                const city = t.buildings.find(b => b.buildingId === 'city');
                const cityLevel = city ? city.level : -1;
                const bestCity = best.buildings.find(b => b.buildingId === 'city');
                const bestLevel = bestCity ? bestCity.level : -1;
                return cityLevel > bestLevel ? t : best;
            }, owned[0]);

            // BFS from capital through owner's territories
            const visited = new Set();
            const queue = [capital.id];
            visited.add(capital.id);

            while (queue.length > 0) {
                const current = queue.shift();
                const t = this.gs.getTerritory(current);
                t.supplyConnected = true;

                t.adjacency.forEach(adjId => {
                    if (visited.has(adjId)) return;
                    const adj = this.gs.getTerritory(adjId);
                    if (adj && adj.owner === player.id) {
                        visited.add(adjId);
                        queue.push(adjId);
                    }
                });
            }
        });
    }

    // ── BFS shortest path between two territories ──
    findPath(fromId, toId, playerId) {
        const visited = new Map(); // id → parentId
        const queue = [fromId];
        visited.set(fromId, null);

        while (queue.length > 0) {
            const current = queue.shift();
            if (current === toId) {
                // Reconstruct path
                const path = [];
                let node = toId;
                while (node !== null) {
                    path.unshift(node);
                    node = visited.get(node);
                }
                return path;
            }

            const t = this.gs.getTerritory(current);
            for (const adjId of t.adjacency) {
                if (visited.has(adjId)) continue;
                const adj = this.gs.getTerritory(adjId);
                // Can move through own territory or into enemy territory (attack)
                if (adj && (adj.owner === playerId || adjId === toId)) {
                    visited.set(adjId, current);
                    queue.push(adjId);
                }
            }
        }
        return null; // No path
    }

    // ── Movement cost of a path ────────────────
    getPathCost(path) {
        let cost = 0;
        const terrainData = this.gs.config.territoriesData.terrainTypes;
        for (let i = 1; i < path.length; i++) {
            const t = this.gs.getTerritory(path[i]);
            cost += terrainData[t.terrain]?.moveCost || 1;
        }
        return cost;
    }

    // ── Check if two territories are adjacent ──
    areAdjacent(id1, id2) {
        const t = this.gs.getTerritory(id1);
        return t && t.adjacency.includes(id2);
    }

    // ── Enemy territories adjacent to player ───
    getAttackableFrom(playerId) {
        const playerTerritories = this.gs.getPlayerTerritories(playerId);
        const targets = new Set();
        playerTerritories.forEach(t => {
            t.adjacency.forEach(adjId => {
                const adj = this.gs.getTerritory(adjId);
                if (adj && adj.owner !== playerId) {
                    targets.add(adjId);
                }
            });
        });
        return [...targets].map(id => this.gs.getTerritory(id));
    }

    // ── Morale recovery per turn ───────────────
    tickMorale() {
        const balance = this.gs.config.balance.morale;
        this.gs.getTerritoryList().forEach(t => {
            if (t.owner && t.morale < balance.maxValue) {
                t.morale = Math.min(balance.maxValue, t.morale + balance.recoveryPerTurn);
            }
        });
    }

    // ── Update player territory counts ─────────
    updatePlayerTerritoryCounts() {
        Object.values(this.gs.players).forEach(p => {
            p.territoriesOwned = this.gs.getPlayerTerritories(p.id).length;
        });
    }

    // ── Check continent control bonuses ────────
    getContinentBonuses(playerId) {
        const continents = this.gs.config.territoriesData.continents;
        const territories = this.gs.config.territoriesData.territories;
        const bonuses = { gold: 0, materials: 0 };

        for (const [contId, contData] of Object.entries(continents)) {
            const contTerritories = territories.filter(t => t.continent === contId);
            const allOwned = contTerritories.every(t => {
                const state = this.gs.getTerritory(t.id);
                return state && state.owner === playerId;
            });
            if (allOwned && contTerritories.length > 0) {
                bonuses.gold += contData.bonus.gold || 0;
                bonuses.materials += contData.bonus.materials || 0;
            }
        }
        return bonuses;
    }
}
