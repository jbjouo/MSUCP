# MSUCP — Claude Code 專案指引

著重「資料模型」與「不變的慣例」。細節實作請直接讀 code。

## 專案總覽

**MapleStory Universe (MSU)** 輔助工具:角色 + 聯盟戰地 + 圖鑑 + Hyper Stat / 裝備管理 / 戰鬥力計算 / 戰鬥模擬。

- Stack: **Vue 3 (Composition API, `<script setup>`) + Vite + vue-router + vue-i18n**
- SPA,`createWebHistory`(無 `#`)
- 資料持久化:**瀏覽器 localStorage**(每子系統一個 key)

啟動 `npm install && npm run dev`;驗證 `npx vite build`。

## 路由

| path | page | 說明 |
|---|---|---|
| `/character` | `CharacterPage.vue` | 角色 + Link Skill + 聯盟戰地 + 圖鑑 + Hyper Stat + ARC + 寵物 + 內潛 + V 矩陣 |
| `/equipment` | `EquipmentPage.vue` | 裝備 + 背包 + 匯入/匯出 |
| `/cp` | `CpCalculatorPage.vue` | 戰鬥力計算(主要工作面板) |
| `/battle` | `BattlePage.vue` | 戰鬥模擬 |

## 核心資料模型

### `items.json` — 裝備模板 (`src/data/items.json`)

僅存**基礎數值**,使用者強化狀態放 entry 實例。

```jsonc
{
  "id", "apiItemId",
  "name", "nameEn?",
  "type": "weapon | hat | top | bottom | shoes | glove | cape | shoulder | belt | pocket | ring | pendant | earring | eye | face | emblem | badge | medal | secondary | overall | star | arrow | bullet",
  "subType", "level", "req?", "classes", "maxStars?", "attackSpeed",
  "stats": { "atk?", "matk?", "str?", "moveSpeed?", "jump?", "hpPct?", "mpPct?", ... },
  "dayBonus?": { "day": 0-6, "stats": { "ignoreDef": 10 } },
  "imageUrl"
}
```

- `apiItemId`: MSU Open API 的數字 item ID,用於 API 查詢與套裝比對
- `classes`: 對應 `combatClass`(warrior/magician/bowman/thief/pirate),跨大類共用
- `dayBonus`: 七日勳章專用,`day` = `Date.getDay()`(0=Sun),當天才生效
- `maxStars` 用 `common.maxStarforce` 判斷(不用 `enableStarforce`)
- `noEnhance: true` — unmintable(`mintable: false`)道具**完全不可強化**(星力/星火/潛能/附加潛能全關);同時 `maxStars` 明寫 0(缺省會 fallback 等級上限)。UI 不顯示編輯按鈕、loadState / 匯入一律清空強化欄位
- **禁用** `rarity` 欄位

#### 創世武器 (Genesis) 專用欄位

```jsonc
{
  "fixedStars": 22,                    // 固定星力,不可調整
  "luckyItem": true,                   // 幸運道具(套裝 +1)
  "bonusTiersTable": "genesis",        // 指定星火查表(NAMED_BONUS_TIERS)
  "equipSkill": { "finalDmg": 10 },   // 裝備自帶技能 → 納入 breakdown
  "defaultPotentialTier": "rare",      // 新增時自動隨機產生潛能
  "defaultBonusPotentialTier": "rare"  // 新增時自動隨機產生附加潛能
}
```

- `fixedStars`: `clampStars()` 直接回傳此值;`setStars()` 拒絕修改;UI 顯示但鎖定
- `luckyItem`: 幸運道具,穿戴後對符合 type 的套裝 +1 件數(需套裝已達 ≥3 件)
- `bonusTiersTable`: 星火查表 key,對應 `bonusStatsTiers.js` 中的 `NAMED_BONUS_TIERS`
- `equipSkill`: 裝備自帶技能,key/value 納入 CP breakdown(如 `finalDmg: 10`)
- `defaultPotentialTier` / `defaultBonusPotentialTier`: `addToInventory()` 時依 weight 加權隨機產生

#### 技能戒指 (Skill Ring)

```jsonc
{
  "skillRing": "active | passive",   // 主動或被動技能戒指
  "skillMaxLevel": 6,                // 技能等級上限
  "skillEffect": {                   // CP toggle 效果
    "skillId": 80001455,
    "name": "Ring of Restraint",
    "base": { "atkPct": 0 },
    "perLevel": { "atkPct": 17 },
    "temporary": true                // 臨時 buff（CD > 持續時間）
  }
}
```

- `skillRing` slot 位於 Row 1 Col 2（ring4 和 hat 之間），`skillRingOnly: true`
- 一個角色最多 1 active + 1 passive 技能戒指
- `skillLevel` 存在 entry，編輯器有等級選擇 tab
- CP 面板：常駐效果顯示在技能欄，臨時效果顯示在「臨時增益」欄
- **臨時增益開關(`_temporary` buff / `skillEffect.temporary` 戒指)只影響 CP 頁**:`useCpDamage`(戰鬥模擬讀的那份)一律略過,兩者獨立
- Totalling Ring 為施放當下快照:只納入**比戒指早開啟**的臨時增益(`useCpToggles.activationOrder`),常駐來源一律納入;臨時增益欄以角標數字顯示開啟順序
- MWGB 臨時增益:主屬 = floor(AP × floor(楓葉% × 增幅%/100)/100),**一般 flat、會吃主屬 %**(同楓葉祝福),需楓葉祝福開啟;Damage 17+0.5/lv;等級讀 V 矩陣
- Weapon Jump 系列：`statKey` + `weaponJumpStat`，依武器 ATK/MATK（取較高）動態計算
- Totalling Ring：`totalStatPct`（每級 0.3%），主屬 +floor((STR+DEX+INT+LUK **最終值**總和) × 倍率%),加值**會被主屬 % 放大**(實測,非 fixed);於 breakdown 結尾(所有來源加總後)計算,`useCpDamage` 與 `CpCalculatorPage` 兩處皆有

