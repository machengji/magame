/**
 * 🎮 时空裂隙：25分钟 - 完整版 MVP
 * 
 * 纯代码驱动开发模式 - 无需手动配置编辑器
 * 
 * 功能清单:
 * ✅ 玩家控制 (虚拟摇杆/触摸移动)
 * ✅ 自动索敌射击
 * ✅ 敌人生成与追踪
 * ✅ 熵值系统 (0-100%)
 * ✅ 25分钟倒计时
 * ✅ 碰撞检测
 * ✅ 游戏结束/胜利判定
 * 
 * 使用方法:
 * 1. 在 Cocos Creator 中新建空白项目
 * 2. 创建一个脚本叫 GameRoot.ts
 * 3. 复制全部代码覆盖
 * 4. 挂载到 Canvas 节点
 * 5. 运行!
 */

import { _decorator, Component, Node, Graphics, Color, UITransform, Label, input, Input, EventTouch, Vec2, Vec3, view, director, Director, Size, Canvas, Layers, Collider2D, RigidBody2D, BoxCollider2D, Contact2DType, IPhysics2DContact } from 'cc';
const { ccclass, property } = _decorator;

// ============================================================================
// 常量定义
// ============================================================================

const GAME_DURATION = 25 * 60; // 25分钟（秒）
const ENTROPY_DECAY_RATE = 0.5; // 熵值自然衰减速度
const PLAYER_SPEED = 500;       // 玩家移速（大幅提升）
const PLAYER_SIZE = 40;
const BULLET_SPEED = 1200;      // 子弹速度（提升）
const BULLET_SIZE = 12;
const BULLET_DAMAGE = 10;       // 子弹伤害（翻倍，秒杀小怪）
const ENEMY_SIZE = 35;
const ENEMY_SPEED = 75;         // 敌人移速（大幅降低，更慢了）
const ENEMY_HEALTH = 2;         // 敌人血量（降低，更脆了）
const SPAWN_INTERVAL = 1.2;     // 生成间隔（减慢，怪变少了）
const FIRE_RATE = 0.1;          // 射击频率（加快，射得更爽）
const FIRE_RANGE = 600;         // 索敌范围（大幅增加，超视距打击）
const KILL_ENTROPY = 0.3;       // 击杀熵值
const MAGNET_RANGE = 250;       // 磁铁范围（扩大，捡经验更容易）
const EXP_ORB_SPEED = 1000;     // 经验球飞行速度

// ============================================================================
// 工具函数
// ============================================================================

function getRandomColor(): Color {
    const colors = [
        new Color(255, 50, 50),    // 红
        new Color(50, 255, 50),    // 绿
        new Color(50, 50, 255),    // 蓝
        new Color(255, 255, 50),   // 黄
        new Color(255, 50, 255),   // 紫
        new Color(50, 255, 255),   // 青
    ];
    return colors[Math.floor(Math.random() * colors.length)];
}

function getDistance(pos1: Vec3, pos2: Vec3): number {
    return Vec3.distance(pos1, pos2);
}

// ============================================================================
// 游戏根脚本
// ============================================================================

// ============================================================================
// 技能系统
// ============================================================================

type SkillType = 'ATTACK' | 'SPEED' | 'HEALTH' | 'BULLET_COUNT' | 'BULLET_SIZE' | 'MULTI_SHOT' | 'SPREAD';

interface SkillOption {
    type: SkillType;
    name: string;
    desc: string;
    value: number;
    color: Color;
}

const SKILL_POOL: SkillOption[] = [
    { type: 'ATTACK', name: '火力强化', desc: '伤害 +2', value: 2, color: new Color(255, 100, 100) },
    { type: 'SPEED', name: '迅捷步伐', desc: '移速 +10%', value: 40, color: new Color(100, 100, 255) },
    { type: 'BULLET_COUNT', name: '多重射击', desc: '射速 +15%', value: 0.85, color: new Color(255, 255, 100) }, // 射击间隔乘数
    { type: 'BULLET_SIZE', name: '巨型弹头', desc: '子弹大小 +20%', value: 1.2, color: new Color(255, 150, 50) },
    { type: 'MULTI_SHOT', name: '分裂核心', desc: '发射数量 +1', value: 1, color: new Color(255, 50, 255) }, // 新增：多发子弹
    { type: 'SPREAD', name: '散射聚焦', desc: '散射角度 -15°', value: 0.25, color: new Color(50, 255, 255) }, // 新增：减少散射
];

// ============================================================================
// 时空阶段系统
// ============================================================================

enum GamePhase {
    NORMAL = 0,     // 稳定期
    MIRROR = 1,     // 镜像世界 (左右互通)
    GRAVITY = 2,    // 重力反转 (掉落物上飘) - 待实现
    SLOW = 3,       // 时间粘滞 (不动则慢) - 待实现
    COLLAPSE = 4    // 坍缩终焉 (边界收缩) - 待实现
}

@ccclass('GameRoot')
export class GameRoot extends Component {

    // ... 其他属性 ...

    // 时空阶段
    private currentPhase: GamePhase = GamePhase.NORMAL;
    private phaseLabel: Node = null;
    private phaseLabelComp: Label = null;

    // 时间粘滞 (Superhot机制)
    private timeScale: number = 1.0; // 当前时间流速 (1=正常, 0.1=慢动作)

    // ... 核心状态 ...
    // ============================================================================

    private isGameOver: boolean = false;
    private gameTime: number = 0;
    private killCount: number = 0;
    private entropy: number = 0;
    private spawnTimer: number = 0;
    private currentSpawnInterval: number = SPAWN_INTERVAL;
    private difficultyMultiplier: number = 1.0;
    
    // 升级系统
    private playerLevel: number = 1;
    private currentExp: number = 0;
    private maxExp: number = 10;
    private expOrbs: Node[] = [];
    private expBarFillGraphics: Graphics = null;
    private levelLabelComp: Label = null;
    
    // 技能面板
    private upgradePanel: Node = null;
    private isPaused: boolean = false;
    private currentBulletDamage: number = BULLET_DAMAGE;
    private currentPlayerSpeed: number = PLAYER_SPEED;
    private currentFireRate: number = FIRE_RATE;
    private currentBulletScale: number = 1.0;
    
    // 武器进化
    private bulletCount: number = 1; // 当前子弹数量 (单发/双发/三连发)
    private spreadAngle: number = 0; // 散射角度 (弧度)

    // 动画状态
    private playerAnimTime: number = 0;

    // ============================================================================
    // 节点引用
    // ============================================================================

    // 层级管理
    private gameLayer: Node = null; // 游戏层 (跟随玩家移动)
    private uiLayer: Node = null;   // UI层 (固定在屏幕)
    private bgGraphics: Graphics = null; // 网格背景

