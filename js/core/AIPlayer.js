/* ============================================
   AIPlayer — Strategic AI
   Evaluates threats, decides construction,
   unit production, and attacks. Difficulty
   affects aggression and decision quality.
   ============================================ */

class AIPlayer {
    constructor(gameState, territoryManager, economyManager, constructionManager, militaryManager, combatResolver) {
        this.gs = gameState;
        this.tm = territoryManager;
        this.eco = economyManager;
        this.con = constructionManager;
        this.mil = militaryManager;
        this.combat = combatResolver;
    }

    // ── Process one AI turn ───────────────────
    processTurn(playerId) {
        const player = this.gs.getPlayer(playerId);
        if (!player || !player.alive) return [];

        const actions = [];
        const difficulty = player.difficulty || 'normal';
        const aiConfig = this.gs.config.balance.ai;
        const aggression = aiConfig.aggressionByDifficulty[difficulty] || 0.5;

        // 1. Economy decisions — build infrastructure
        const ecoActions = this.decideConstruction(playerId, difficulty);
        actions.push(...ecoActions);

        // 2. Military decisions — train units
        const milActions = this.decideProduction(playerId, difficulty);
        actions.push(...milActions);

        // 3. Movement and attack decisions
        const attackActions = this.decideAttacks(playerId, aggression);
        actions.push(...attackActions);

        return actions;
    }

    // ── Construction Decisions ─────────────────
    decideConstruction(playerId, difficulty) {
        const actions = [];
        const territories = this.gs.getPlayerTerritories(playerId);
        const player = this.gs.getPlayer(playerId);

        // Priority: cities first, then factories, then barracks
        for (const t of territories) {
            const available = this.con.getAvailableBuildings(playerId, t.id);
            if (available.length === 0) continue;

            // Prioritize by what's needed
            let priority = null;

            // Need more gold? Build city
            if (player.gold < 100) {
                priority = available.find(b => b.buildingId === 'city' && b.canBuild && b.canAfford);
            }

            // Need more materials? Build factory
            if (!priority && player.materials < 50) {
                priority = available.find(b => b.buildingId === 'factory' && b.canBuild && b.canAfford);
            }

            // Need military? Build barracks
            const hasBarracks = t.buildings.find(b => b.buildingId === 'barracks');
            if (!priority && !hasBarracks) {
                priority = available.find(b => b.buildingId === 'barracks' && b.canBuild && b.canAfford);
            }

            // Border territory? Build fortress
            const isBorder = t.adjacency.some(adjId => {
                const adj = this.gs.getTerritory(adjId);
                return adj && adj.owner !== playerId;
            });
            if (!priority && isBorder && difficulty !== 'easy') {
                priority = available.find(b => b.buildingId === 'fortress' && b.canBuild && b.canAfford);
            }

            // Any available upgrade
            if (!priority) {
                priority = available.find(b => b.canBuild && b.canAfford);
            }

            if (priority) {
                const result = this.con.startBuilding(playerId, t.id, priority.buildingId);
                if (result.ok) {
                    actions.push({ type: 'build', territory: t.id, building: priority.buildingId });
                }
            }
        }
        return actions;
    }

    // ── Production Decisions ──────────────────
    decideProduction(playerId, difficulty) {
        const actions = [];
        const territories = this.gs.getPlayerTerritories(playerId);
        
        // Find territories with barracks
        const producers = territories.filter(t =>
            t.buildings.some(b => b.buildingId === 'barracks')
        );

        for (const t of producers) {
            const trainable = this.mil.getTrainableUnits(playerId, t.id);
            if (trainable.length === 0) continue;

            // Decide what to build based on difficulty
            let unitChoice = null;

            if (difficulty === 'easy') {
                // Easy: only infantry
                unitChoice = trainable.find(u => u.unitType === 'infantry' && !u.queueFull && u.canAfford);
            } else if (difficulty === 'normal') {
                // Normal: mix of infantry and tanks
                const options = trainable.filter(u => !u.queueFull && u.canAfford);
                unitChoice = options[Math.floor(Math.random() * options.length)];
            } else {
                // Hard/Brutal: smart composition
                const existing = this.gs.getPlayerArmies(playerId)
                    .flatMap(a => a.units)
                    .reduce((counts, u) => {
                        counts[u.unitType] = (counts[u.unitType] || 0) + 1;
                        return counts;
                    }, {});

                // Build what we have least of
                const options = trainable.filter(u => !u.queueFull && u.canAfford);
                if (options.length > 0) {
                    unitChoice = options.reduce((best, u) => {
                        const count = existing[u.unitType] || 0;
                        const bestCount = existing[best.unitType] || 0;
                        return count < bestCount ? u : best;
                    }, options[0]);
                }
            }

            if (unitChoice) {
                const result = this.mil.trainUnit(playerId, t.id, unitChoice.unitType);
                if (result.ok) {
                    actions.push({ type: 'train', territory: t.id, unit: unitChoice.unitType });
                }
            }
        }
        return actions;
    }