#### Unchained 裝備

```jsonc
{
  "unchainedTiers": [
    { "level": 30, "stats": { "matk": 93 } },
    { "level": 100, "stats": { "int": 5, "matk": 157 } }
  ],
  "noBonusStats": true
}
```

- `unchainedTiers` — stats 依角色等級切換（不累加，該階段就是完整數值）
- Lv100+ 解鎖星力（maxStars: 15），星力有正常加成
- `noBonusStats` — 不可星火
- CP 武器差值：`unchainedTiers` 的武器免除差值計算，額外 +12 ATK/MATK

#### 裝備欄位 (`equipmentSlots.js`)

- 5 × 6 grid,`projectile` slot (`conditional: true`) 位於 Row 6 Col 2(腰帶下方)
- 僅當前職業有 `projectile` 屬性時顯示,label 依 type 動態切換(飛鏢/箭矢/子彈)
- `PROJECTILE_TYPES = ['star', 'arrow', 'bullet']`
- 多槽部位(戒指/項鍊)目標槽:`candidateSlots(item)`(useEquipment)為穿戴與 tooltip CP 比較**共用**順序 — 同種技能戒指已穿 → 只能換該槽;否則最下面的空槽優先,其後已裝備槽由下而上(**編號也由下而上:ring1 / pendant1 在最下面**);滑鼠中鍵切換(`compareStep`,重新 hover 歸零),未選槽時點擊即穿到當前比較對象

### Entry (`useEquipment.js`)

```js
state.entries[uid] = { itemId, stars, bonusStats?, potential?, bonusPotential? }
state.inventory = [uid, ...]
state.equipped  = { [slotKey]: uid | null }
```

- `importEntries(entries, inventory)`:將裝備加到當前角色背包(不建新角色)
- 儲存 key:`msucp.char.<charId>.equipment.v3`

### 時裝期限屬性 (`useCosmetic.js`)

- 裝備頁左欄 tab「裝備 / 時裝期限屬性」:後者以 `CosmeticAttrPanel` 取代裝備欄,背包不變;**不收錄時裝道具本身**
- 時裝 API 分類:`Item > Decoration > Outfits > <部位>`(stats 全 0,無數值)— 不進 items.json
- `COSMETIC_ATTRS`(`constants/cosmetic.js`):依部位固定一種屬性,`state.attrs[slot]` 存已抽選數值(下拉選單),
  帽子=全屬性 / 套服=無視防禦 / 武器=ATT+MATK / 披風=Boss / 臉飾=爆擊率 / 眼飾=一般怪傷;納入 CP breakdown

### 公會技能 (`guildSkills.js`)

- 角色頁技能分頁:祝福技能下、V 矩陣上(`GuildSkillPanel`)
- `normal`(普通,被動,14 項,**目前隱藏** — `GUILD_VISIBLE_GROUPS` 只有 noble,資料未齊;skillId 91000026~44 有新舊兩版):依公會等級 `guildLevel` 分欄(Lv1×3 / 5×3 / 10×2 / 15×2 / 20×2 / 25×2;Lv30 不收錄);填等級即進 CP breakdown(兩處:`useCpDamage` + `CpCalculatorPage`)
- `noble`(貴族,buff):Boss Slayers 91001022 / Undeterred 91001023 / For the Guild! 91001024 / Hard Hitter 91001025,Master 15、每級 +2%(首領 / 無視防禦 / 傷害 / 爆傷);`GUILD_NOBLE_BUFFS` 併入 `COMBINED_BUFFS` 末端,`guild: true`;等級 > 0 才顯示於增益欄(Combat Orders 之後),等級 0 時即使開關開著也不生效
- 效果寫 `effect(lv) → { key: value }`;**一律不計入戰鬥力,只增加數值**(cpExclude,貴族 buff 不在 `CP_SKILL_ALLOWLIST`);`icon: null` 顯示佔位框
- 圖示:`public/skills/guild/<skillId>.png`

## 職業系統 (`src/constants/jobs.js`)

三層架構:

- **classGroup**: 大類(explorer / cygnus / resistance / heroes / flora / anima)
- **combatClass**: 職業分類(warrior / magician / bowman / thief / pirate)
- **job key**: 具體職業(archmageFP / shadower / nightwalker / buccaneer / adele / hoyoung ...)

```js
{ key: 'cygnus', classGroup: 'cygnus', jobs: [
  { key: 'nightwalker', primary: 'luk', combatClass: 'thief', linkSkill: 'cygnus_blessing', projectile: 'star' },
]}
```

- 裝備 `classes` 和 CatalogPicker 過濾皆使用 `combatClass`
- `combatClassOf(jobKey)` 取得職業分類
- `projectileTypeOf(jobKey)`:回傳 `star` / `arrow` / `bullet` / `null`(特殊裝備欄位)

## 星力 (`starForce.js`)

等級級距 × 部位類別;`STAR_SETTABLE_CAP=23`。