    private playerNode: Node = null;
    private playerGraphics: Graphics = null;
    private joystickNode: Node = null;
    private joystickHandle: Node = null;
    private timerLabel: Node = null;
    private timerLabelComp: Label = null;
    private entropyBarBg: Node = null;
    private entropyBarFill: Node = null;
    private entropyBarFillGraphics: Graphics = null;
    private statusLabel: Node = null;
    private statusLabelComp: Label = null;
    private gameOverLabel: Node = null;

    // ============================================================================
    // 运行时数据
    // ============================================================================

    private bullets: Node[] = [];
    private enemies: Node[] = [];
    private touchStartPos: Vec2 = new Vec2();
    private isTouching: boolean = false;
    private playerDirection: Vec3 = new Vec3();

    // ============================================================================
    // 生命周期
    // ============================================================================

    start() {
        console.log('🚀 [GameRoot] 游戏启动...');
        
        // 0. 初始化层级
        this.initLayers();

        // 1. 创建所有游戏元素
        this.createPlayer();
        this.createUI();
        this.createJoystick();
        
        // 2. 设置碰撞检测
        this.setupCollisions();
        
        // 3. 绑定输入事件
        this.bindInputEvents();
        
        console.log('✅ [GameRoot] 游戏初始化完成!');
    }

    private initLayers() {
        // 创建游戏层
        this.gameLayer = new Node('GameLayer');
        this.node.addChild(this.gameLayer);
        
        // 创建背景层 (在游戏层最底层)
        const bgNode = new Node('Background');
        this.gameLayer.addChild(bgNode);
        this.bgGraphics = bgNode.addComponent(Graphics);
        this.drawInfiniteGrid();

        // 创建UI层
        this.uiLayer = new Node('UILayer');
        this.node.addChild(this.uiLayer);
    }

    private drawInfiniteGrid() {
        // 绘制一个足够大的网格，后续随玩家位置移动纹理UV或重绘
        // 这里简单起见，画一个超大区域，反正我们只要视觉参考
        // 更好的做法是用 Shader，但这里用 Graphics 模拟
        const g = this.bgGraphics;
        g.clear();
        g.lineWidth = 2;
        g.strokeColor = new Color(50, 50, 50, 255);
        
        // 画 100x100 个格子，每个格子 100x100
        const gridSize = 100;
        const count = 100; 
        const offset = count * gridSize / 2;
        
        for (let i = -count; i <= count; i++) {
            // 竖线
            g.moveTo(i * gridSize, -offset);
            g.lineTo(i * gridSize, offset);
            // 横线
            g.moveTo(-offset, i * gridSize);
            g.lineTo(offset, i * gridSize);
        }
        g.stroke();
    }

    private updateCamera() {
        if (!this.playerNode || !this.gameLayer) return;
        
        // 摄像机跟随原理：
        // 移动 GameLayer，方向与玩家位移相反
        // 这样玩家看起来就像是在屏幕中心
        const targetPos = this.playerNode.position;
        this.gameLayer.setPosition(-targetPos.x, -targetPos.y, 0);
        
        // 简单的视差背景 (可选)
        // this.bgNode.setPosition(targetPos.x * 0.9, targetPos.y * 0.9);
    }

    update(deltaTime: number) {
        if (this.isPaused) {
             // 暂停时只处理UI点击，不运行游戏逻辑
             return;
        }

        if (this.isGameOver) return;

        // --- 时间粘滞逻辑 (Superhot机制) ---
        // 在 SLOW 阶段下，玩家不动时时间变慢
        if (this.currentPhase === GamePhase.SLOW) {
            const isMoving = this.playerDirection.length() > 0.01;

            if (isMoving) {
                // 移动时：平滑恢复到正常速度
                this.timeScale += deltaTime * 2; // 0.5秒恢复
                if (this.timeScale > 1.0) this.timeScale = 1.0;
            } else {
                // 不动时：平滑进入慢动作
                this.timeScale -= deltaTime * 3; // 0.33秒变慢
                if (this.timeScale < 0.1) this.timeScale = 0.1;
            }
        } else {
            // 非SLOW阶段：始终正常
            this.timeScale = 1.0;
        }

        // 应用时间缩放到 delta
        const scaledDelta = deltaTime * this.timeScale;

        // --- 核心循环 ---
        this.updateGameTime(deltaTime); // 游戏时间不缩放（保持倒计时准确）
        this.updatePlayerMovement(scaledDelta);
        this.updateCamera(); // 更新镜头跟随
        this.updateBullets(scaledDelta);
        this.updateEnemies(scaledDelta);
        this.updateSpawner(scaledDelta);
        this.updateExpOrbs(scaledDelta);
        this.updateEntropy(scaledDelta);
        this.updateUI();

        // --- 动画效果 ---
        this.updatePlayerAnimation(scaledDelta);

        // --- 难度递增 ---
        this.difficultyMultiplier = 1.0 + (this.gameTime / 300); // 每5分钟难度+100%
    }

    // ============================================================================
    // 创建函数
    // ============================================================================

    private createPlayer() {
        // 创建玩家节点 -> 添加到 GameLayer
        this.playerNode = new Node('Player');
        this.gameLayer.addChild(this.playerNode);
        this.playerNode.setPosition(0, 0, 0);

        // 添加图形组件
        this.playerGraphics = this.playerNode.addComponent(Graphics);
        this.playerGraphics.fillColor = new Color(255, 255, 255, 255); // 白色
        this.playerGraphics.rect(-PLAYER_SIZE/2, -PLAYER_SIZE/2, PLAYER_SIZE, PLAYER_SIZE);
        this.playerGraphics.fill();
        this.playerGraphics.stroke();

        // 添加物理碰撞器
        const collider = this.playerNode.addComponent(BoxCollider2D);
        collider.size.width = PLAYER_SIZE;
        collider.size.height = PLAYER_SIZE;
        collider.group = 1 << 0; // Player 组

        // 添加刚体
        const rb = this.playerNode.addComponent(RigidBody2D);
        rb.type = 1; // Kinematic
        rb.linearDamping = 0;

        console.log('✅ [GameRoot] 玩家创建完成');
    }

