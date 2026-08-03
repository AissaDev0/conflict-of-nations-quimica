/* ============================================
   CombatResolver — Deterministic combat
   Stats-based with terrain, fortification,
   counter bonuses, morale, and supply mods.
   ============================================ */

class CombatResolver {
    constructor(gameState) {
        this.gs = gameState;
    }

    // ── Resolve a full battle ─────────────────
    // Returns: { winner, loser, rounds, attackerLosses, defenderLosses, log }
    resolve(attackerArmy, defenderArmy, territory) {
        const balance = this.gs.config.balance.combat;
        const terrain = territory.terrain;
        const terrainData = this.gs.config.territoriesData.terrainTypes[terrain] || {};

        // Check for fortress defense bonus
        const fortress = territory.buildings.find(b => b.buildingId === 'fortress');
        const fortLevel = fortress ? fortress.level : -1;
        const fortDef = fortLevel >= 0 ? this.gs.config.buildings.fortress.levels[fortLevel] : null;
        const fortBonus = fortDef ? fortDef.defenseBonus : 1.0;

        // Morale factors
        const atkMorale = this.getMoraleFactor(attackerArmy, balance);
        const defMorale = this.getMoraleFactor(defenderArmy, balance);

        // Supply factors
        const atkTerritory = this.gs.getTerritory(attackerArmy.territoryId);
        const atkSupply = atkTerritory && atkTerritory.supplyConnected ? 1.0 : balance.supplyDisconnectedPenalty;
        const defSupply = territory.supplyConnected ? 1.0 : balance.supplyDisconnectedPenalty;

        const log = [];
        let round = 0;

        // Clone units for battle (don't mutate originals during resolution)
        const atkUnits = attackerArmy.units.map(u => ({ ...u }));
        const defUnits = defenderArmy ? defenderArmy.units.map(u => ({ ...u })) : [];

        // Add garrison from fortress
        if (fortDef && defUnits.length === 0) {
            // Empty territory with fortress gets garrison
            for (let i = 0; i < (fortDef.garrisonBonus || 0); i++) {
                defUnits.push({
                    unitType: 'infantry',
                    hp: 100,
                    maxHp: 100,
                    veteranLevel: 0,
                    isGarrison: true,
                });
            }
        }

        while (round < balance.maxRoundsPerBattle) {
            round++;
            const alive_atk = atkUnits.filter(u => u.hp > 0);
            const alive_def = defUnits.filter(u => u.hp > 0);

            if (alive_atk.length === 0 || alive_def.length === 0) break;

            const roundLog = { round, attacks: [] };

            // Each attacker unit attacks a random defender
            for (const unit of alive_atk) {
                if (unit.hp <= 0) continue;
                const target = this.pickTarget(unit, alive_def.filter(u => u.hp > 0));
                if (!target) continue;

                const dmg = this.calculateDamage(
                    unit, target, terrain, false,
                    atkMorale, atkSupply, 1.0, balance
                );
                target.hp -= dmg;
                roundLog.attacks.push({
                    attacker: unit.unitType,
                    defender: target.unitType,
                    damage: dmg,
                    side: 'attacker',
                });
            }

            // Each defender unit attacks a random attacker
            for (const unit of alive_def.filter(u => u.hp > 0)) {
                const target = this.pickTarget(unit, alive_atk.filter(u => u.hp > 0));
                if (!target) continue;

                const dmg = this.calculateDamage(
                    unit, target, terrain, true,
                    defMorale, defSupply, fortBonus, balance
                );
                target.hp -= dmg;
                roundLog.attacks.push({
                    attacker: unit.unitType,
                    defender: target.unitType,
                    damage: dmg,
                    side: 'defender',
                });
            }

            log.push(roundLog);

            // Check retreat threshold
            const atkStrength = alive_atk.filter(u => u.hp > 0).length;
            const defStrength = alive_def.filter(u => u.hp > 0).length;

            if (atkStrength === 0 || defStrength === 0) break;
        }

        // Determine winner
        const atkSurvivors = atkUnits.filter(u => u.hp > 0);
        const defSurvivors = defUnits.filter(u => u.hp > 0 && !u.isGarrison);

        const attackerWins = atkSurvivors.length > 0 && defUnits.filter(u => u.hp > 0).length === 0;

        const result = {
            winner: attackerWins ? attackerArmy.owner : (defenderArmy?.owner || territory.owner),
            loser: attackerWins ? (defenderArmy?.owner || territory.owner) : attackerArmy.owner,
            attackerWins,
            rounds: round,
            attackerSurvivors: atkSurvivors,
            defenderSurvivors: defSurvivors.filter(u => !u.isGarrison),
            attackerLosses: atkUnits.length - atkSurvivors.length,
            defenderLosses: defUnits.length - defUnits.filter(u => u.hp > 0).length,
            log,
            territory: territory.id,
        };

        return result;
    }