| 等級段 | 武器 | 防具/手套/飾品 |
|---|---|---|
| Lv100 | 全屬 +2/+3 | 同 |
| Lv130 | 16-20★ 完整 | 同 |
| Lv140 | 16-22★ 完整(全屬+9/星, ATT: 8/8/9/10/10/11/12) | 16-23★ 完整 |
| Lv150 | 16-23★ 完整 | 同 |
| Lv160 | 16-23★ 完整 | 16-25★ 完整 |
| Lv200 | 武器完整;防具/手套/飾品 +15 屬性, ATT 12-21 | 同 |

## 星火 (`bonusStatsTiers.js`)

武器 ATT/MATK 星火公式(Lv120-159 Normal Weapons):
```
ceil(base × %)  百分比 = [4%, 8%, 12%, 17.6%, 24.2%, 31.944%, 40.9948%]
```

- 已建表:Lv140 / Lv150 / Lv160(AbsoLab,公式 5/10/15/22/30.25/39.93/51.2435%) / Lv200(Arcane Umbra) / Lv200 Genesis
- 具名表:`NAMED_BONUS_TIERS` — item 設 `bonusTiersTable: "genesis"` 則優先使用對應表
- 表中找不到的 base 值 → `computeFlameByFormula()` 自動計算
- `weaponBonusTiersFor(item, statKey)`:具名表 → 等級表 → 公式 → null(自由輸入)
- CP 基準武器(`JOB_CP_REFERENCE_WEAPON`):法師=wand(含龍魔導士 evan)/ nightwalker,nightlord=claw / shadower=dagger / paladin=two_handed_sword(雙手劍,目前只有 Lv200 = 295,待實測)/ corsair=gun(目前只有 Lv200 = Arcane Umbra Pistol 216)/ darkKnight=spear(槍;矛 polearm 同樣換算到槍 → 弓,假設兩者遊戲內 CP 相同,待實測;spear 表 150=171 / 160=205 / 200=295)
- **創世武器**(`bonusTiersTable: 'genesis'`)改比**創世模板**:`NAMED_REFERENCE_WEAPON_DATA.genesis`(弓 318 = Genesis Bow 1452266 為通用基準;wand 400 / staff 406 / shining_rod 400 / dagger 318 / claw 172),星火查創世表;`jobCpReferenceWeapon` / `universalBowReference` 第 3 參數傳 `item.bonusTiersTable`
- `REFERENCE_WEAPON_DATA` 等級檔:150 / 160(AbsoLab;bow=192)/ 200 / **98(unmintable 商店檔:wand=Dimon Wand 69/113;bow 基準=90 ATK,同 key 98 與 100 各一筆,100=White Nisrock 95)** — Lv98 wand 穿戴者經 key 98 對到同檔 1.3 基準弓

## 套裝 (`itemSets.js`)

- 成員可預先寫入(items.json 尚未新增的裝備),未來加入時自動配對
- `fetch-items.mjs --append` 新增裝備時自動查 API set → 比對 itemSets.js → 插入成員
- 若 set 不存在,輸出完整 set 資訊(成員、效果)供手動新增
- **group 成員**:多選一(如 Cursed Spellbooks),`{ group: true, nameKey, type, ids: [...] }`
  - 套裝計數時 group 中多件只計 1 件
  - 套裝面板合併為一行顯示
- 已建立套裝:Root Abyss (法師/盜賊) / Pitched Boss / AbsoLab (法師/盜賊) / Seven Days / Boss Accessory / Ifia's Treasure / Arcane Umbra (5 職業) / Raven Horn / Royal Von Leon (法師) / Dragon Tail (法師) / 4th Magician (Blue Varr 系列, unmintable)
- `SET_FILTER_GROUPS`(itemSets.js)— 新增裝備 dialog 的套裝快捷篩選分組(中文俗稱走 i18n `itemSet.filter.*`:深淵/航海/神秘/漆黑/boss飾品/七日怪公/依菲雅/獅子/女皇/100系統/其他);「女皇」= Lv140 套裝總稱,未來 140 等 set 歸此組;dialog 另有職業互斥篩選排(全職業 + 5 類)

### 幸運道具 (Lucky Item)

- 裝備設 `luckyItem: true` 即為幸運道具(如 Chaos Vellum Helm、Genesis 武器)
- 穿戴幸運道具時,對已達 ≥3 件的套裝且該套裝包含同 type 成員 → 件數 +1
- **全身僅一件生效**:即使多件幸運道具能觸發不同套裝,也只有最高優先的那一件生效
- 優先級:`hat > weapon`(`LUCKY_PRIORITY` in `itemSets.js`)
- `determineActiveLuckyItem(equippedItems)`:依優先級找出能對至少一個套裝貢獻的最高優先幸運道具
- `countActiveSet(set, equippedItems, activeLucky)`:計算套裝件數,含幸運道具加成
- 套裝面板中,被幸運道具替代的成員以**黃色字**顯示幸運道具名稱

## 子系統

每子系統自有 `src/constants/<name>.js`(資料)+ `src/composables/use<Name>.js`(狀態):

