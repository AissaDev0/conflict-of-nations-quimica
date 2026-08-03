/* ============================================
   Barracks — Soldier Crafting & Armor Forge
   ============================================ */

class Barracks {
    constructor() {
        this.army = [];             // Soldiers queued
        this.resources = 100;
        this.discoveredElements = ['Fe', 'C']; // Start with iron & carbon
        this.maxArmy = 30;
    }

    canBuild(armorId) {
        const stats = Reactions.getSoldierStats(armorId);
        if (!stats) return false;
        const armor = Reactions.ARMOR_TYPES[armorId];
        if (!armor.unlocked) return false;
        if (this.resources < stats.cost) return false;
        if (this.army.length >= this.maxArmy) return false;
        return true;
    }

    buildSoldier(armorId) {
        if (!this.canBuild(armorId)) return null;
        const stats = Reactions.getSoldierStats(armorId);
        this.resources -= stats.cost;
        const soldier = { armorId, ...stats, id: Date.now() + Math.random() };
        this.army.push(soldier);
        return soldier;
    }

    tryCraftArmor(armorId) {
        return Reactions.craftArmor(armorId, this.discoveredElements);
    }

    discoverElement(symbol) {
        if (!this.discoveredElements.includes(symbol)) {
            this.discoveredElements.push(symbol);
        }
    }

    addResources(amount) {
        this.resources += amount;
    }

    getArmyCount() {
        return this.army.length;
    }

    deployArmy() {
        const deployed = [...this.army];
        this.army = [];
        return deployed;
    }

    reset() {
        this.army = [];
        this.resources = 100;
        this.discoveredElements = ['Fe', 'C'];
        Reactions.resetUnlocks();
    }
}