    // ── Calculate damage for one attack ────────
    calculateDamage(attacker, defender, terrain, isDefending, moraleFactor, supplyFactor, fortBonus, balance) {
        const atkDef = this.gs.config.units[attacker.unitType];
        const defDef = this.gs.config.units[defender.unitType];
        if (!atkDef || !defDef) return balance.minDamage;

        let attack = atkDef.stats.attack;
        let defense = defDef.stats.defense;

        // Terrain modifier for attacker's unit type
        const terrainMod = atkDef.terrainBonus?.[terrain] || 1.0;
        attack *= terrainMod;

        // Counter bonus
        if (atkDef.counters && atkDef.counters.includes(defender.unitType)) {
            attack *= balance.counterBonusMult;
        }

        // Weakness penalty
        if (atkDef.weakTo && atkDef.weakTo.includes(defender.unitType)) {
            attack *= balance.counterWeakMult;
        }

        // Defending terrain bonus
        if (isDefending) {
            const terrainDefMod = this.gs.config.territoriesData.terrainTypes[terrain]?.defBonus || 1.0;
            defense *= terrainDefMod * fortBonus;
        }

        // Morale and supply modifiers
        attack *= moraleFactor * supplyFactor;
        defense *= moraleFactor * supplyFactor;

        // Veteran bonus (+10% per level)
        attack *= 1 + (attacker.veteranLevel || 0) * 0.1;

        // HP ratio (damaged units deal less damage)
        const hpRatio = attacker.hp / attacker.maxHp;
        attack *= Math.max(0.5, hpRatio);

        // Final damage
        const rawDmg = Math.max(balance.minDamage, attack - defense * balance.defenseReductionFactor);
        const variance = balance.varianceMin + Math.random() * (balance.varianceMax - balance.varianceMin);
        return Math.round(rawDmg * variance);
    }

    // ── Pick best target (prioritize counters) ─
    pickTarget(attacker, enemies) {
        if (enemies.length === 0) return null;

        const atkDef = this.gs.config.units[attacker.unitType];
        if (!atkDef) return enemies[0];

        // Prioritize units we counter
        if (atkDef.counters) {
            const countered = enemies.find(e => atkDef.counters.includes(e.unitType));
            if (countered) return countered;
        }

        // Otherwise, attack lowest HP
        return enemies.reduce((min, e) => e.hp < min.hp ? e : min, enemies[0]);
    }

    // ── Morale factor ─────────────────────────
    getMoraleFactor(army, balance) {
        if (!army) return 1.0;
        const territory = this.gs.getTerritory(army.territoryId);
        const morale = territory ? territory.morale : 80;

        if (morale >= 80) return 1.0 + balance.moraleAttackBonus * ((morale - 80) / 20);
        if (morale < balance.moraleLowPenalty * 100) return 1.0 - balance.moraleLowPenalty;
        return 1.0;
    }

    // ── Apply battle results to game state ─────
    applyResult(result, attackerArmy, defenderArmyId) {
        if (result.attackerWins) {
            // Update attacker army with survivors
            attackerArmy.units = result.attackerSurvivors;
            attackerArmy.territoryId = result.territory;

            // Remove defender army
            if (defenderArmyId) {
                this.gs.removeArmy(defenderArmyId);
            }

            // Update player stats
            const attacker = this.gs.getPlayer(attackerArmy.owner);
            if (attacker) {
                attacker.unitsKilled += result.defenderLosses;
                attacker.unitsLost += result.attackerLosses;
            }

            // Veteran survivors
            result.attackerSurvivors.forEach(u => {
                u.veteranLevel = Math.min(3, (u.veteranLevel || 0) + 1);
            });
        } else {
            // Attacker destroyed
            this.gs.removeArmy(attackerArmy.id);

            // Update defender army
            if (defenderArmyId) {
                const defArmy = this.gs.getArmy(defenderArmyId);
                if (defArmy) {
                    defArmy.units = result.defenderSurvivors;
                    // Veteran survivors
                    result.defenderSurvivors.forEach(u => {
                        u.veteranLevel = Math.min(3, (u.veteranLevel || 0) + 1);
                    });
                }
            }

            const defender = this.gs.getPlayer(result.winner);
            if (defender) {
                defender.unitsKilled += result.attackerLosses;
                defender.unitsLost += result.defenderLosses;
            }
        }

        // Log combat
        this.gs.combatLog.push({
            turn: this.gs.turn,
            ...result,
        });
    }
}