| 子系統 | 資料 | composable | 儲存 key |
|---|---|---|---|
| 星力 | `starForce.js` | — | — |
| 潛能 | `potentials.js` | — | — |
| 附加潛能 | `bonusPotentials.js` | — | — |
| 星火 | `bonusStatsTiers.js` | `useEquipment.js` | — |
| 套裝 | `itemSets.js` | — | — |
| Link Skill | `data/linkSkills.js` | `useLinkSkills.js` | `msucp.linkSkills.applied.v3` |
| NFT 圖鑑 | `collection.js` | `useCollection.js` | `msucp.collection.v1` |
| 聯盟戰地 | `legion.js` + `puzzle.js` | — | `msucp.legion.v1` / `msucp.puzzle.v1` |
| 超技能 | `hyperSkills.js` | `useHyperSkills.js` | `msucp.hyperSkills.v1` |
| Hyper Stat | `hyperStat.js` | `useHyperStat.js` | `msucp.hyperStat.v1` |
| 秘法符文 | `arcaneSymbols.js` | `useArcane.js` | `msucp.arcane.v1` |
| 寵物 | `pets.js` | `usePet.js` | `msucp.pet.v1` |
| 內潛 | `innerPotential.js` | `useInnerPotential.js` | `msucp.innerPotential.v1` |
| V 矩陣 | `vmatrix.js` | `useVMatrix.js` | `msucp.vmatrix.v1` |
| 時裝期限屬性 | `cosmetic.js` | `useCosmetic.js` | `msucp.char.<id>.cosmetic.v1` |
| 公會技能 | `guildSkills.js` | `useGuildSkills.js` | `msucp.char.<id>.guildSkills.v1` |
| 活動 (Alliance Boost Buff) | `event.js` | `useEvent.js` | `msucp.char.<id>.event.v1`(`{ <效果id>: lv }` 各自 Stage 0~5;skillId 80003189~98;10 效果全收,**共用 280 Boost Points**,每升一階另付 4/6/15/30/50 點(滿階 105);Arcane Power 不進 breakdown,`arcBonus` 併入 `useEnemySettings` 玩家 ARC) |
| 戰鬥記錄 | — | `useBattleRecord.js` | `msucp.char.<id>.battleRecord.v1` |

## CP 計算 (`CpCalculatorPage.vue`)

### Breakdown 管線

所有來源收斂到每個 stat key 的 `{ flat: [], pct: [] }`,順序:

1. 角色 base(主屬 Lv 公式、HP/MP、critRate 保底 5%)
2. 已裝備裝備(base + star + bonusStats + potentials + bonusPotentials + dayBonus + equipSkill)
3. 套裝加成(含幸運道具 +1)
4. 稱號(TITLE,互斥)
5. 技能 SKILL / Buff / 圖鑑 / 聯盟 / Hyper Stat / 秘法 / 內潛 / V 矩陣 / Link Skill / 寵物

- buff 設 `hidden: true` → 增益欄隱藏且不生效(保留定義);目前:Gold Richie Resort VIP / Golden Radiance(活動結束)
- **真 / 假技能**:職業本體技能(有 `jobs` 且有 `cp.group`,與共用 Decent / 裝備版同組互斥)在增益欄左下角顯示青色三角 + tooltip「職業本體技能」(`isGenuineBuff`);選取狀態仍是金框,兩者不衝突

### MULTIPLICATIVE_KEYS

- `ignoreDef / damageTaken` 走 `1 − Π(1 − x/100)`
- `finalDmg` 走 `Π(1 + x/100) − 1`(**所有終傷來源皆相乘,不存在相加**)

### ATT STATS 公式

```
base = (4 × 主屬 + 副屬) × ATT/100 × 武器常數
fm   = Π(1 + 終傷來源% / 100)       ← 各來源相乘
basic = base × (1 + Damage%/100) × fm
boss  = base × (1 + (Damage% + Boss Dmg% + 對異常狀態怪物傷害%)/100) × fm   ← 內潛 abnormalMobDmg 等同 B 傷(不進 CP Zone 5)
```

### CP 公式(6 個乘區)

```
Zone 1 = (4 × 主屬 + 副屬) / 100
Zone 2 = ATT (僅 flat)
Zone 3 = 1 + ATT% / 100
Zone 4 = (135 + 爆擊傷害%) / 100
Zone 5 = (100 + Damage% + Boss Damage%) / 100
Zone 6 = Π(1 + 裝備終傷來源% / 100)  ← 僅含非 cpExclude 的 finalDmg(裝備 equipSkill)
CP = floor(Zone1 × (Zone2 × Zone3 − 差值) × Zone4 × Zone5 × Zone6)
```

### 戰鬥記錄 (`useBattleRecord.js`)

- 「開始測量並記錄」每秒快照 buff 帶來的屬性變化量
- 記錄 key: `str/dex/int/luk/atk/matk/dmgPct/bossDmg/finalDmgPct/ignoreDef/critRate/critDmg`
- CP 面板開關(僅 archmageFP):用平均值重算 ATT STATS 顯示差異,不影響 CP
- `ignoreDef` 使用 `combineIgnorePct` 相乘合併

## 戰鬥模擬 (`BattlePage.vue`)

`requestAnimationFrame` 逐 frame 推進;引擎唯一入口 `advanceTo(elapsed)` 純虛擬時間驅動。

- **職業白名單**:`BATTLE_JOBS`(`router/index.js` 匯出,Sidebar 共用)— 目前 archmageFP / luminous
- **加速**:`fastForward()` 以固定步長 (1000/60ms) 同步推進到結束(壓縮到 1 秒內);進行中可按「⏩ 加速完成」
- **seed**:每次 start() 自動換新(否則同 seed 重播讓機率型觸發看似必中);`setSeed(n)` 手動設定後鎖定可重現
- **因果順序**:先命中 → 上狀態 → 增傷。延遲火球型的 DoT 延後到「第一顆命中」才註冊(`pendingBurnStarts`,tick 順序 processOrbHits → pendingBurnStarts → burnTicks);同批第一顆不吃自身 DoT 觸發的 BM/Fervent
- **火球 FD**:uniform 延遲火球的全額 FD 歸「最早命中」那顆(非生成順序),避免吃到後續火球疊起的 buff
- `orbs.rollBuffTriggers` — 每顆火球命中各 roll 1 次攻擊觸發型 buff(DoT Punisher → Arcane Aim)
- `sim.hitLog: true` — 逐擊傷害紀錄 debug(技能詳情表出現「傷害明細」dialog,FD 分組摘要+逐筆);平時關閉
- 單次施放測試:`TEST_CAST_SKILL_IDS`(BattlePage)依當前職業過濾;主擊乘區逐項展開(bossBase 組成 + 上下限)、buff 終傷乘區逐項來源(`currentBonuses` 的 `collectSources`)
- 機制 debug 面板(Ignite / Meteor 追蹤)依 `mechanicsForJob` 有無對應設定顯示

