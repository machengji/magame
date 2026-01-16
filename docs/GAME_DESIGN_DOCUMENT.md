# 《时空裂隙：25分钟》游戏开发文档

## 一、项目概述

### 1.1 游戏基本信息

| 属性 | 内容 |
|------|------|
| **游戏名称** | 时空裂隙：25分钟 (Time Rift: 25 Mins) |
| **游戏类型** | Roguelike 生存 / 弹幕射击 / 割草 |
| **开发引擎** | Cocos Creator 3.x |
| **运行平台** | 微信小游戏 |
| **操作方式** | 单手竖屏，虚拟摇杆控制移动，自动索敌射击 |
| **美术风格** | 赛博故障风 (Glitch Art) + 像素霓虹 |
| **核心 slogan** | "控制混乱，还是被混乱吞噬？" |

### 1.2 目标用户画像

- **核心用户**：Roguelike 爱好者、弹幕游戏玩家
- **泛用户**：通勤族、寻求解压体验的休闲玩家
- **用户特征**：碎片化时间、短平快体验、追求即时满足感

### 1.3 核心体验目标

- **爽感来源**：割草式击杀的反馈、熵值爆发的紧张感、技能 combo 的爽快感
- **紧张感来源**：熵值逼近 100% 的生存博弈、时间压力的推动
- **成就感来源**：存活 25 分钟的挑战、Build 构筑的深度、排行榜竞争

---

## 二、开发模式：纯代码驱动

### 2.1 核心理念

本项目采用**纯代码驱动 (Code-Driven Development)** 的开发模式，所有游戏元素（角色、敌人、UI、地图、特效）均由代码在运行时动态生成，无需在 Cocos Creator 编辑器中手动创建节点。

**对比传统开发模式：**

| 开发模式 | 传统方式 | 纯代码驱动方式 |
|----------|----------|----------------|
| **场景搭建** | 在编辑器中拖拽节点、设置属性 | 代码动态创建节点 |
| **资源引用** | 拖拽赋值、预设体关联 | 代码动态加载、实例化 |
| **调试流程** | 编辑器运行 → 切换代码 → 重复 | 修改代码 → 刷新即生效 |
| **版本控制** | 场景文件、Prefab 难以合并 | 纯代码，冲突易解决 |
| **自动化** | 需要手动配置触发器 | 代码统一管理游戏逻辑 |

### 2.2 适用场景

纯代码驱动模式特别适用于以下场景：

- **快速原型验证**：快速迭代核心玩法，无需美术资源
- **AI 辅助开发**：代码可被 AI 直接生成和修改
- **程序化生成**：关卡、敌人、掉落物可动态生成
- **极简工作流**：无需配置编辑器，降低协作成本

### 2.3 实施方式

1. **单入口架构**：仅需在场景中放置一个 `GameRoot` 节点，挂载主脚本
2. **运行时生成**：所有游戏元素在 `start()` 生命周期中动态创建
3. **统一管理**：游戏状态、对象池、资源管理全部集中于主脚本
4. **模块化设计**：每类元素（玩家、敌人、UI、弹幕）有独立管理模块

---

## 三、系统架构

### 3.1 核心模块划分

```
GameRoot (主控制器)
├── PlayerSystem (玩家系统)
│   ├── 移动控制
│   ├── 自动索敌
│   ├── 射击逻辑
│   └── 技能系统
├── EnemySystem (敌人生成系统)
│   ├── 生成器
│   ├── AI 行为
│   └── 碰撞检测
├── EntropySystem (熵值系统)
│   ├── 熵值计算
│   ├── 阶段判定
│   └── 全局效果
├── PhaseSystem (时空阶段系统)
│   ├── 阶段管理
│   ├── 规则切换
│   └── 效果应用
├── UISystem (UI 系统)
│   ├── HUD 显示
│   ├── 升级菜单
│   └── 设置面板
├── ObjectPool (对象池)
│   ├── 子弹池
│   ├── 敌人池
│   └── 特效池
└── SaveSystem (存档系统)
    ├── 本地存储
    └── 排行榜数据
```

### 3.2 文件结构