    // ── Attack Decisions ──────────────────────
    decideAttacks(playerId, aggression) {
        const actions = [];
        const armies = this.gs.getPlayerArmies(playerId);

        for (const army of armies) {
            if (army.units.length < 3) continue; // Don't attack with tiny armies

            const t = this.gs.getTerritory(army.territoryId);
            if (!t) continue;

            // Find adjacent enemy territories
            const targets = t.adjacency
                .map(id => this.gs.getTerritory(id))
                .filter(adj => adj && adj.owner && adj.owner !== playerId);

            if (targets.length === 0) continue;

            // Evaluate each target
            const scored = targets.map(target => {
                const defenderArmies = this.gs.getArmiesInTerritory(target.id)
                    .filter(a => a.owner === target.owner);
                const defStrength = defenderArmies.reduce((sum, a) =>
                    sum + this.mil.getArmyStrength(a), 0);
                const atkStrength = this.mil.getArmyStrength(army);

                return {
                    target,
                    ratio: defStrength > 0 ? atkStrength / defStrength : 10,
                    defStrength,
                    value: target.population + target.buildings.length * 10,
                };
            });

            // Attack if we have a favorable ratio (adjusted by aggression)
            const bestTarget = scored.reduce((best, s) =>
                s.ratio > best.ratio ? s : best, scored[0]);

            const attackThreshold = 1.2 - aggression * 0.4; // Easy=1.0, Brutal=0.84
            if (bestTarget.ratio >= attackThreshold) {
                // Move army and attack
                const moveResult = this.mil.moveArmy(army.id, bestTarget.target.id);
                
                if (moveResult.isAttack) {
                    // This is an attack — queue combat
                    const defArmy = this.gs.getArmiesInTerritory(bestTarget.target.id)
                        .filter(a => a.owner === bestTarget.target.owner)[0];

                    const result = this.combat.resolve(army, defArmy, bestTarget.target);
                    this.combat.applyResult(result, army, defArmy?.id);

                    if (result.attackerWins) {
                        this.tm.captureTerritory(bestTarget.target.id, playerId);
                    }

                    actions.push({
                        type: 'attack',
                        from: army.territoryId,
                        to: bestTarget.target.id,
                        won: result.attackerWins,
                    });
                } else if (moveResult.ok) {
                    actions.push({ type: 'move', army: army.id, to: bestTarget.target.id });
                }
            }
        }
        return actions;
    }

    // ── Threat assessment ─────────────────────
    assessThreats(playerId) {
        const threats = [];
        const playerTerritories = this.gs.getPlayerTerritories(playerId);

        playerTerritories.forEach(t => {
            t.adjacency.forEach(adjId => {
                const adj = this.gs.getTerritory(adjId);
                if (!adj || adj.owner === playerId) return;

                const enemyArmies = this.gs.getArmiesInTerritory(adjId);
                const strength = enemyArmies.reduce((s, a) =>
                    s + this.mil.getArmyStrength(a), 0);

                if (strength > 0) {
                    threats.push({
                        territory: t.id,
                        from: adjId,
                        enemy: adj.owner,
                        strength,
                    });
                }
            });
        });

        return threats.sort((a, b) => b.strength - a.strength);
    }
}