### 主教 (bishop) 戰鬥模擬現況

- 已收錄:**Angel Ray**(4轉填充技 225%×14,attackSpeed8=630ms 實測;命中 debuff = procOnHit + `procFromSkillIds` 限定,終傷 +2%/層×5×20s)、**Benediction**(V 1技,activeToggle:全等級固定 +5% 終傷 + INT 快照 `statScaledFinalDmg`,時長 30+floor(lv/2)s `durationFloor`,開場靠後 1300ms 待實測)
- 共用已涵蓋:Infinity(已移至 `_shared/class-groups/adventurer-mage/4th.js`,數值與火毒相同)、Arcane Aim、Unreliable Memory、Mana Overload(`requiresVmatrixLevel`:面板 0 不啟用)、MWGB、Empirical Knowledge
- 屬性無視:`ELEM_IGNORE_BY_JOB.bishop = 10`(Righteously Indignant hyper 被動 Elemental Resistance −10%)
- **待收錄**:Big Bang / Genesis(4轉 CD 技)、Bahamut(召喚)、Heaven's Door(hyper)、V 技能 2~4 技(Angel of Balance / Divine Punishment / Peacemaker)、Ethereal Form、Righteously Indignant 模式切換(Heal→Angelic Wrath 等 Vengeance 技能組)
- 技能資料來源:`scripts/skill-db/bishop/`(角色 CHARd0iro1tv0s2s73a65kqg)已建全;圖示 74 張已下載至 `public/skills/bishop/`

### 夜光 (luminous) 戰鬥模擬現況

- **CP 技能已建立**:被動 9 項 + buff 2 項 + toggle 2 項(Dark/Light Affinity,cpExclude)+ 臨時 buff 1 項(Heroic Memories)
- **光暗狀態鏡 UI**:BattlePage 右側，SVG 法陣外圈 + 月食侵蝕球體 + 平衡左暗右光分色
  - 狀態:`mirrorState`(light/dark/equilibrium)、`mirrorEnergy`(0~10000)、`mirrorEqRemaining`
  - 待技能新增時與引擎 tick 連動
- **待收錄**:Reflection / Apocalypse / Ender(攻擊技能)、Dark Crescendo(疊層 buff)、Equilibrium Liberation
- 技能資料來源:`scripts/skill-db/luminous/`(角色 CHARd2mtackns5us738m6f6g)

### 職業過濾與機制設定

- 引擎只排程**當前職業**的 sim 技能:`simSkillsForJob(jobKey)`(查 `JOB_SKILL_REGISTRY`,無資料回空)
- 職業專屬機制放 `jobs/<job>/mechanics.js`,registry entry 加 `mechanics` 欄位;無設定的職業自動跳過:
  - `finalAttack` — 施放時機率追打(Meteor Shower)
  - `ignite` — 指定屬性技能施放時機率生成火牆 DoT(`triggerElement` / `excludeSourceIds`)
  - `dotPassive` — 場上 DoT ≥1 主擊終傷 + DoT 時長倍率(Burning Magic)
  - `poisonRegion` — 毒池生成/引爆/補毒量化模型(Creeping Toxin;規格見 `POISON_REGION_SPEC.md`):
    全域判定網格 ψ+n×0.922s、引爆=火屬攻擊的**命中時點**(延遲火球取每顆 orb fireAt)、
    每週期只取第一個引爆、補毒=死區後第一個判定、左右池累積 ±drift/2 網格偏移(不可鎖同相)、
    0.4s 連鎖爆炸 ×0.40;毒池 DoT 走 burn 管線(`fixedDuration` 不吃時長加成)
  - `firstCastDebugSkillId` — debug 首次施放 snapshot 目標
- 召喚/場地技能以 `sim.recastIntervalSec` 控制再施放週期(UI CD 面板仍顯示遊戲 CD)
- `sim.recastReplaces: '<fillerId>'` — 開場即施放;到期後只在「本槽原本要放指定填充技、且插入後僅推遲該填充技」的靜默視窗頂替(寧可晚放,絕不影響現有循環)
- `battle.source: 'skillCast'` — 施放型 buff 顯示鏡像:emitCast 驅動 buff 欄位倒數(純顯示,無數值效果)
- 召喚物時長:`totem.durationSec × (1 + statTotal('summonDuration')/100)`(聯盟槍神等);只增時長,不改補放週期 — 多出的時長是找空檔的緩衝;`burn.durationFromTotem` 讓毒池 DoT 跟隨圖騰有效時長
- `sim.channel` — 變身連擊型(Elemental Fury):施放後玩家自由,攻擊 tick 以固定頻率走 pendingOrbHits(Ignite/毒池引爆 per-tick;Meteor Shower 僅施放當下 roll 一次);`suppressAuraIds` 技能期間抑制指定 aura(Ifrit,已掛 DoT 照常跳到自然到期);`requiresSkillEnabled` 前置技能被停用時不排程
- `sim.requiresBuffStacks: { buffId, min, orMax }` — buff 層數施放門檻(EF 需 Fervent ≥5 或滿層);`recastReplacesFirstCast` 讓首次施放也走填充技槽頂替
- `sim.pulses` — 週期爆炸型(Poison Chain):施放後每 `intervalMs` 排 1 次爆炸共 `count` 次,傷害走 `detonation.damage` + `stackBonus`×疊層(第 k 爆 = min(maxStacks, k−1) 層;皆依 V 等級縮放);爆炸不觸發 FA / 不計 useCount;對單打不到全場 17 次上限 → 無額外終爆
- 引擎 (`useBattleSim`) 不得出現職業技能字面 ID;新機制一律走 mechanics 設定