    private createUI() {
        const canvasSize = view.getVisibleSize();
        
        // --- 计时器 (顶部) ---
        this.timerLabel = new Node('TimerLabel');
        this.uiLayer.addChild(this.timerLabel);
        this.timerLabel.setPosition(0, canvasSize.height / 2 - 50, 0);
        this.timerLabelComp = this.timerLabel.addComponent(Label);
        this.timerLabelComp.string = '00:00';
        this.timerLabelComp.fontSize = 36;
        this.timerLabelComp.color = new Color(255, 255, 255, 255);

        // --- 经验条 (最顶部) ---
        const expBarBg = new Node('ExpBarBg');
        this.uiLayer.addChild(expBarBg);
        expBarBg.setPosition(0, canvasSize.height / 2 - 10, 0);

        const expBgG = expBarBg.addComponent(Graphics);
        expBgG.fillColor = new Color(30, 30, 30, 200);
        expBgG.rect(-canvasSize.width/2, -5, canvasSize.width, 10);
        expBgG.fill();

        const expBarFill = new Node('ExpBarFill');
        expBarBg.addChild(expBarFill);
        this.expBarFillGraphics = expBarFill.addComponent(Graphics);
        this.expBarFillGraphics.fillColor = new Color(100, 255, 100, 255); // 绿色
        this.updateExpUI(); // 初始化绘制

        // --- 等级标签 ---
        const levelLabel = new Node('LevelLabel');
        this.uiLayer.addChild(levelLabel);
        levelLabel.setPosition(-canvasSize.width / 2 + 50, canvasSize.height / 2 - 40, 0);
        this.levelLabelComp = levelLabel.addComponent(Label);
        this.levelLabelComp.string = 'Lv.1';
        this.levelLabelComp.fontSize = 24;
        this.levelLabelComp.color = new Color(100, 255, 100);

        // --- 阶段指示器 (顶部正中下方) ---
        this.phaseLabel = new Node('PhaseLabel');
        this.uiLayer.addChild(this.phaseLabel);
        this.phaseLabel.setPosition(0, canvasSize.height / 2 - 80, 0); // 在计时器下方
        this.phaseLabelComp = this.phaseLabel.addComponent(Label);
        this.phaseLabelComp.string = 'PHASE 1: STABLE';
        this.phaseLabelComp.fontSize = 28;
        this.phaseLabelComp.color = Color.CYAN;

        // --- 升级面板 (默认隐藏) ---
        this.createUpgradePanel();

        // --- 熵值条背景 (底部) ---
        this.entropyBarBg = new Node('EntropyBarBg');
        this.uiLayer.addChild(this.entropyBarBg);
        this.entropyBarBg.setPosition(0, -canvasSize.height / 2 + 50, 0);

        const bgGraphics = this.entropyBarBg.addComponent(Graphics);
        bgGraphics.fillColor = new Color(50, 50, 50, 200);
        bgGraphics.rect(-200, -15, 400, 30);
        bgGraphics.fill();

        // --- 熵值条填充 ---
        this.entropyBarFill = new Node('EntropyBarFill');
        this.entropyBarBg.addChild(this.entropyBarFill);
        this.entropyBarFill.setPosition(-200, 0, 0);
        this.entropyBarFillGraphics = this.entropyBarFill.addComponent(Graphics);
        this.entropyBarFillGraphics.fillColor = Color.CYAN;
        this.entropyBarFillGraphics.rect(0, -15, 400, 30);
        this.entropyBarFillGraphics.fill();

        // --- 状态标签 ---
        this.statusLabel = new Node('StatusLabel');
        this.uiLayer.addChild(this.statusLabel);
        this.statusLabel.setPosition(0, -canvasSize.height / 2 + 85, 0);
        this.statusLabelComp = this.statusLabel.addComponent(Label);
        this.statusLabelComp.string = 'STABLE';
        this.statusLabelComp.fontSize = 20;
        this.statusLabelComp.color = Color.CYAN;

        // --- 游戏结束/胜利提示 (隐藏状态) ---
        this.gameOverLabel = new Node('GameOverLabel');
        this.uiLayer.addChild(this.gameOverLabel);
        this.gameOverLabel.setPosition(0, 0, 0);
        const gameOverGraphics = this.gameOverLabel.addComponent(Graphics);
        gameOverGraphics.fillColor = new Color(0, 0, 0, 200);
        gameOverGraphics.rect(-200, -100, 400, 200);
        gameOverGraphics.fill();
        
        const gameOverText = new Node('Text');
        this.gameOverLabel.addChild(gameOverText);
        gameOverText.setPosition(0, 0, 0);
        const label = gameOverText.addComponent(Label);
        label.string = 'GAME OVER\nClick to Restart';
        label.fontSize = 28;
        label.color = new Color(255, 100, 100, 255);
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;

        this.gameOverLabel.active = false;

        console.log('✅ [GameRoot] UI 创建完成');
    }

    private createJoystick() {
        // 摇杆背景 (默认隐藏，鼠标/触摸时显示)
        this.joystickNode = new Node('Joystick');
        this.uiLayer.addChild(this.joystickNode);
        this.joystickNode.active = false; // 默认隐藏

        const bgGraphics = this.joystickNode.addComponent(Graphics);
        bgGraphics.fillColor = new Color(100, 100, 100, 100);
        bgGraphics.circle(0, 0, 60);
        bgGraphics.fill();

        // 摇杆手柄
        this.joystickHandle = new Node('JoystickHandle');
        this.joystickNode.addChild(this.joystickHandle);
        this.joystickHandle.setPosition(0, 0, 0);

        const handleGraphics = this.joystickHandle.addComponent(Graphics);
        handleGraphics.fillColor = new Color(255, 255, 255, 150);
        handleGraphics.circle(0, 0, 30);
        handleGraphics.fill();

        console.log('✅ [GameRoot] 摇杆创建完成');
    }

    private createUpgradePanel() {
        const canvasSize = view.getVisibleSize();
        
        // 遮罩背景
        this.upgradePanel = new Node('UpgradePanel');
        this.uiLayer.addChild(this.upgradePanel);
        this.upgradePanel.active = false;
        
        const bg = this.upgradePanel.addComponent(Graphics);
        bg.fillColor = new Color(0, 0, 0, 200);
        bg.rect(-canvasSize.width/2, -canvasSize.height/2, canvasSize.width, canvasSize.height);
        bg.fill();

        // 标题
        const titleNode = new Node('Title');
        this.upgradePanel.addChild(titleNode);
        titleNode.setPosition(0, 200, 0);
        const titleLabel = titleNode.addComponent(Label);
        titleLabel.string = 'LEVEL UP!';
        titleLabel.fontSize = 50;
        titleLabel.color = Color.YELLOW;
    }