```
assets/
├── scripts/
│   ├── GameRoot.ts          # 主入口脚本
│   ├── core/
│   │   ├── Player.ts        # 玩家逻辑
│   │   ├── Enemy.ts         # 敌人逻辑
│   │   ├── Bullet.ts        # 子弹逻辑
│   │   └── Pool.ts          # 对象池
│   ├── systems/
│   │   ├── EntropySystem.ts # 熵值系统
│   │   ├── PhaseSystem.ts   # 时空阶段
│   │   ├── UISystem.ts      # UI 管理
│   │   └── SpawnSystem.ts   # 生成系统
│   ├── data/
│   │   ├── WeaponData.ts    # 武器数据
│   │   ├── EnemyData.ts     # 敌人数据
│   │   └── UpgradeData.ts   # 升级数据
│   └── utils/
│       ├── MathUtils.ts     # 数学工具
│       └── InputUtils.ts    # 输入工具
└── resources/
    ├── sprites/             # 临时占位精灵
    └── effects/             # 特效资源
```

---

## 四、核心玩法设计

### 4.1 基础战斗循环

```
入场 → 选择角色/武器 → 战斗开始
    ↓
移动走位 (虚拟摇杆) + 自动射击 (最近敌人)
    ↓
击杀敌人 → 获得经验/金币/熵值
    ↓
升级 → 三选一技能 → 构筑 Build
    ↓
存活 25 分钟 → 挑战 BOSS → 胜利
    ↓
死亡/失败 → 结算 → 天赋/角色解锁 → 再来一局
```

### 4.2 操作方式

| 操作 | 方式 | 说明 |
|------|------|------|
| **移动** | 虚拟摇杆 | 单手操作，左下角或任意位置拖动 |
| **射击** | 自动 | 自动锁定最近敌人，无需瞄准 |
| **技能** | 自动/点击 | 主动技能点击释放，被动自动生效 |
| **升级** | 点击选择 | 升级时弹出三选一界面 |

### 4.3 核心数值

| 属性 | 基础值 | 说明 |
|------|--------|------|
| **玩家移速** | 300 像素/秒 | 可通过装备/技能提升 |
| **子弹速度** | 800 像素/秒 | 基础值，随武器变化 |
| **攻击间隔** | 0.3 秒 | 每秒约 3 发 |
| **单局时长** | 25 分钟 | 胜利条件 |
| **平均击杀** | 3000-5000 | 整局总击杀数 |
| **熵值上限** | 100% | 满值触发不同效果 |

---

## 五、熵值博弈系统

### 5.1 系统概述

熵值是本游戏的核心创新机制，玩家需要在**风险与收益**之间做出博弈决策。

**核心机制**：
- 熵值从 0% 起始，随游戏进程自动增长
- 熵值影响游戏难度（怪物强度）和收益（掉落率）
- 熵值可通过特定行为降低，但需要付出代价
- 熵值达到 100% 触发"奇点爆发"

### 5.2 熵值来源

| 来源 | 熵值变化 | 频率/条件 |
|------|----------|-----------|
| **击杀敌人** | +0.1% | 每击杀一只 |
| **使用禁忌武器** | +0.5% | 每发子弹 |
| **拾取混沌晶体** | +10% | 地图随机刷新 |
| **时间流逝** | +0.5%/分钟 | 随时间自然增长 |

### 5.3 熵值消除

| 方式 | 熵值变化 | 条件/代价 |
|------|----------|-----------|
| **秩序灯塔** | -30% | 地图刷新，站桩 5 秒 |
| **时间自然衰减** | -0.1%/秒 | 极缓慢 |
| **看广告** | -100% | 紧急情况，每天 3 次 |

### 5.4 熵值阶段效果

| 熵值范围 | 阶段名称 | 难度变化 | 收益变化 | 特殊效果 |
|----------|----------|----------|----------|----------|
| **0-30%** | 稳定态 | 基础难度 | 基础掉宝 | 仅掉落金币 |
| **30-70%** | 活跃态 | 怪物攻速 +20% | 中等掉宝 | 掉落材料 |
| **70-99%** | 混沌态 | 全属性 +30% | 高掉宝 | 空间裂缝伤害、精英怪增多 |
| **100%** | 奇点爆发 | 极限难度 | 成功后神技 | 30 秒死斗模式 |

### 5.5 奇点爆发机制

**触发条件**：熵值达到 100%

**触发效果**：
- 屏幕背景变红，视觉警告
- BGM 切换至紧张变奏
- 周围生成大量自爆怪
- 倒计时 30 秒

