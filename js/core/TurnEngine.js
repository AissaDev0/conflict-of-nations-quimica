/* ============================================
   TurnEngine — Main game loop processor
   Processes: resource tick → construction →
   production → AI decisions → combat → morale
   → supply check → victory check.
   ============================================ */

class TurnEngine {
    constructor(gameState, territoryManager, economyManager, constructionManager, militaryManager, combatResolver, aiPlayer) {
        this.gs = gameState;
        this.tm = territoryManager;
        this.eco = economyManager;
        this.con = constructionManager;
        this.mil = militaryManager;
        this.combat = combatResolver;
        this.ai = aiPlayer;
        this.pendingCombats = [];
    }

    // ── Initialize a new game ─────────────────
    startGame(playerStartTerritory, numAIPlayers = 2, difficulty = 'normal') {
        // Add human player
        this.gs.addPlayer('player', 'Commander', false);

        // Add AI players with color names
        const aiNames = ['Red Empire', 'Blue Federation', 'Green Alliance', 'Yellow Republic', 'Purple Dominion'];
        for (let i = 0; i < numAIPlayers; i++) {
            this.gs.addPlayer(`ai_${i}`, aiNames[i] || `AI ${i + 1}`, true, difficulty);
        }

        // Initialize territories
        this.tm.initialize();

        // Assign starting territories
        const allTerritoryIds = this.gs.config.territoriesData.territories.map(t => t.id);
        const assignments = {};

        // Player gets chosen territory
        assignments['player'] = [playerStartTerritory];

        // AI gets distributed territories
        const remaining = allTerritoryIds.filter(id => id !== playerStartTerritory);
        this.shuffleArray(remaining);

        const perAI = Math.floor(remaining.length / numAIPlayers);
        for (let i = 0; i < numAIPlayers; i++) {
            const start = i * perAI;
            const end = i === numAIPlayers - 1 ? remaining.length : start + perAI;
            assignments[`ai_${i}`] = remaining.slice(start, end);
        }

        this.tm.assignStartingTerritories(assignments);

        // Give starting armies
        for (const [playerId, territories] of Object.entries(assignments)) {
            territories.forEach((tId, idx) => {
                const army = this.gs.createArmy(playerId, tId);
                // Capital gets more troops
                const count = idx === 0 ? 5 : 2;
                for (let j = 0; j < count; j++) {
                    const unitDef = this.gs.config.units.infantry;
                    army.units.push({
                        unitType: 'infantry',
                        hp: unitDef.stats.hp,
                        maxHp: unitDef.stats.hp,
                        veteranLevel: 0,
                    });
                }
            });
        }

        this.gs.turn = 1;
        this.gs.phase = 'PLAYING';
        this.gs.emit('gameStart', { turn: 1 });
    }

    // ── Process end of player turn ────────────
    endPlayerTurn() {
        if (this.gs.phase !== 'PLAYING') return;

        const turnReport = {
            turn: this.gs.turn,
            economyReports: {},
            constructionCompleted: [],
            unitsProduced: [],
            combatResults: [],
            aiActions: [],
        };

        // 1. Economy tick for all players
        this.gs.getAllPlayers().forEach(p => {
            turnReport.economyReports[p.id] = this.eco.processPlayerTurn(p.id);
        });

        // 2. Construction progress
        turnReport.constructionCompleted = this.con.processTurn();

        // 3. Unit production progress
        turnReport.unitsProduced = this.mil.processTurn();

        // 4. AI decisions and actions
        const aiPlayers = this.gs.getAIPlayers();
        aiPlayers.forEach(aiPlayer => {
            if (!this.ai) return;
            const actions = this.ai.processTurn(aiPlayer.id);
            turnReport.aiActions.push(...actions);
        });

        // 5. Process pending combats
        turnReport.combatResults = this.resolvePendingCombats();

        // 6. Morale recovery
        this.tm.tickMorale();

        // 7. Supply line update
        this.tm.updateAllSupplyLines();

        // 8. Cleanup empty armies
        this.mil.cleanupEmptyArmies();

        // 9. Check victory/defeat
        this.checkVictoryConditions();

        // 10. Increment turn
        this.gs.turn++;
        this.gs.emit('turnEnd', turnReport);

        // 11. Autosave
        this.gs.save('autosave');

        return turnReport;
    }