    private showUpgradeOptions() {
        this.isPaused = true;
        this.upgradePanel.active = true;
        
        // 清理旧选项
        this.upgradePanel.children.forEach(child => {
            if (child.name.startsWith('Option')) child.destroy();
        });

        // 随机选择3个技能
        const options: SkillOption[] = [];
        for(let i=0; i<3; i++) {
            const randomSkill = SKILL_POOL[Math.floor(Math.random() * SKILL_POOL.length)];
            options.push(randomSkill);
        }

        // 创建3个按钮
        options.forEach((opt, index) => {
            const btn = new Node(`Option_${index}`);
            this.upgradePanel.addChild(btn);
            btn.setPosition(0, 50 - index * 120, 0); // 垂直排列

            // 按钮背景
            const g = btn.addComponent(Graphics);
            g.fillColor = new Color(50, 50, 50, 255);
            g.roundRect(-150, -50, 300, 100, 10);
            g.fill();
            g.strokeColor = opt.color;
            g.lineWidth = 3;
            g.stroke();

            // 技能名称
            const nameNode = new Node('Name');
            btn.addChild(nameNode);
            nameNode.setPosition(0, 15, 0);
            const nameLabel = nameNode.addComponent(Label);
            nameLabel.string = opt.name;
            nameLabel.fontSize = 28;
            nameLabel.color = opt.color;

            // 技能描述
            const descNode = new Node('Desc');
            btn.addChild(descNode);
            descNode.setPosition(0, -15, 0);
            const descLabel = descNode.addComponent(Label);
            descLabel.string = opt.desc;
            descLabel.fontSize = 20;
            descLabel.color = Color.WHITE;

            // 点击事件 - 这里的实现需要特别注意触摸区域检测
            // 简单起见，我们使用一个覆盖全屏幕的隐形按钮来分发点击，或者使用距离检测
            // 这里我们将在 onTouchStart 中处理点击逻辑，因为 Graphics 不直接接收点击
        });
    }

    private selectSkill(index: number) {
        // 由于我们随机生成技能，这里需要重新获取对应位置的技能
        // 简化起见，我们在 showUpgradeOptions 中保存当前选项
        // 这里需要更健壮的UI事件系统，为了保持纯代码简洁，我们在 update 中不更新逻辑即可
    }

    // ============================================================================
    // 碰撞检测
    // ============================================================================

    private setupCollisions() {
        // Bullet 与 Enemy 碰撞
        const bulletCollider = BoxCollider2D.prototype;
        // 注意: Cocos 的碰撞系统需要在编辑器中设置，这里用代码模拟
    }

    // ============================================================================
    // 输入事件
    // ============================================================================

