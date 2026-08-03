/* ============================================
   Conflict of Nations — Main Game Config
   ============================================ */

const config = {
    type: Phaser.CANVAS,
    width: 1400,
    height: 800,
    parent: 'game-container',
    backgroundColor: '#060612',
    physics: {
        default: 'arcade',
        arcade: { debug: false },
    },
    render: {
        pixelArt: false,
        antialias: true,
        roundPixels: true,
    },
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [MenuScene, WorldMapScene, BattleScene],
};

const game = new Phaser.Game(config);