**生存奖励**：
- 存活 30 秒：获得一个"规则篡改级"神技
- 熵值归零
- 奖励丰厚金币

**失败惩罚**：
- 直接游戏结束

---

## 六、时空阶段系统

### 6.1 阶段划分

将 25 分钟划分为 5 个独特的 5 分钟阶段，每阶段引入独特的物理规则变化。

| 时间段 | 阶段名称 | 规则变化 | 玩家应对策略 |
|--------|----------|----------|--------------|
| **0-5 min** | 平稳期 | 无特殊规则 | 快速发育，堆积数值 |
| **5-10 min** | 重力反转 | 掉落物向上飘动 | 顶着弹幕向上拾取 |
| **10-15 min** | 镜像世界 | 左右边界互通 | 利用边界远程打击/逃生 |
| **15-20 min** | 时间粘滞 | 静止时时间减慢 90% | 精细微操躲避弹幕 |
| **20-25 min** | 坍缩终焉 | 边界向中心收缩 | 在狭小空间决战 |

### 6.2 规则实现方式

#### 6.2.1 重力反转

```typescript
// 掉落物行为
update(deltaTime: number) {
    if (GamePhase === 'GRAVITY_INVERT') {
        // 向上飘动
        this.node.setPosition(
            this.node.position.x,
            this.node.position.y + 100 * deltaTime,
            0
        );
    }
}
```

#### 6.2.2 镜像世界

```typescript
// 边界检测
checkBounds(position: Vec3): Vec3 {
    if (GamePhase === 'MIRROR_WORLD') {
        const screenSize = view.getVisibleSize();
        if (position.x > screenSize.width / 2) {
            position.x = -screenSize.width / 2;
        } else if (position.x < -screenSize.width / 2) {
            position.x = screenSize.width / 2;
        }
    }
    return position;
}
```

#### 6.2.3 时间粘滞

```typescript
update(deltaTime: number) {
    if (GamePhase === 'TIME_LAG') {
        if (playerVelocity.length() === 0) {
            // 玩家静止时，时间减慢
            super.update(deltaTime * 0.1);
        } else {
            super.update(deltaTime);
        }
    }
}
```

#### 6.2.4 坍缩终焉

```typescript
update(deltaTime: number) {
    if (GamePhase === 'COLLAPSE') {
        const collapseSpeed = 10 * deltaTime;
        // 边界向中心收缩
        this.worldBounds -= collapseSpeed;
    }
}
```

---

## 七、角色与构筑系统

### 7.1 角色设定

#### 7.1.1 时空行者 (Time Walker)

| 类型 | 属性 |
|------|------|
| **定位** | 平衡型，适合新手 |
| **被动** | 经验获取 +10% |
| **主动技能** | **回溯** - 冷却 40 秒，回到 3 秒前状态 |

#### 7.1.2 熵能狂战 (Entropy Berserker)

| 类型 | 属性 |
|------|------|
| **定位** | 高风险高回报型 |
| **被动** | 熵值越高，伤害越高（每 1% 熵值 +1% 伤害） |
| **主动技能** | **过载** - 立刻 +30% 熵值，换取 10 秒无敌 + 攻速翻倍 |

#### 7.1.3 奇点观测者 (Observer)

| 类型 | 属性 |
|------|------|
| **定位** | 召唤/辅助型 |
| **被动** | 两只浮游炮，自动攻击最近敌人 |
| **主动技能** | **静止** - 冻结全屏敌人 3 秒 |

### 7.2 武器进化系统

采用"武器 + 被动 = 进化"的经典 Roguelike 逻辑。

| 基础武器 | + 被动道具 | = 进化武器 | 效果描述 |
|----------|------------|------------|----------|
| 相位手枪 | 全息透镜 | 量子波纹 | 子弹变波浪，穿透所有敌人 |
| 微型黑洞 | 反物质电池 | 视界吞噬者 | 永久存在的大黑洞，随玩家移动 |
| 无人机群 | 运算核心 | 蜂群思维 | 数量翻倍，组成激光网 |
| 激光匕首 | 推进器 | 光速处决 | 瞬移至敌人背后，必定暴击 |

### 7.3 技能升级

每次升级从 3 个随机选项中选择：
- **武器强化**：伤害 +20%、攻速 +15%、子弹大小 +25%
- **被动道具**：移速 +10%、经验 +15%、金币 +20%
- **特殊技能**：每 10 级解锁新主动技能