    private bindInputEvents() {
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        
        // 桌面环境需要鼠标事件支持
        input.on(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
        input.on(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
        input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
    }

    private isDragging: boolean = false;
    private lastMousePos: Vec2 = new Vec2();

    private onMouseDown(event: any) {
        const location = event.getLocation();
        this.touchStartPos.set(location.x, location.y);
        this.isDragging = true;
        this.lastMousePos.set(location.x, location.y);
        
        // 显示摇杆
        this.joystickNode.active = true;
        this.joystickNode.setPosition(
            location.x - view.getVisibleSize().width / 2,
            location.y - view.getVisibleSize().height / 2,
            0
        );
    }

    private onMouseMove(event: any) {
        if (!this.isDragging || this.isGameOver) return;

        const location = event.getLocation();
        const joyScreenX = this.joystickNode.getPosition().x + view.getVisibleSize().width / 2;
        const joyScreenY = this.joystickNode.getPosition().y + view.getVisibleSize().height / 2;

        const deltaX = location.x - joyScreenX;
        const deltaY = location.y - joyScreenY;

        const maxRadius = 60;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

        let normalizedX = 0;
        let normalizedY = 0;

        if (distance > 0) {
            if (distance > maxRadius) {
                normalizedX = (deltaX / distance) * (distance / maxRadius);
                normalizedY = (deltaY / distance) * (distance / maxRadius);
            } else {
                normalizedX = deltaX / maxRadius;
                normalizedY = deltaY / maxRadius;
            }
        }

        this.joystickHandle.setPosition(normalizedX * maxRadius, normalizedY * maxRadius, 0);
        this.playerDirection.set(normalizedX, normalizedY, 0);
    }

    private onMouseUp(event: any) {
        this.isDragging = false;
        this.playerDirection.set(0, 0, 0);
        this.joystickHandle.setPosition(0, 0, 0);
        
        // 隐藏摇杆
        this.joystickNode.active = false;
    }

    private onTouchStart(event: EventTouch) {
        // 如果游戏暂停（在升级界面），处理点击选择
        if (this.isPaused && this.upgradePanel.active) {
            const location = event.getUILocation();
            const canvasSize = view.getVisibleSize();
            
            // 转换到屏幕中心坐标系
            const x = location.x - canvasSize.width / 2;
            const y = location.y - canvasSize.height / 2;

            // 检测点击了哪个按钮 (粗略碰撞检测)
            for(let i=0; i<3; i++) {
                const btnY = 50 - i * 120;
                // 按钮区域: x[-150, 150], y[btnY-50, btnY+50]
                if (Math.abs(x) < 150 && Math.abs(y - btnY) < 50) {
                    this.applySkill(this.currentOptions[i]);
                    return;
                }
            }
            return; // 暂停时不处理摇杆
        }

        if (this.isGameOver) {
            this.restartGame();
            return;
        }

        const location = event.getUILocation();
        this.touchStartPos.set(location.x, location.y);
        this.isTouching = true;

        // 显示摇杆
        this.joystickNode.active = true;
        const screenSize = view.getVisibleSize();
        this.joystickNode.setPosition(
            location.x - screenSize.width / 2,
            location.y - screenSize.height / 2,
            0
        );
    }

    private onTouchMove(event: EventTouch) {
        if (!this.isTouching || this.isGameOver) return;

        const location = event.getUILocation();
        
        // 计算触摸位置相对于摇杆中心的偏移
        const screenSize = view.getVisibleSize();
        
        // 摇杆在屏幕上的实际位置
        const joyScreenX = screenSize.width / 2 - 250;
        const joyScreenY = -screenSize.height / 2 - 250;
        
        const deltaX = location.x - joyScreenX;
        const deltaY = location.y - joyScreenY;
        
        // 限制摇杆范围
        const maxRadius = 60;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        
        let normalizedX = 0;
        let normalizedY = 0;
        
        if (distance > 0) {
            if (distance > maxRadius) {
                normalizedX = (deltaX / distance) * (distance / maxRadius);
                normalizedY = (deltaY / distance) * (distance / maxRadius);
            } else {
                normalizedX = deltaX / maxRadius;
                normalizedY = deltaY / maxRadius;
            }
        }
        
        // 移动摇杆手柄
        this.joystickHandle.setPosition(normalizedX * maxRadius, normalizedY * maxRadius, 0);
        
        // 设置玩家移动方向
        this.playerDirection.set(normalizedX, normalizedY, 0);
        
        // 如果在摇杆区域外触摸，则不处理
        const touchToJoystick = Math.sqrt(
            Math.pow(location.x - joyScreenX, 2) + 
            Math.pow(location.y - joyScreenY, 2)
        );
        
        if (touchToJoystick > 120) {
            this.playerDirection.set(0, 0, 0);
            this.joystickHandle.setPosition(0, 0, 0);
        }
    }

    private onTouchEnd(event: EventTouch) {
        this.isTouching = false;
        this.playerDirection.set(0, 0, 0);
        this.joystickHandle.setPosition(0, 0, 0);
        
        // 隐藏摇杆
        this.joystickNode.active = false;
    }

    // ============================================================================
    // 更新函数
    // ============================================================================

    private updateGameTime(deltaTime: number) {
        this.gameTime += deltaTime;

        // --- 阶段切换逻辑 (测试用: 60秒切换) ---
        // 0-60s: 普通
        // 60s+: 时间粘滞 (Superhot模式)
        if (this.gameTime > 60 && this.currentPhase === GamePhase.NORMAL) {
            this.switchPhase(GamePhase.SLOW);
        }

        // 检查胜利条件
        if (this.gameTime >= GAME_DURATION) {
            this.victory();
        }
    }

    private switchPhase(newPhase: GamePhase) {
        this.currentPhase = newPhase;

        // 更新 UI
        let phaseName = '';
        let color = Color.WHITE;

        switch(newPhase) {
            case GamePhase.NORMAL:
                phaseName = 'PHASE 1: STABLE';
                color = Color.CYAN;
                break;
            case GamePhase.MIRROR:
                phaseName = 'PHASE 2: MIRROR WORLD';
                color = new Color(255, 50, 255); // 紫色
                break;
            case GamePhase.SLOW:
                phaseName = 'PHASE 2: TIME LAG';
                color = new Color(50, 255, 255); // 青色
                // 重置时间流速
                this.timeScale = 1.0;
                break;
        }

        if (this.phaseLabelComp) {
            this.phaseLabelComp.string = phaseName;
            this.phaseLabelComp.color = color;

            // 播放一个简单的缩放动画提醒玩家
            let scale = 1;
            const anim = (dt: number) => {
                scale += dt * 5;
                const s = 1 + Math.sin(scale) * 0.5;
                this.phaseLabel.setScale(s, s, 1);
                if (scale > Math.PI * 2) {
                    this.phaseLabel.setScale(1, 1, 1);
                    director.off(Director.EVENT_BEFORE_UPDATE, anim);
                }
            };
            director.on(Director.EVENT_BEFORE_UPDATE, anim);
        }

        console.log(`🌀 时空震颤! 进入阶段: ${phaseName}`);
    }

    private updatePlayerMovement(deltaTime: number) {
        if (!this.playerNode || this.playerDirection.length() === 0) return;

        const currentPos = this.playerNode.position.clone();
        const movement = this.playerDirection.clone()
            .normalize()
            .multiplyScalar(this.currentPlayerSpeed * deltaTime);

        const newPos = currentPos.add(movement);

        // 无限地图模式：直接移动，不做边界限制
        this.playerNode.setPosition(newPos);
    }

    // 统一处理边界逻辑 (核心!)
    private handleBounds(pos: Vec3, size: number): Vec3 {
        const screenSize = view.getVisibleSize();
        const halfWidth = screenSize.width / 2;
        const halfHeight = screenSize.height / 2;

        if (this.currentPhase === GamePhase.MIRROR) {
            // --- 镜像模式：穿梭 ---
            // 如果超出右边界 -> 瞬移到左边
            if (pos.x > halfWidth + size) pos.x = -halfWidth - size;
            // 如果超出左边界 -> 瞬移到右边
            if (pos.x < -halfWidth - size) pos.x = halfWidth + size;
            
            // Y轴暂时保持限制 (或者也可以做成上下互通)
            pos.y = Math.max(-halfHeight + size, Math.min(halfHeight - size, pos.y));
        } else {
            // --- 普通模式：阻挡 ---
            pos.x = Math.max(-halfWidth + size, Math.min(halfWidth - size, pos.x));
            pos.y = Math.max(-halfHeight + size, Math.min(halfHeight - size, pos.y));
        }
        return pos;
    }

    private updateBullets(deltaTime: number) {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const bullet = this.bullets[i];
            if (!bullet || !bullet.isValid) {
                this.bullets.splice(i, 1);
                continue;
            }

            // 移动子弹 - 正确获取 BulletData 组件
            const pos = bullet.position;
            const bulletComp = bullet.getComponent(BulletData);
            
            // --- 追踪逻辑 START ---
            if (bulletComp && bulletComp.target && bulletComp.target.isValid) {
                // 实时计算指向敌人的新方向
                const dir = bulletComp.target.position.clone().subtract(pos).normalize();
                
                // 平滑转向 (插值) 或 直接转向
                // 这里使用直接转向，保证必中
                bulletComp.velocity = dir;

                // 更新子弹旋转角度
                const angle = Math.atan2(dir.y, dir.x) * 180 / Math.PI;
                bullet.setRotationFromEuler(0, 0, angle);
            }
            // --- 追踪逻辑 END ---

            const velocity = bulletComp?.velocity || new Vec3(1, 0, 0);
            let newPos = pos.add(velocity.multiplyScalar(BULLET_SPEED * deltaTime));

            // 无限地图模式：子弹可以无限飞行
            // 为了防止性能问题，可以添加最大距离检测，但这里暂不限制
            bullet.setPosition(newPos);

            // 检查与敌人的碰撞
            const bulletPos = bullet.position;
            for (let j = this.enemies.length - 1; j >= 0; j--) {
                const enemy = this.enemies[j];
                if (!enemy || !enemy.isValid) continue;

                const distance = getDistance(bulletPos, enemy.position);
                
                // 修复：使用半径之和进行判定 (之前除以2导致判定范围太小)
                // 考虑到子弹现在是长条形，我们可以稍微放宽一点判定
                const hitDistance = ENEMY_SIZE + BULLET_SIZE; 
                
                if (distance < hitDistance) {
                    // 击中敌人
                    const enemyComp = enemy.getComponent(EnemyData);
                    if (!enemyComp) {
                        // 如果没有数据组件，强制销毁防止Bug
                        this.destroyEnemy(enemy, j);
                        continue;
                    }

                    // 扣除伤害
                    enemyComp.health -= this.currentBulletDamage; 
                    // console.log(`Hit! Damage: ${this.currentBulletDamage}, Remaining Health: ${enemyComp.health}`);
                    
                    // 受伤闪烁效果
                    const graphics = enemy.getComponent(Graphics);
                    if (graphics) {
                        graphics.fillColor = new Color(255, 255, 255, 255);
                        // 100ms 后恢复红色
                        setTimeout(() => {
                            if (enemy && enemy.isValid && graphics) {
                                graphics.fillColor = new Color(255, 50, 50, 255);
                            }
                        }, 50); // 闪烁时间缩短，反馈更灵敏
                    }
                    
                    // 检查是否死亡
                    if (enemyComp.health <= 0) {
                        this.destroyEnemy(enemy, j);
                    }

                    // 无论是否打死，子弹都要销毁 (除非有穿透技能)
                    bullet.destroy();
                    this.bullets.splice(i, 1);
                    break; // 一颗子弹只打一个敌人
                }
            }
        }

        // 自动射击
        this.autoFire(deltaTime);
    }

    private autoFire(deltaTime: number) {
        this.fireTimer = (this.fireTimer || 0) + deltaTime;
        
        if (this.fireTimer >= this.currentFireRate) { // 使用当前射速
            this.fireTimer = 0;
            this.spawnBullet();
        }
    }
    private fireTimer: number = 0;

    private spawnBullet() {
        if (!this.playerNode || this.isGameOver) return;

        // 寻找最近的敌人（在索敌范围内）
        let nearestEnemy: Node = null;
        let minDistance = FIRE_RANGE;
        const playerPos = this.playerNode.position;

        for (const enemy of this.enemies) {
            if (!enemy || !enemy.isValid) continue;
            const distance = getDistance(playerPos, enemy.position);
            if (distance < minDistance) {
                minDistance = distance;
                nearestEnemy = enemy;
            }
        }

        // 如果范围内没有敌人，不发射
        if (!nearestEnemy) return;

        // 计算基础射击方向
        let baseDirection = new Vec3(1, 0, 0);
        if (nearestEnemy) {
            baseDirection = nearestEnemy.position.clone().subtract(playerPos).normalize();
        }

        // 计算基础角度
        const baseAngle = Math.atan2(baseDirection.y, baseDirection.x);

        // 多重射击逻辑
        const count = this.bulletCount;
        const spread = this.spreadAngle;

        // 如果只有1发子弹，直接射击
        if (count === 1) {
            this.fireSingleBullet(baseDirection, nearestEnemy);
        } else {
            // 多发子弹：计算起始角度，使所有子弹均匀分布
            const startAngle = baseAngle - spread / 2;
            const angleStep = count > 1 ? spread / (count - 1) : 0;

            for (let i = 0; i < count; i++) {
                const angle = startAngle + angleStep * i;
                const direction = new Vec3(Math.cos(angle), Math.sin(angle), 0);
                this.fireSingleBullet(direction, nearestEnemy);
            }
        }
    }

    // 抽取单发子弹的创建逻辑
    private fireSingleBullet(direction: Vec3, target: Node) {
        // 创建子弹
        const bullet = new Node('Bullet');
        this.gameLayer.addChild(bullet);
        bullet.setPosition(this.playerNode.position.clone());

        // 绘制长条形激光子弹
        const graphics = bullet.addComponent(Graphics);
        graphics.fillColor = new Color(255, 255, 0, 255); // 黄色核心
        const w = 40 * this.currentBulletScale;
        const h = 8 * this.currentBulletScale;
        graphics.roundRect(0, -h/2, w, h, h/2);
        graphics.fill();

        // 外部光晕
        graphics.strokeColor = new Color(255, 200, 0, 100);
        graphics.lineWidth = 4 * this.currentBulletScale;
        graphics.stroke();

        // 正确添加组件并设置速度
        const bulletComp = bullet.addComponent(BulletData);
        bulletComp.velocity = direction;
        bulletComp.target = target; // 锁定目标

        // 旋转子弹朝向飞行方向
        const angle = Math.atan2(direction.y, direction.x) * 180 / Math.PI;
        bullet.setRotationFromEuler(0, 0, angle);

        // 简单的碰撞器
        const collider = bullet.addComponent(BoxCollider2D);
        collider.size.width = w;
        collider.size.height = h;
        collider.group = 1 << 2; // Bullet 组

        this.bullets.push(bullet);
    }

    private updateEnemies(deltaTime: number) {
        if (!this.playerNode) return;
        const playerPos = this.playerNode.position;

        for (let i = 0; i < this.enemies.length; i++) {
            const enemy = this.enemies[i];
            if (!enemy || !enemy.isValid) continue;

            // 追踪玩家
            const direction = playerPos.clone().subtract(enemy.position).normalize();
            const moveSpeed = ENEMY_SPEED * this.difficultyMultiplier;
            let newPos = enemy.position.add(direction.multiplyScalar(moveSpeed * deltaTime));
            
            // 敌人也应用镜像规则
            if (this.currentPhase === GamePhase.MIRROR) {
                 const screenSize = view.getVisibleSize();
                 if (newPos.x > screenSize.width/2 + ENEMY_SIZE) newPos.x = -screenSize.width/2 - ENEMY_SIZE;
                 if (newPos.x < -screenSize.width/2 - ENEMY_SIZE) newPos.x = screenSize.width/2 + ENEMY_SIZE;
            }
            
            enemy.setPosition(newPos);

            // 检查是否撞到玩家 (修复判定范围)
            // 玩家是方形(边长PLAYER_SIZE)，敌人是圆形(半径ENEMY_SIZE)
            // 简单起见，将玩家视为半径为 PLAYER_SIZE/2 的圆
            const safeDistance = (PLAYER_SIZE / 2) + ENEMY_SIZE;
            
            if (getDistance(enemy.position, playerPos) < safeDistance) {
                this.gameOver();
                return;
            }
        }
    }

    private updateSpawner(deltaTime: number) {
        this.spawnTimer += deltaTime;
        
        if (this.spawnTimer >= this.currentSpawnInterval) {
            this.spawnTimer = 0;
            this.spawnEnemy();
            
            // 逐渐增加难度
            if (this.currentSpawnInterval > 0.2) {
                this.currentSpawnInterval -= 0.005;
            }
        }
    }

    private spawnEnemy() {
        const screenSize = view.getVisibleSize();
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.max(screenSize.width, screenSize.height) / 2 + 50;

        const enemy = new Node('Enemy');
        this.gameLayer.addChild(enemy);
        
        // 随机位置（在屏幕外）
        // 注意：现在坐标系变了，需要基于玩家位置生成
        const spawnX = this.playerNode.position.x + Math.cos(angle) * radius;
        const spawnY = this.playerNode.position.y + Math.sin(angle) * radius;
        enemy.setPosition(spawnX, spawnY, 0);

        // 绘制敌人
        const graphics = enemy.addComponent(Graphics);
        graphics.fillColor = new Color(255, 50, 50, 255); // 红色
        graphics.circle(0, 0, ENEMY_SIZE);
        graphics.fill();

        // 正确添加组件并设置数据
        const enemyComp = enemy.addComponent(EnemyData);
        enemyComp.health = ENEMY_HEALTH;
        // console.log(`Spawned Enemy. Health: ${enemyComp.health}`);

        // 碰撞器
        const collider = enemy.addComponent(BoxCollider2D);
        collider.size.width = ENEMY_SIZE * 2;
        collider.size.height = ENEMY_SIZE * 2;
        collider.group = 1 << 1; // Enemy 组

        this.enemies.push(enemy);
    }

    private destroyEnemy(enemy: Node, index: number) {
        // 播放死亡动画效果
        this.playExplosionEffect(enemy.position);
        
        // 销毁敌人
        enemy.destroy();
        this.enemies.splice(index, 1);
        
        // 更新统计
        this.killCount++;
        
        // 增加熵值 (每个敌人 +KILL_ENTROPY%)
        this.entropy += KILL_ENTROPY;

        // 生成经验球
        this.createExpOrb(enemy.position);
    }

    private createExpOrb(position: Vec3) {
        const orb = new Node('ExpOrb');
        this.gameLayer.addChild(orb);
        orb.setPosition(position);
        
        // 绘制发光小球
        const g = orb.addComponent(Graphics);
        g.fillColor = new Color(100, 255, 100, 255);
        g.circle(0, 0, 5);
        g.fill();
        
        // 外圈光晕
        g.strokeColor = new Color(100, 255, 100, 100);
        g.lineWidth = 2;
        g.stroke();
        
        this.expOrbs.push(orb);
    }

    private updateExpOrbs(deltaTime: number) {
        if (!this.playerNode) return;
        const playerPos = this.playerNode.position;

        for (let i = this.expOrbs.length - 1; i >= 0; i--) {
            const orb = this.expOrbs[i];
            if (!orb.isValid) {
                this.expOrbs.splice(i, 1);
                continue;
            }

            const dist = Vec3.distance(playerPos, orb.position);
            
            // 磁吸范围检测
            if (dist < MAGNET_RANGE) {
                // 飞向玩家
                const dir = playerPos.clone().subtract(orb.position).normalize();
                // 距离越近飞得越快
                const speed = EXP_ORB_SPEED * (1 + (MAGNET_RANGE - dist) / 100); 
                orb.setPosition(orb.position.add(dir.multiplyScalar(speed * deltaTime)));
                
                // 吃到经验球
                if (dist < PLAYER_SIZE) {
                    this.gainExp(1);
                    orb.destroy();
                    this.expOrbs.splice(i, 1);
                }
            }
        }
    }

    private gainExp(amount: number) {
        this.currentExp += amount;
        if (this.currentExp >= this.maxExp) {
            this.levelUp();
        }
        this.updateExpUI();
    }

    // 当前显示的技能选项
    private currentOptions: SkillOption[] = [];

    private levelUp() {
        this.currentExp -= this.maxExp;
        this.playerLevel++;
        this.maxExp = Math.floor(this.maxExp * 1.5);
        this.playLevelUpEffect();
        
        // 显示升级面板
        this.showUpgradeOptions();
    }

    private showUpgradeOptions() {
        this.isPaused = true;
        this.upgradePanel.active = true;
        this.currentOptions = []; // 清空

        // 清理旧选项节点
        this.upgradePanel.children.forEach(child => {
            if (child.name.startsWith('Option')) child.destroy();
        });

        // 随机生成3个选项
        for(let i=0; i<3; i++) {
            const randomSkill = SKILL_POOL[Math.floor(Math.random() * SKILL_POOL.length)];
            this.currentOptions.push(randomSkill);
            
            // 创建可视化节点
            const btn = new Node(`Option_${i}`);
            this.upgradePanel.addChild(btn);
            btn.setPosition(0, 50 - i * 120, 0);

            // ... (复用之前的绘制逻辑)
            const g = btn.addComponent(Graphics);
            g.fillColor = new Color(60, 60, 60, 255);
            g.roundRect(-150, -50, 300, 100, 15);
            g.fill();
            g.strokeColor = randomSkill.color;
            g.lineWidth = 4;
            g.stroke();

            const nameNode = new Node('Name');
            btn.addChild(nameNode);
            nameNode.setPosition(0, 15, 0);
            const nameLabel = nameNode.addComponent(Label);
            nameLabel.string = randomSkill.name;
            nameLabel.fontSize = 30;
            nameLabel.color = randomSkill.color;

            const descNode = new Node('Desc');
            btn.addChild(descNode);
            descNode.setPosition(0, -20, 0);
            const descLabel = descNode.addComponent(Label);
            descLabel.string = randomSkill.desc;
            descLabel.fontSize = 22;
            descLabel.color = Color.WHITE;
        }
    }

    private applySkill(skill: SkillOption) {
        console.log(`✨ 选择了技能: ${skill.name}`);

        switch(skill.type) {
            case 'ATTACK':
                this.currentBulletDamage += skill.value;
                break;
            case 'SPEED':
                this.currentPlayerSpeed += skill.value;
                break;
            case 'BULLET_COUNT': // 射速
                this.currentFireRate *= skill.value;
                break;
            case 'BULLET_SIZE':
                this.currentBulletScale *= skill.value;
                break;
            case 'MULTI_SHOT': // 多重射击
                this.bulletCount += skill.value;
                // 增加一点散射角度，避免重叠
                this.spreadAngle += 0.05;
                break;
            case 'SPREAD': // 聚焦散射
                this.spreadAngle = Math.max(0, this.spreadAngle - skill.value);
                break;
        }

        // 恢复游戏
        this.isPaused = false;
        this.upgradePanel.active = false;
    }

    private updateExpUI() {
        if (this.expBarFillGraphics) {
            const progress = Math.min(1, this.currentExp / this.maxExp);
            const width = view.getVisibleSize().width;
            this.expBarFillGraphics.clear();
            this.expBarFillGraphics.fillColor = new Color(100, 255, 100, 255);
            this.expBarFillGraphics.rect(-width/2, -5, width * progress, 10);
            this.expBarFillGraphics.fill();
        }
        
        if (this.levelLabelComp) {
            this.levelLabelComp.string = `Lv.${this.playerLevel}`;
        }
    }

    private playLevelUpEffect() {
        // 简单的升级光环
        if (!this.playerNode) return;
        
        const ring = new Node('LevelUpRing');
        this.playerNode.addChild(ring);
        
        const g = ring.addComponent(Graphics);
        g.strokeColor = new Color(255, 255, 100, 255);
        g.lineWidth = 5;
        g.circle(0, 0, PLAYER_SIZE);
        g.stroke();
        
        // 扩散动画
        let scale = 1;
        const updateRing = (dt: number) => {
            scale += dt * 5;
            g.lineWidth = 5 * (2 - scale / 2); // 变细
            g.strokeColor = new Color(255, 255, 100, 255 * (1 - (scale - 1))); // 变淡
            
            g.clear();
            g.circle(0, 0, PLAYER_SIZE * scale);
            g.stroke();
            
            if (scale > 3) ring.destroy();
        };
        
        const listener = director.on(Director.EVENT_BEFORE_UPDATE, updateRing);
        setTimeout(() => {
            director.off(Director.EVENT_BEFORE_UPDATE, updateRing);
            if(ring.isValid) ring.destroy();
        }, 500);
    }

    // 爆炸特效
    private playExplosionEffect(position: Vec3) {
        const explosion = new Node('Explosion');
        this.gameLayer.addChild(explosion);
        explosion.setPosition(position);
        
        const graphics = explosion.addComponent(Graphics);
        graphics.fillColor = new Color(255, 200, 50, 255);
        graphics.circle(0, 0, 20);
        graphics.fill();
        
        // 动画：扩大并消失
        let scale = 1;
        const expandSpeed = 3;
        
        const updateExplosion = (deltaTime: number) => {
            scale += expandSpeed * deltaTime;
            graphics.clear();
            graphics.fillColor = new Color(255, 150, 50, Math.max(0, 255 - scale * 30));
            graphics.circle(0, 0, 20 * scale);
            graphics.fill();
            
            if (scale > 8) {
                explosion.destroy();
            }
        };
        
        // 注册临时更新
        const listener = director.on(Director.EVENT_BEFORE_UPDATE, updateExplosion);
        setTimeout(() => {
            director.off(Director.EVENT_BEFORE_UPDATE, updateExplosion);
            if (explosion.isValid) {
                explosion.destroy();
            }
        }, 200);
    }

    private updateEntropy(deltaTime: number) {
        // 自然衰减
        if (this.entropy > 0) {
            this.entropy -= ENTROPY_DECAY_RATE * deltaTime;
            if (this.entropy < 0) this.entropy = 0;
        }

        // 检查是否触发奇点
        if (this.entropy >= 100) {
            this.triggerSingularity();
        }
    }

    private updateUI() {
        // 更新计时器
        if (this.timerLabelComp) {
            const remaining = Math.max(0, GAME_DURATION - this.gameTime);
            const minutes = Math.floor(remaining / 60);
            const seconds = Math.floor(remaining % 60);
            this.timerLabelComp.string = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }

        // 更新熵值条
        if (this.entropyBarFillGraphics) {
            const progress = this.entropy / 100;
            this.entropyBarFillGraphics.clear();
            
            // 根据熵值状态改变颜色
            let color = Color.CYAN;
            let status = 'STABLE';
            
            if (this.entropy >= 70) {
                color = new Color(255, 50, 50); // 红色 - 混沌
                status = 'CHAOS';
            } else if (this.entropy >= 30) {
                color = new Color(255, 255, 50); // 黄色 - 活跃
                status = 'ACTIVE';
            }
            
            this.entropyBarFillGraphics.fillColor = color;
            this.entropyBarFillGraphics.rect(-200, -15, 400 * progress, 30);
            this.entropyBarFillGraphics.fill();
            
            // 更新状态文字
            if (this.statusLabelComp) {
                this.statusLabelComp.string = status;
                this.statusLabelComp.color = color;
            }
        }
    }

    // ============================================================================
    // 游戏状态
    // ============================================================================

    private triggerSingularity() {
        this.entropy = 100;
        this.gameOverLabel.active = true;
        const label = this.gameOverLabel.getComponentInChildren(Label);
        if (label) {
            label.string = '⚠️ SINGULARITY ⚠️\nEntropy 100%\nGame Over';
            label.color = new Color(255, 50, 50, 255);
        }
        this.isGameOver = true;
        console.log('💀 [GameRoot] 奇点爆发! 游戏结束!');
    }

    private gameOver() {
        this.isGameOver = true;
        this.gameOverLabel.active = true;
        const label = this.gameOverLabel.getComponentInChildren(Label);
        if (label) {
            label.string = `💀 GAME OVER 💀\nKills: ${this.killCount}\nTime: ${this.getFormattedTime()}\n\nClick to Restart`;
            label.color = new Color(255, 100, 100, 255);
        }
        console.log('💀 [GameRoot] 游戏结束! 击杀数:', this.killCount);
    }

    private victory() {
        this.isGameOver = true;
        this.gameOverLabel.active = true;
        const label = this.gameOverLabel.getComponentInChildren(Label);
        if (label) {
            label.string = `🎉 VICTORY! 🎉\nSurvived 25 Minutes!\nKills: ${this.killCount}\n\nClick to Play Again`;
            label.color = new Color(50, 255, 100, 255);
        }
        console.log('🎉 [GameRoot] 胜利! 存活25分钟!');
    }

    private restartGame() {
        // 重新加载场景
        director.loadScene(director.getScene().name);
    }

    private getFormattedTime(): string {
        const minutes = Math.floor(this.gameTime / 60);
        const seconds = Math.floor(this.gameTime % 60);
        return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    // ============================================================================
    // 动画效果
    // ============================================================================

    // 玩家空闲动画（轻微缩放呼吸效果）
    private updatePlayerAnimation(deltaTime: number) {
        if (!this.playerGraphics || this.isGameOver) return;

        this.playerAnimTime += deltaTime * 3;
        const scale = 1 + Math.sin(this.playerAnimTime) * 0.05;
        
        // 稍微改变颜色增加动感
        const hue = Math.abs(Math.sin(this.playerAnimTime * 0.5)) * 30;
        this.playerGraphics.fillColor = new Color(255, 255 - hue, 255 - hue, 255);
        this.playerGraphics.clear();
        this.playerGraphics.rect(-PLAYER_SIZE/2 * scale, -PLAYER_SIZE/2 * scale, PLAYER_SIZE * scale, PLAYER_SIZE * scale);
        this.playerGraphics.fill();
    }
}

// ============================================================================
// 数据组件 (用于保存子弹和敌人的状态)
// ============================================================================

// 使用 cc.Component 的正确方式
class BulletData extends Component {
    velocity: Vec3 = new Vec3(1, 0, 0);
    target: Node = null; // 追踪目标
}

class EnemyData extends Component {
    health: number = ENEMY_HEALTH;
}

// ============================================================================
// 使用说明
// ============================================================================

/**
 * 🎮 时空裂隙：25分钟 - 完整版 MVP
 * 
 * 这是一个纯代码驱动的游戏原型，无需任何编辑器配置！
 * 
 * 使用方法:
 * 1. 打开 Cocos Creator 3.x
 * 2. 新建一个空白项目
 * 3. 在 assets 目录右键 -> 创建 -> TypeScript -> 命名为 GameRoot
 * 4. 复制此文件全部内容覆盖
 * 5. 打开默认的 Main.scene (或新建场景)
 * 6. 选中 Canvas 节点，在属性面板添加组件 -> GameRoot
 * 7. 点击运行按钮!
 * 
 * 游戏操作:
 * - 左下角虚拟摇杆控制移动
 * - 自动射击最近的敌人
 * - 熵值条随杀敌增加，满值触发奇点爆发
 * - 存活25分钟获得胜利
 * 
 * 功能特性:
 * ✅ 完整的游戏循环
 * ✅ 敌人生成与AI追踪
 * ✅ 自动索敌射击系统
 * ✅ 熵值风险机制
 * ✅ 难度递增曲线
 * ✅ 游戏结束/胜利判定
 * ✅ 重新开始功能
 */