    // ── Queue a combat ────────────────────────
    queueCombat(attackerArmyId, defenderTerritoryId) {
        this.pendingCombats.push({ attackerArmyId, defenderTerritoryId });
    }

    // ── Resolve all pending combats ───────────
    resolvePendingCombats() {
        const results = [];

        for (const { attackerArmyId, defenderTerritoryId } of this.pendingCombats) {
            const attackerArmy = this.gs.getArmy(attackerArmyId);
            if (!attackerArmy || attackerArmy.units.length === 0) continue;

            const territory = this.gs.getTerritory(defenderTerritoryId);
            if (!territory) continue;

            // Find defender army
            const defenderArmies = this.gs.getArmiesInTerritory(defenderTerritoryId)
                .filter(a => a.owner === territory.owner);
            const defenderArmy = defenderArmies[0] || null;

            // Resolve
            const result = this.combat.resolve(attackerArmy, defenderArmy, territory);
            this.combat.applyResult(result, attackerArmy, defenderArmy?.id);

            // Territory capture
            if (result.attackerWins) {
                this.tm.captureTerritory(defenderTerritoryId, attackerArmy.owner);
            }

            results.push(result);

            // Notifications
            this.gs.notify(attackerArmy.owner, 'combat',
                result.attackerWins
                    ? `⚔️ Victory at ${territory.name}! (-${result.attackerLosses} units)`
                    : `💀 Defeated at ${territory.name}! Army lost.`,
                { result }
            );
        }

        this.pendingCombats = [];
        return results;
    }

    // ── Player attacks a territory ────────────
    playerAttack(armyId, targetTerritoryId) {
        const army = this.gs.getArmy(armyId);
        if (!army || army.owner !== 'player') return { ok: false, reason: 'Invalid army' };
        if (army.units.length === 0) return { ok: false, reason: 'No units in army' };

        const from = this.gs.getTerritory(army.territoryId);
        const target = this.gs.getTerritory(targetTerritoryId);
        if (!from || !target) return { ok: false, reason: 'Invalid territory' };

        if (!from.adjacency.includes(targetTerritoryId)) {
            return { ok: false, reason: 'Not adjacent' };
        }

        if (target.owner === 'player') {
            return { ok: false, reason: 'Cannot attack own territory' };
        }

        // Find defender army
        const defenderArmies = this.gs.getArmiesInTerritory(targetTerritoryId)
            .filter(a => a.owner === target.owner);
        const defenderArmy = defenderArmies[0] || null;

        // Resolve combat immediately
        const result = this.combat.resolve(army, defenderArmy, target);
        this.combat.applyResult(result, army, defenderArmy?.id);

        if (result.attackerWins) {
            this.tm.captureTerritory(targetTerritoryId, army.owner);
        }

        this.gs.combatLog.push({ turn: this.gs.turn, ...result });

        return { ok: true, result };
    }

    // ── Victory conditions ────────────────────
    checkVictoryConditions() {
        const balance = this.gs.config.balance.victory;
        const allTerritories = this.gs.getTerritoryList().length;
        const players = this.gs.getAllPlayers();

        for (const player of players) {
            const owned = this.gs.getPlayerTerritories(player.id).length;

            // Domination victory
            if (owned / allTerritories >= balance.conquestPercent) {
                this.gs.phase = 'GAME_OVER';
                this.gs.emit('victory', { winner: player.id, type: 'domination' });
                return;
            }

            // Eliminated
            if (owned === 0 && player.alive) {
                player.alive = false;
                this.gs.emit('playerEliminated', { playerId: player.id });
                if (!player.isAI) {
                    this.gs.phase = 'GAME_OVER';
                    this.gs.emit('defeat', { playerId: player.id });
                    return;
                }
            }
        }

        // Turn limit
        if (this.gs.turn >= balance.maxTurns) {
            const winner = players.reduce((best, p) =>
                this.gs.getPlayerTerritories(p.id).length > this.gs.getPlayerTerritories(best.id).length ? p : best
            , players[0]);
            this.gs.phase = 'GAME_OVER';
            this.gs.emit('victory', { winner: winner.id, type: 'turnLimit' });
        }
    }

    // ── Utility ───────────────────────────────
    shuffleArray(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
    }
}