---

## 八、技术实现细节

### 8.1 对象池系统

为保证性能，所有高频创建/销毁的对象都使用对象池管理：

```typescript
class ObjectPool<T extends Node> {
    private pool: T[] = [];
    private factory: () => T;

    constructor(factory: () => T) {
        this.factory = factory;
    }

    get(): T {
        if (this.pool.length > 0) {
            return this.pool.pop()!;
        }
        return this.factory();
    }

    release(obj: T) {
        obj.active = false;
        this.pool.push(obj);
    }
}
```

**使用场景**：
- 子弹：同屏数百发，需频繁创建销毁
- 敌人：持续生成，快速死亡
- 特效：击杀特效、爆炸效果

### 8.2 自动索敌算法

```typescript
findNearestEnemy(): Node | null {
    let nearest: Node | null = null;
    let minDistance = Infinity;

    for (const enemy of this.enemies) {
        if (!enemy.isValid) continue;

        const distance = Vec3.distance(
            this.player.position,
            enemy.position
        );

        if (distance < minDistance) {
            minDistance = distance;
            nearest = enemy;
        }
    }

    return nearest;
}
```

### 8.3 碰撞检测优化

使用 Cocos Creator 内置物理引擎 + 手动距离检测：

```typescript
// 简单距离检测（用于大量子弹）
checkCollisionSimple(pos1: Vec3, pos2: Vec3, radius: number): boolean {
    return Vec3.distance(pos1, pos2) < radius;
}

// 复杂碰撞使用物理引擎
setupPhysics() {
    const collider = this.node.addComponent(BoxCollider2D);
    collider.size.width = this.size;
    collider.size.height = this.size;
    collider.group = this.group;
}
```

### 8.4 性能优化策略

| 优化项 | 策略 |
|--------|------|
| **渲染** | 使用 Graphics 绘制简单图形，避免 Sprite 开销 |
| **对象** | 对象池复用，禁用自动销毁 |
| **碰撞** | 简单物体用距离检测，复杂物体用物理引擎 |
| **列表** | 敌人/子弹数组遍历时倒序遍历，便于删除 |
| **更新** | 远离玩家的物体降低更新频率 |

---

## 九、开发路线图

### 阶段一：MVP 原型 (2 周)

**目标**：验证核心手感与性能

| 任务 | 内容 | 产出 |
|------|------|------|
| 项目初始化 | 创建 Cocos Creator 项目 | 基础项目结构 |
| 角色移动 | 虚拟摇杆控制移动 | 可移动的方块 |
| 自动索敌 | 最近敌人检测与射击 | 自动攻击逻辑 |
| 敌人生成 | 简单 AI 追踪玩家 | 会追着跑的敌人 |
| 性能验证 | 500 同屏不卡顿 | 性能测试报告 |

### 阶段二：核心系统 (3 周)

**目标**：完成玩法闭环

| 任务 | 内容 | 产出 |
|------|------|------|
| 熵值系统 | UI、计算、阶段判定 | 完整的熵值机制 |
| 升级系统 | 三选一界面 | 技能构筑入口 |
| 时空阶段 | 5 分钟重力反转效果 | 阶段切换逻辑 |
| 对象池 | 子弹/敌人池 | 性能优化完成 |
| UI 系统 | HUD、暂停、结算 | 完整 UI 流程 |

### 阶段三：内容填充 (4 周)

**目标**：游戏可玩性

| 任务 | 内容 | 产出 |
|------|------|------|
| 美术资源 | 像素画素材替换 | 正式视觉风格 |
| 武器系统 | 6 种基础武器 | 战斗多样性 |
| 被动道具 | 6 种被动效果 | Build 深度 |
| 进化形态 | 4 种武器进化 | 高阶爽感 |
| 刷怪配置 | 25 分钟刷怪表 | 关卡节奏 |

### 阶段四：商业化与调优 (2 周)

**目标**：上线准备

| 任务 | 内容 | 产出 |
|------|------|------|
| 广告接入 | 激励视频 SDK | 商业化基础 |
| 登录系统 | 微信登录 | 用户系统 |
| 新手引导 | 第一局强制引导 | 降低流失 |
| 数值调整 | 难度曲线优化 | 良好体验 |
| Bug 修复 | 全面测试 | 稳定版本 |