### Infinity (魔力無限)

- `tickIntervalSec: 6` — 固定 6 秒跳一次增傷(不再使用伺服器延遲模擬)
- 波動記憶(Unreliable Memory)透過 `mirror: 'infinity'` 自動複製相同設定

| composable | 職責 |
|---|---|
| `useCpDamage` | breakdowns / statTotal / attStatsInfo / cpZones,CP 頁與戰鬥頁共用 |
| `useBattleSim` | 模擬主控;`setCallbacks(onTick, onStop)` 供戰鬥記錄 hook |
| `useBattleBuffs` | 實戰 buff 層數(session-only);`currentBonuses()` 回傳 dmgPct/ignoreDefPct/finalDmgMult |
| `useDotTracker` | 場上 DoT 數 |
| `useEnemySettings` | ENEMY SETTINGS(持久化) |

### 主擊傷害

```
hit = bossBase × (技能%/100) × elemMult × arcMult × skillFinalMult × buffFinalDmgMult
      × defMult × explosionMult × bmMult × levelDiffMult
```

### DoT 傷害(獨立管線)

```
dot = baseRaw × (DoT%/100) × skillFinalMult × dotSpecialMult × dotEnemyMult × arcMult × 1.5
```

DoT **不吃**:fm / Damage% / Boss Damage% / buff 終傷 / 怪物 DEF / 爆擊
DoT **有吃**:arcMult / skillFinalMult / dotSpecialMult / dotEnemyMult / DOT_COEFFICIENT(1.5)

### 數值精度 (`numerics.js`)

核心計算一律走 `clean/add/sub/mul/div/combineIgnorePct`。**不用原生 `+` `*`**。

## 技能資料架構

```
skills/jobs/<job-name>/
  0th.js ~ 6th.js + hyper.js + index.js
skills/_shared/
  all-jobs/ + branches/<branch>/ + class-groups/{adventurer, adventurer-mage, adventurer-thief}/
```

### 技能數值慣例

- 等級數值一律**等差**:`{ base, perLevel }`,base 對應 `baseLevel` 的面板值;不另存每級資料
- MSU API `/gamemeta/skills/{id}?level=N` 對**超過 master 的查詢會 clamp 回 master 值** — 超過 master 的等級以線性外插並註記「待實測」(已驗證案例:Elemental Fury Lv29=390%、MWGB 增幅公式)
- **V 技能核心** `vmatrix: { kind: 'skill' }`:等級 = V 矩陣面板 (0~maxLevel);**面板 0 = 未習得,sim 不排程**;等級可低於 baseLevel(delta 允許負值,`skillDamagePct` / `resolveActiveToggleStats` / `statBoost` 三處一致向下縮放)。boost core (`kind: 'boost'`) 不受此限
- `vSlot: 1~4` — 職業主動 V 技能格位(火毒:1 DoT Punisher / 2 Poison Nova / 3 Elemental Fury / 4 Poison Chain)
- `vmTag` — V 矩陣面板角標(i18n `vmatrix.tags.*`;現有:magician / adventurerMage / adventurer)

### V 矩陣面板分組(VMatrixPanel,由上而下,純資料驅動)

1. 技能核心(1~4技)— 有 `vSlot`,依編號排序
2. 強化核心 — `vmatrix.kind === 'boost'`(含 hyper 主動的 boost core)
3. 技能核心(共通)— 有 `jobs` 限定的跨職業核心(Unreliable Memory / Mana Overload / MWGB)
4. 技能核心 — 無 `jobs` 的全職業泛用(Erda Nova / Rope Lift / Decent 系列)

### Battle buff 旗標

- `ignoresBuffDuration` — 不吃加持 (Buff Duration%);**5 轉 (V) 技能一律預設加此旗標**(5 轉只吃 CD 減免,不吃加持,除非該技能有特別說明)
- **Combat Orders(戰鬥命令)規則寫死:只影響 4 轉技能**(`advancement === 4`,等級 +1)— `helpers.js` 的 `combatOrdersLevelBonus()`;sim 攻擊技能 / 戰鬥 activeToggle buff / CP buff `effectiveLevel` / CP 被動 `ctx.skillLevelBonus` 四處共用。0~3 轉、5 轉 V、6 轉、hyper 一律不吃,不再逐技能標旗標
- `useVmatrixLevel` / `requiresVmatrixLevel` — 等級連動 V 矩陣面板;後者面板 0 = 不自動施放(Mana Overload 無此旗標,維持預設常駐)
- `battle.statBoost: { type: 'mapleWarriorEnhance', basePct, perLevelPct }` — MWGB 型主屬加成:
  提升% = `floor(楓葉祝福% × 增幅%/100)`(楓勇% = u(等級/2):Lv30 15、共用 CO +1 / 聖騎士 CO +2 皆 16;`helpers.js mapleWarriorPct / activeCombatOrdersBonus`)、主屬 flat = `floor(AP × 提升%)`,**併入一般 flat 再吃主屬 %**(同 CP 頁);
  需 `maple_warrior` CP buff 開啟;主擊與 DoT(快照)皆吃(引擎 `adjustedBaseRaw`)
