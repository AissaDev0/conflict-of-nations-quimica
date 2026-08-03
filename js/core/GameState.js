/* ============================================
   GameState — Central state manager
   Pure data, zero Phaser dependencies.
   Serializable to JSON for save/load.
   ============================================ */

class GameState {
    constructor() {
        this.turn = 0;
        this.phase = 'SETUP'; // SETUP | PLAYING | GAME_OVER
        this.players = {};
        this.territories = new Map();
        this.armies = new Map();
        this.constructionQueues = new Map(); // territoryId → BuildQueue[]
        this.productionQueues = new Map();   // territoryId → UnitQueue[]
        this.combatLog = [];
        this.notifications = [];
        this.selectedPlayer = 'player';
        this.config = { units: {}, buildings: {}, balance: {} };
        this.eventListeners = {};
    }

    // ── Data Loading ──────────────────────────
    async loadConfigs() {
        const [units, buildings, territories, balance] = await Promise.all([
            fetch('data/units.json').then(r => r.json()),
            fetch('data/buildings.json').then(r => r.json()),
            fetch('data/territories.json').then(r => r.json()),
            fetch('data/balance.json').then(r => r.json()),
        ]);
        this.config.units = units;
        this.config.buildings = buildings;
        this.config.territoriesData = territories;
        this.config.balance = balance;
        return this;
    }

    // ── Player Management ─────────────────────
    addPlayer(id, name, isAI = false, difficulty = 'normal') {
        const start = this.config.balance.startingResources;
        this.players[id] = {
            id,
            name,
            isAI,
            difficulty,
            gold: start.gold,
            materials: start.materials,
            population: start.population,
            totalPopulation: start.population,
            alive: true,
            territoriesOwned: 0,
            unitsLost: 0,
            unitsKilled: 0,
        };
    }

    getPlayer(id) { return this.players[id]; }
    getHumanPlayer() { return Object.values(this.players).find(p => !p.isAI); }
    getAIPlayers() { return Object.values(this.players).filter(p => p.isAI && p.alive); }
    getAllPlayers() { return Object.values(this.players).filter(p => p.alive); }

    // ── Territory Access ──────────────────────
    getTerritory(id) { return this.territories.get(id); }
    getTerritoryList() { return [...this.territories.values()]; }

    getPlayerTerritories(playerId) {
        return this.getTerritoryList().filter(t => t.owner === playerId);
    }

    getAdjacentTerritories(territoryId) {
        const t = this.getTerritory(territoryId);
        if (!t) return [];
        return t.adjacency.map(id => this.getTerritory(id)).filter(Boolean);
    }

    // ── Army Access ───────────────────────────
    getArmy(id) { return this.armies.get(id); }

    getArmiesInTerritory(territoryId) {
        return [...this.armies.values()].filter(a => a.territoryId === territoryId);
    }

    getPlayerArmies(playerId) {
        return [...this.armies.values()].filter(a => a.owner === playerId);
    }

    createArmy(owner, territoryId, units = []) {
        const id = `army_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const army = {
            id,
            owner,
            territoryId,
            units, // Array of { unitType, hp, maxHp, ... }
            movesLeft: 0,
            state: 'idle', // idle | moving | fighting
            target: null,
        };
        this.armies.set(id, army);
        return army;
    }

    removeArmy(id) {
        this.armies.delete(id);
    }

    // ── Construction Queue ────────────────────
    getConstructionQueue(territoryId) {
        return this.constructionQueues.get(territoryId) || [];
    }

    addConstruction(territoryId, buildingId, level) {
        if (!this.constructionQueues.has(territoryId)) {
            this.constructionQueues.set(territoryId, []);
        }
        const queue = this.constructionQueues.get(territoryId);
        const buildingDef = this.config.buildings[buildingId];
        const levelDef = buildingDef.levels[level];
        
        queue.push({
            id: `build_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            buildingId,
            level,
            turnsLeft: levelDef.buildTime || levelDef.cost?.time || 2,
            totalTurns: levelDef.buildTime || levelDef.cost?.time || 2,
        });
        return true;
    }

    // ── Production Queue ──────────────────────
    getProductionQueue(territoryId) {
        return this.productionQueues.get(territoryId) || [];
    }

    addProduction(territoryId, unitType) {
        if (!this.productionQueues.has(territoryId)) {
            this.productionQueues.set(territoryId, []);
        }
        const queue = this.productionQueues.get(territoryId);
        const unitDef = this.config.units[unitType];

        queue.push({
            id: `prod_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            unitType,
            turnsLeft: unitDef.buildTime,
            totalTurns: unitDef.buildTime,
        });
        return true;
    }

    // ── Notifications ─────────────────────────
    notify(playerId, type, message, data = {}) {
        this.notifications.push({
            turn: this.turn,
            playerId,
            type, // 'combat', 'construction', 'production', 'economy', 'diplomacy'
            message,
            data,
            read: false,
        });
    }

    getUnreadNotifications(playerId) {
        return this.notifications.filter(n => n.playerId === playerId && !n.read);
    }

    // ── Events ────────────────────────────────
    on(event, callback) {
        if (!this.eventListeners[event]) this.eventListeners[event] = [];
        this.eventListeners[event].push(callback);
    }

    emit(event, data) {
        (this.eventListeners[event] || []).forEach(cb => cb(data));
    }

    // ── Serialization ─────────────────────────
    serialize() {
        return JSON.stringify({
            turn: this.turn,
            phase: this.phase,
            players: this.players,
            territories: [...this.territories.entries()],
            armies: [...this.armies.entries()],
            constructionQueues: [...this.constructionQueues.entries()],
            productionQueues: [...this.productionQueues.entries()],
            notifications: this.notifications,
        });
    }

    deserialize(json) {
        const data = JSON.parse(json);
        this.turn = data.turn;
        this.phase = data.phase;
        this.players = data.players;
        this.territories = new Map(data.territories);
        this.armies = new Map(data.armies);
        this.constructionQueues = new Map(data.constructionQueues);
        this.productionQueues = new Map(data.productionQueues);
        this.notifications = data.notifications || [];
    }

    save(slot = 'autosave') {
        try {
            localStorage.setItem(`conations_${slot}`, this.serialize());
            return true;
        } catch (e) {
            console.error('Save failed:', e);
            return false;
        }
    }

    load(slot = 'autosave') {
        try {
            const data = localStorage.getItem(`conations_${slot}`);
            if (!data) return false;
            this.deserialize(data);
            return true;
        } catch (e) {
            console.error('Load failed:', e);
            return false;
        }
    }
}