---

## 十、MVP 开发计划

### 10.1 第一步：纯代码实现角色控制 + 熵值 UI

**最小可行目标**：
- 一个可移动的白色方块（玩家）
- 左下角虚拟摇杆控制移动
- 屏幕下方熵值条（随时间自动增长）
- 熵值满时游戏结束

**核心脚本**：`GameRoot.ts`

**功能模块**：
```
GameRoot
├── createPlayer()     // 创建玩家方块
├── createJoystick()   // 创建虚拟摇杆
├── createEntropyUI()  // 创建熵值条
├── bindInputEvents()  // 绑定触摸/鼠标事件
└── update()           // 游戏循环
```

### 10.2 第二步：添加敌人生成

- 创建红色方块敌人（只会追踪玩家）
- 简单的碰撞检测
- 击杀获得经验
- 熵值随击杀增加

### 10.3 第三步：完善核心循环

- 升级系统（三选一）
- 时空阶段切换
- 胜/败条件判定

---

## 十一、资源需求

### 11.1 美术资源清单

| 类型 | 数量 | 说明 |
|------|------|------|
| **玩家角色** | 1-3 个 | 不同角色皮肤 |
| **敌人类型** | 8-10 种 | 普通、精英、BOSS |
| **武器特效** | 6 种 | 不同武器视觉表现 |
| **UI 元素** | 20+ 个 | 图标、边框、背景 |
| **环境背景** | 5 套 | 不同阶段背景 |
| **特效** | 15+ 种 | 击杀、爆炸、升级 |

### 11.2 音效资源清单

| 类型 | 数量 | 说明 |
|------|------|------|
| **背景音乐** | 5 首 | 不同阶段 BGM |
| **音效** | 30+ 个 | 射击、击杀、升级 |
| **语音** | 10+ 条 | 角色语音、提示 |

---

## 附录 A：核心代码结构示例

### A.1 主入口脚本框架

```typescript
import { _decorator, Component, Node, Graphics, Color, UITransform, Label, input, Input, EventTouch, Vec2, Vec3, view, director, Size } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('GameRoot')
export class GameRoot extends Component {
    // 核心状态
    private isGameOver: boolean = false;
    private entropy: number = 0;
    private gameTime: number = 0;

    // 节点引用
    private playerNode: Node = null;
    private joystickNode: Node = null;
    private joystickHandle: Node = null;
    private entropyBarFill: Node = null;

    // 运行时数据
    private playerDirection: Vec3 = new Vec3();
    private isTouching: boolean = false;

    start() {
        this.createPlayer();
        this.createUI();
        this.createJoystick();
        this.bindInputEvents();
    }

    update(deltaTime: number) {
        if (this.isGameOver) return;

        this.updatePlayerMovement(deltaTime);
        this.updateEntropy(deltaTime);
        this.updateUI();
    }

    // ... 具体实现
}
```

### A.2 虚拟摇杆实现

```typescript
private onTouchMove(event: EventTouch) {
    if (!this.isTouching || this.isGameOver) return;

    const location = event.getUILocation();
    const screenSize = view.getVisibleSize();

    // 计算摇杆位置和方向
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
            normalizedX = (deltaX / distance);
            normalizedY = (deltaY / distance);
        } else {
            normalizedX = deltaX / maxRadius;
            normalizedY = deltaY / maxRadius;
        }
    }

    // 更新摇杆手柄和玩家方向
    this.joystickHandle.setPosition(normalizedX * maxRadius, normalizedY * maxRadius, 0);
    this.playerDirection.set(normalizedX, normalizedY, 0);
}
```

---

## 附录 B：术语表

| 术语 | 英文 | 定义 |
|------|------|------|
| **熵值** | Entropy | 本游戏核心机制，代表混乱程度 |
| **奇点** | Singularity | 熵值 100% 时的爆发状态 |
| **时空阶段** | Time Phase | 每 5 分钟变化的游戏规则 |
| **Build** | Build | 角色装备和技能的组合配置 |
| **对象池** | Object Pool | 复用游戏对象以优化性能的技术 |
| **割草** | Mow/Paradise | 形容大量敌人被快速击杀的爽感 |

---

*文档版本：1.0*  
*最后更新：2024 年*  
*项目状态：开发中*