- `battle.statScaledFinalDmg: { stat, perStat, pctPerStep, maxPct }` — 開啟「當下」依屬性總值快照額外終傷(Benediction:每 2500 INT +1%,上限 45%);期間屬性變動不影響,重新開啟重新快照
- `battle.durationFloor` — 時長公式帶 floor 的 buff(Benediction:30 + floor(lv/2) 秒,perLevel 0.5)
- `battle.procFromSkillIds: [skillId...]` — procOnHit buff 僅指定技能施放/命中時 roll(Angel Ray debuff);未設 = 任何攻擊皆 roll(Arcane Aim)
- `battle.source: 'skillCast'` 的 buff 見下方戰鬥模擬章節

- 每職業註冊到 `jobs/index.js` 的 `JOB_SKILL_REGISTRY`
- **超技能強化配點 → CP**:`useCpDamage` / `CpCalculatorPage` 的 buff ctx 與被動 skillCtx 都帶 `hasHyper(id)`(已點且等級達標);職業被動 / buff 在 `contribute` 內自行判斷
- 被動技能只收錄影響 CP 的屬性(排除:熟練度、狀態抗性、屬性抗性、damage taken、攻速、HP/MP)
- 技能提升其他技能傷害的被動(如 Raging Serpent Assault +100%)暫不收錄,待戰鬥模擬時加入
- 已建立:archmage-fp / archmage-il(僅 CP 被動 / buff,未列入戰鬥模擬)/ evan(僅 CP;數值與 wz 2001 / 2200~2217.img 一致;0 轉專屬 Inherited Will(20010194)MATK +10・全屬 +10,解任務取得 → 技能欄開關(同 Will of the Alliance);Spell Mastery 短杖爆擊 +5 看 `ctx.weaponSubType`;Magic Amplification 為被動、Blessing of the Onyx 為 buff、Partners 不收;Heroic Memories 臨時增益;圖示 80 張於 `public/skills/evan/`)/ paladin(僅 CP;數值與 wz 120~122.img 一致;High Paladin 依武器 `ctx.weaponSubType` 加爆傷 / 棍類無視另列一筆相乘;Shield Mastery 看 `ctx.secondarySubType`(shield / rosary);Greater Vessel of Light 以 5 顆光之力計;本體 Combat Orders +2 級與共用 +1 同 group 互斥;5 轉 Impenetrable Skin 被動 STR = V 等級(V 矩陣);圖示 70 張於 `public/skills/paladin/`)/ night-lord(僅 CP 被動 / buff;4 轉 Claw Expert / Dark Harmony / Frailty Curse 被動吃 CO,公式已與 wz 412.img common 比對一致;Epic Adventure 為臨時增益、Bleed Dart 為一般 buff(wz 一般模式無冷卻、可自動 Buff);圖示 76 張於 `public/skills/nightlord/`)/ hero(僅 CP 被動 / buff;Combo Attack 以鬥氣全滿計,顆數 5+floor(lv/6)、每顆終傷 5+ceil(lv/6)% 由 Advanced Combo 等級決定並吃 CO;hyper 9 強化進配點面板,Reinforce / Boss Rush / AFA Ferocity 經 `ctx.hasHyper(id)` 影響 CP;Epic Adventure / Cry Valhalla 為臨時增益;5 轉未收)/ corsair(僅 CP;數值與 wz 500 / 520~522.img 一致;4 轉 Majestic Presence / Ahoy Mateys / Parrotargetting 被動吃 CO;Ahoy Mateys 船員召喚加成(ATT 3x・爆傷 2+d(x/5)・爆擊 5+d(x/3))、Aggressive Stance、Jolly Roger 為一般 buff;Epic Adventure 臨時增益;Loaded Dice 被動 ATT 10+x(依 V 矩陣等級);使用者確認不收:Roll of the Dice / Double Down、5 轉臨時增益(Overdrive / Pirate's Banner);子彈 Giant Bullets 3153006;圖示 76 張於 `public/skills/corsair/`)/ bishop / shadower / buccaneer / night-walker(含完整 hyper 9 項) / dark-knight / wind-archer / luminous
- 技能資料庫(scripts/skill-db):archmage-fp / evan(角色 CHARd36j2vlpjpgs738v5cd0)/ paladin(角色 CHARd0qq6e7gmqgc73els7lg)/ night-lord(角色 CHARd0irrriikg4s73efq9v0)/ hero(角色 CHARd0jnkpfpq2cs73arc9q0,圖示於 `public/skills/hero/`)/ arch-mage-i-l(冰雷,角色 CHARd0iv7o4aep1s73dr1hfg,圖示 72 張於 `public/skills/archmage-il/`)/ corsair(角色 CHARd0kuptsf2avc73c07fv0)/ bishop / shadower / buccaneer / night-walker / hoyoung / dark-knight / wind-archer / luminous

## MSU Open API 工具 (`scripts/`)

`scripts/` 在 `.gitignore`,不進版控。

### API 設定
- Key 存 `.env.local`(`MSU_API_KEY=gw_xxx`),已被 `.gitignore` 排除
- **絕對不讀取 `.env.local`**,只透過腳本間接使用
- 限速:每 2 秒一次請求

### 快取
- `scripts/cache/` 依 API 路徑自動快取(如 `gamemeta/items/1132308.json`)
- `api()` 自動讀寫快取;`apiNoCache()` 不快取(角色即時資料)
- `--refresh` 強制重新請求

### 腳本

| 腳本 | 用途 |
|---|---|
| `msu-api.mjs` | API 呼叫工具(含快取 + 限速) |
| `fetch-items.mjs` | 批次新增裝備到 items.json + 圖片 + 套裝配對 |
| `fetch-character-items.mjs` | 從角色 API 取裝備,比對後新增缺少的 |
| `export-character-equip.mjs` | 取角色裝備強化狀態,生成匯入用 JSON |
| `build-skill-db.mjs` | 建立職業技能資料庫(分轉職存放) |

### 新增裝備流程
1. `fetch-items.mjs --append <itemId>` 或 `fetch-character-items.mjs --append <assetKey>`
2. 自動:轉換 API 格式 → 寫入 items.json(含 `apiItemId`) → 下載圖片 → 套裝配對
3. API category 對應:`tier1=Weapon` + `tier2=Secondary Weapon` → secondary;`Outfit` → overall;`Shoulder Accessory` → shoulder;`Pocket Item` → pocket;`Throwing Stars` → star;`Arrow` → arrow;`Bullet` → bullet

### 技能資料庫 (`scripts/skill-db/<job>/`)
- `_character.json` + `0th~5th.json` + `hyper.json` + `vmatrix.json`
- 技能 metadata 走快取;角色端點走 `apiNoCache`

## 裝備匯入/匯出

- **匯入裝備**(EquipmentPage):加到當前角色背包,不建新角色
- **匯出裝備**(EquipmentPage):背包 + 裝備欄全部匯出
- **匯入角色**(`importData`):建立新角色,獨立功能
- 背包有**複製按鈕**:確認後複製完整屬性(星力/星火/潛能/附加潛能)

## localStorage key 清單

per-character key 格式:`msucp.char.<charId>.<suffix>`

| suffix | 用途 |
|---|---|
| `equipment.v3` | 裝備 entries + inventory + equipped |
| `character.v1` | 角色等級 / 職業 |
| `collection.v1` | 圖鑑等級 |
| `legion.v1` / `puzzle.v1` | 戰地 / 拼圖 |
| `hyperStat.v1` | Hyper Stat 配點 |
| `arcane.v1` | 秘法符文 |
| `pet.v1` | 寵物 |
| `innerPotential.v1` | 內潛 3 排 |
| `vmatrix.v1` | V 矩陣等級 |
| `cosmetic.v1` | 時裝期限屬性 attrs |
| `guildSkills.v1` | 公會技能等級(貴族 4;普通 14 隱藏中) |
| `linkSkills.applied.v3` | 已連結 link skill |
| `cpBuffs.v1` / `cpSkills.v1` / `cpTitles.v1` | CP 開關 |
| `cpCompare.v1` | CP 比較快照 |
| `cpToggleOrder.v1` | buff / skill 開關的開啟順序(快照型效果用) |
| `hyperSkills.v1` | 超技能配點 |
| `battleRecord.v1` | 戰鬥模擬記錄 |

全域 key:`msucp.characters.v1`(角色名單)、`msucp.activeCharId.v1`、`msucp.enemy.v1`、`msucp.mintWatch.v1`(mint 測試頁追蹤清單)

**未持久化(session only)**:`useBattleSim`、`useBattleBuffs`、`useDotTracker`

匯出/匯入:`useDataIO.js`;`EXPORT_VERSION = 2`

## 工作慣例

- **語言**:所有回覆敘述與**過程思考(thinking)一律用中文**
- **i18n**:所有字串放 `src/i18n/locales/zh-TW.json + en.json`
- 新增或變更資料模型,`loadState()` 要 sanitize(向後相容)
- 驗證:`npx vite build` 需過
- 不在 UI 層做重計算 — 衍生值放 composable 的 computed

## Git / 部署

- 原始碼:`https://github.com/jbjouo/MSUCP.git`(`origin`),main 為主分支
- 正式站:`https://github.com/wasaizanla/msucp.git`(GitHub Pages)
- **只有使用者明確說「部署」時才 push 正式站**
- 部署流程(**一律用 `git -C` 操作 dist,不要 `cd dist`**):
  1. `npx vite build` → `cp dist/index.html dist/404.html`
  2. `git -C dist init -b main -q` → add → commit → push -f → `rm -rf dist/.git`
- 必須維持:`vite.config.js` 的 `base: '/msucp/'`、`public/.nojekyll`

### 部署認證

- 電腦預設存 jbjouo 帳號(osxkeychain),正式站用 wasaizanla 帳號
- osxkeychain(系統級)優先於 `.git-credentials`(global),直接 push 會被 jbjouo 認證擋住
- **解法**:push 時在 URL 中直接帶 PAT,繞過 credential helper:
  ```bash
  TOKEN=$(grep wasaizanla ~/.git-credentials | sed 's|https://wasaizanla:\(.*\)@github.com.*|\1|' | tr -d '\n')
  git -C dist push -f "https://wasaizanla:${TOKEN}@github.com/wasaizanla/msucp.git" main
  ```
- PAT 存於 `~/.git-credentials`,格式:`https://wasaizanla:<PAT>@github.com`
- 若 PAT 失效(401),請使用者到 GitHub 重新產生(需 `repo` scope)
