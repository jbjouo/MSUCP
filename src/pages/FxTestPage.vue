<script setup>
// 技能動畫測試頁(不在選單,只能打網址 /fx-test 進入)— 素材由 ../msu-wz/tools/export_skill.py / export_avatar.py 匯出到 ../msu-wz/web/,
//   再複製到 public/fx-assets/:rsync -a --exclude summary.json ../msu-wz/web/luminous ../msu-wz/web/avatar ../msu-wz/web/damage ../msu-wz/web/mob ../msu-wz/web/larkness public/fx-assets/
//   <job>/index.json                 技能清單 [{ skillId, name, img, nodes: { <node>: { frames, durationMs, props } }, actions }]
//   <job>/<skillId>/<node>/meta.json 逐格 { file, w, h, origin, delay, z, a0?, a1? }
//   avatar/index.json                角色(export_avatar.py 預先合成)  { poses: { <姿勢>: [{ delay, file, origin }] } };缺少 → 佔位人形
// 操控(參考 meaegi 遊樂場 / 楓之谷原版數值):
//   ←→ 走(最高 200px/s,加速 1400、減速 1300)、Space/Alt 跳(初速 682.65,重力 2000,最大落速 670)、↓ 趴下
//   Shift 瞬移(Light Speed 27001002;距離 = common x = 110+8x,滿等 190px;冷卻 300ms 暫定);搭配 ←→ 決定方向,否則朝面向
//     ↑ + Shift 垂直瞬移(僅跳躍中可用;common y = 270+5x,滿等 320px,推測)
//   快捷鍵 Q W E R T / A S D F G 放技能(預設 A 光反射 / S 暗黑烈焰 / D 絕對擊殺),按住連發;地面施放期間不能移動(動作總長 = 依攻速換算)
// 播放規則(暫定,非最終):
//   施放類節點畫在「施放當下」的角色腳底;hit / mob 畫在假怪物中心
//   ball / shootobj 出手點才出現,路徑 = 發射點(BALL_EMIT;Reflection 為鏡子中心)→ 目標中心(MISS 時不播放):
//     寬 ≥ 300 的長光束(Reflection)旋轉 + 依距離裁切 / 拉伸;小型飛行物在播放期間線性飛過去
//   攻速:角色動作每格 × (20 − Stage)/16,最後一格最低 30ms,總和進位到 30ms(masonym.dev,夜光 Stage 8 實測吻合)
//     技能特效依分類開關乘上同一倍率(不取整)
//   命中:hitAfter = 命中動畫「內」的傷害時點,命中動畫與施放同時開始(Ender 實測);
//     delayedTime(推測)= 命中動畫延後開始;皆無 → 命中動畫從出手點開始
//   hit.N 為隨機變體(onlyOnce)→ 每組隨機取 1 個;素材預設角色面向左,面向右時以錨點水平鏡像
// hitbox:技能 common 的 lt / rb(相對腳底、面向左;面向右時水平翻轉),與假怪物框有重疊才命中(不播 hit 特效 = MISS)
//   info.chainAttack(Reflection「光箭命中後分裂濺射」):判定 = 前方 range;lt / rb = 以命中目標為中心的濺射範圍(藍虛線)
//   只有 range 的技能 → 前方 range × 100 的近似框(虛線);都沒有 → 不判定(一律命中)
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const BASE = `${import.meta.env.BASE_URL}fx-assets`
const JOBS = ['luminous']

const job = ref(JOBS[0])
const skills = ref([])
const loadError = ref('')
const activeSkill = ref(null)
const activeNodes = ref([])
const loop = ref(false)
const speed = ref(1)
const showGuide = ref(true)
const loading = ref(false)
const delayHits = ref(true)
const cursorMs = ref(0)
const cycleMs = ref(0)
const hitMarks = ref([])
const stage = ref(8)
const STAGES = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
const scaleCast = ref(true)
const scaleHit = ref(true)
const scaleOther = ref(false)
const asMult = computed(() => (20 - stage.value) / 16)

function nodeCategory(node) {
  const head = node.split('.')[0]
  if (head === 'hit' || head === 'mob' || head === 'specialAffected') return 'hit'
  if (['ball', 'shootobj', 'tile', 'screen'].includes(head)) return 'other'
  return 'cast'
}
function nodeScaled(node) {
  const c = nodeCategory(node)
  return c === 'cast' ? scaleCast.value : c === 'hit' ? scaleHit.value : scaleOther.value
}
function nodeProp(skill, node, key) {
  const v = skill?.nodes?.[node]?.props?.[key]
  return typeof v === 'number' ? v : null
}
function nodeHitDelay(skill, node) {
  return nodeProp(skill, node, 'hitAfter') ?? nodeProp(skill, node, 'delayedTime')
}
function isHitNode(node) {
  const head = node.split('.')[0]
  return head === 'hit' || head === 'mob'
}
function primaryAction(skill) {
  return skill?.actions?.find((a) => a.frames) || null
}

// 依攻速換算角色動作 → { frames: [{ pose, frame, base, scaled, pre, floored }], rawTotal, total, preHit }
function scaleAction(act, st) {
  if (!act?.frames) return null
  const mult = (20 - st) / 16
  const n = act.frames.length
  const frames = act.frames.map(([pose, frame, d], i) => {
    const base = Math.abs(d)
    let scaled = base * mult
    let floored = false
    if (i === n - 1 && base > 0 && scaled < 30) { scaled = 30; floored = true }
    return { pose, frame, base, scaled, pre: d <= 0, floored }
  })
  const rawTotal = frames.reduce((sum, f) => sum + f.scaled, 0)
  let preHit = 0
  for (const f of frames) {
    if (!f.pre) break
    preHit += f.scaled
  }
  return { frames, rawTotal, total: Math.ceil(rawTotal / 30 - 1e-9) * 30, preHit }
}

// ── 舞台 ─────────────────────────────────────────────────────────────────
const STAGE_W = 960
const STAGE_H = 720
const GROUND_Y = 620
const MOB_X = 260
const MOB_W = 90
const MOB_H = 110
const SPAWN_X = 620
// ── 目標怪物(export_mob.py;預設武陵道場訓練石像 中)───────────────────────
// 身體範圍 = stand 第一格 lt / rb(相對腳底,素材面向左,noFlip);head = 傷害數字位置;沒有素材 → 假怪物框 MOB_W × MOB_H
const mobList = ref([])
const mobId = ref('9834024')
const mobData = new Map()        // id → { info, actions: { stand: [{ ..., img }] } }
const mobHitUntil = { at: -Infinity }
async function loadMobs() {
  try {
    const res = await fetch(`${BASE}/mob/index.json`)
    if (!res.ok) return
    mobList.value = await res.json()
    await Promise.all(mobList.value.map((m) => loadMob(m.id)))
  } catch { /* 無怪物素材 → 假怪物框 */ }
}
async function loadMob(id) {
  if (mobData.has(id)) return mobData.get(id)
  const dir = `${BASE}/mob/${id}`
  const meta = await (await fetch(`${dir}/meta.json`)).json()
  for (const [act, frames] of Object.entries(meta.actions)) {
    if (act !== 'stand' && act !== 'hit1') continue
    await Promise.all(frames.map(async (f) => { f.img = await loadImage(`${dir}/${f.file}`) }))
  }
  mobData.set(id, meta)
  return meta
}
const curMob = () => mobData.get(mobId.value) || null
function mobStandFrame() {
  return curMob()?.actions?.stand?.[0] || null
}
function mobRect() {
  const f = mobStandFrame()
  if (!f?.lt || !f?.rb) return { x1: MOB_X - MOB_W / 2, y1: GROUND_Y - MOB_H, x2: MOB_X + MOB_W / 2, y2: GROUND_Y }
  return { x1: MOB_X + f.lt[0], y1: GROUND_Y + f.lt[1], x2: MOB_X + f.rb[0], y2: GROUND_Y + f.rb[1] }
}
function mobCenter() {
  const r = mobRect()
  return { x: (r.x1 + r.x2) / 2, y: (r.y1 + r.y2) / 2 }
}
function mobHead() {
  const f = mobStandFrame()
  return f?.head ? { x: MOB_X + f.head[0], y: GROUND_Y + f.head[1] } : { x: MOB_X, y: mobRect().y1 }
}
function frameOfLoop(frames, tt) {
  const total = frames.reduce((a, f) => a + f.delay, 0) || 1
  let r = tt % total
  for (const f of frames) { if (r < f.delay) return f; r -= f.delay }
  return frames[0]
}
function drawMob(ctx) {
  const m = curMob()
  const hitting = gameNow < mobHitUntil.at && m?.actions?.hit1
  const frames = hitting ? m.actions.hit1 : m?.actions?.stand
  const f = frames && frameOfLoop(frames, gameNow)
  if (f?.img) {
    ctx.drawImage(f.img, MOB_X - f.origin[0], GROUND_Y - f.origin[1])
    return true
  }
  return false
}
const showHitbox = ref(true)

// 技能範圍 → 畫面座標矩形 { x1, y1, x2, y2, approx };無資料回 null
function hitboxRect(skill, cx, cy, facing) {
  const hb = skill?.hitbox
  if (!hb) return null
  let lt = hb.lt
  let rb = hb.rb
  let approx = false
  // 召喚技能(無 lt / rb):以召喚物範圍預覽(召喚物放在施放位置)
  if ((!lt || !rb) && hb.summonLt && hb.summonRb && !hb.range) return { ...boxAt(hb.summonLt, hb.summonRb, cx, cy, facing), approx: false }
  // chainAttack(Reflection):判定 = 前方 range;lt / rb 是命中後以目標為中心的濺射範圍(見 splashRect)
  if (!lt || !rb || (hb.chainAttack && hb.range)) {
    if (!hb.range) return null
    lt = [-hb.range, -100]
    rb = [0, 0]
    approx = true
  }
  const [x1, x2] = facing === 'right' ? [cx - rb[0], cx - lt[0]] : [cx + lt[0], cx + rb[0]]
  return { x1, y1: cy + lt[1], x2, y2: cy + rb[1], approx }
}
// lt / rb(素材面向左)→ 畫面矩形
function boxAt(lt, rb, cx, cy, facing) {
  const [x1, x2] = facing === 'right' ? [cx - rb[0], cx - lt[0]] : [cx + lt[0], cx + rb[0]]
  return { x1, y1: cy + lt[1], x2, y2: cy + rb[1] }
}
// 連鎖攻擊的濺射範圍:以第一個命中目標(假怪物中心)為原點
function splashRect(skill, facing) {
  const hb = skill?.hitbox
  if (!hb?.chainAttack || !hb.lt || !hb.rb) return null
  const { x: cx, y: cy } = mobCenter()
  const [x1, x2] = facing === 'right' ? [cx - hb.rb[0], cx - hb.lt[0]] : [cx + hb.lt[0], cx + hb.rb[0]]
  return { x1, y1: cy + hb.lt[1], x2, y2: cy + hb.rb[1] }
}
const overlaps = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
function hitboxLabel(skill) {
  const hb = skill?.hitbox
  if (!hb) return t('fxTest.noHitbox')
  const parts = []
  if (hb.chainAttack && hb.range) {
    parts.push(`range ${hb.range}`)
    if (hb.lt && hb.rb) parts.push(`${t('fxTest.splash')} ${hb.rb[0] - hb.lt[0]}×${hb.rb[1] - hb.lt[1]}`)
  } else if (hb.lt && hb.rb) parts.push(`${hb.rb[0] - hb.lt[0]}×${hb.rb[1] - hb.lt[1]}`)
  else if (hb.range) parts.push(`range ${hb.range}`)
  if (hb.mobCount) parts.push(`${hb.mobCount} mob`)
  if (hb.attackCount) parts.push(`×${hb.attackCount}`)
  return parts.join(' · ') || t('fxTest.noHitbox')
}

const GROUPS = [
  { key: 'adv1', test: (img) => img === '2700.img' },
  { key: 'adv2', test: (img) => img === '2710.img' },
  { key: 'adv3', test: (img) => img === '2711.img' },
  { key: 'adv4', test: (img) => img === '2712.img' },
  { key: 'v', test: (img) => img.startsWith('4000') },
]
const grouped = computed(() => GROUPS.map((g) => ({
  key: g.key,
  skills: skills.value.filter((s) => g.test(s.img) && !s.variantOf),
})).filter((g) => g.skills.length))

async function loadJob() {
  loadError.value = ''
  skills.value = []
  try {
    const res = await fetch(`${BASE}/${job.value}/index.json`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    skills.value = await res.json()
    preloadOrb()
    preloadLmOrb()
  } catch (e) {
    loadError.value = String(e.message || e)
  }
}

// ── 素材快取 ──────────────────────────────────────────────────────────────
const metaCache = new Map()
const imgCache = new Map()
function loadImage(url) {
  if (imgCache.has(url)) return imgCache.get(url)
  const p = new Promise((resolve) => {
    const im = new Image()
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = url
  })
  imgCache.set(url, p)
  return p
}
async function loadNode(skillId, node) {
  const key = `${job.value}/${skillId}/${node}`
  if (metaCache.has(key)) return metaCache.get(key)
  const p = (async () => {
    const dir = `${BASE}/${key}`
    const meta = await (await fetch(`${dir}/meta.json`)).json()
    const frames = await Promise.all(meta.frames.map(async (f) => ({
      ...f,
      img: f.file ? await loadImage(`${dir}/${f.file}`) : null,
    })))
    const total = frames.reduce((s, f) => s + f.delay, 0)
    return { node, frames, total, z: Number(frames[0]?.z) || 0 }
  })()
  metaCache.set(key, p)
  return p
}

// 角色:每格一張預先合成的圖(origin = 腳底);沒有資料 → 佔位人形
const body = ref(null)
const bodyImgs = new Map()
const bodyReady = ref(false)
async function loadBody() {
  try {
    const res = await fetch(`${BASE}/avatar/index.json`)
    if (!res.ok) return
    const data = await res.json()
    const files = new Set()
    for (const frames of Object.values(data.poses || {})) for (const f of frames) if (f.file) files.add(f.file)
    await Promise.all([...files].map(async (f) => bodyImgs.set(f, await loadImage(`${BASE}/avatar/${f}`))))
    body.value = data
    bodyReady.value = files.size > 0
  } catch { /* 無角色資料 → 佔位 */ }
}

// ── 角色控制(平地版 stepBody)──────────────────────────────────────────
const WALK_MAX = 200
const WALK_ACC = 1400
const WALK_DEC = 1300
const AIR_ACC = 200
const JUMP_V = 682.65
const GRAVITY = 2000
const FALL_MAX = 670

const player = {
  x: SPAWN_X, y: 0, vx: 0, vy: 0, facing: 'left', prone: false,
  act: null, actStart: 0, actUntil: 0,
}
const keys = { left: false, right: false, up: false, down: false, jumpPressed: false, shift: false }
const TELEPORT_ID = 27001002
// 距離:common x = 110+8x 滿等 190;垂直 common y = 270+5x 滿等 320(推測)
// 連發間隔:基礎 = common time 720ms,隨攻速縮放 ×(20 − Stage)/16、進位到 30ms(推測)
//   Stage 8 → 540ms,與使用者手感吻合;未實測不同攻速,頁面可關閉縮放比對
const teleportDist = ref(190)
const teleportUp = ref(320)
const teleportBase = ref(720)
const teleportScaleAS = ref(true)
const teleportCooldown = computed(() => (teleportScaleAS.value
  ? Math.ceil((teleportBase.value * asMult.value) / 30 - 1e-9) * 30
  : teleportBase.value))
let lastTeleport = -Infinity

// 瞬移:施放硬直中也可用(硬直照算);effect 跟著角色(follow),角色移到目的地(空中:上升速度歸零直接下墜,已在下墜則保留)
function teleport() {
  if (gameNow - lastTeleport < teleportCooldown.value) return   // 施放硬直中也能瞬移(硬直不中斷,仍不能走路)
  const airborne = player.y < 0 || player.vy < 0
  if (keys.up && !airborne) return   // 垂直瞬移只能在跳躍中使用
  lastTeleport = gameNow
  if (keys.up) {
    // ↑ + Shift:垂直瞬移(僅空中;往上 TELEPORT_UP,之後自由落下)
    player.y = Math.max(-(GROUND_Y - 80), player.y - teleportUp.value)
  } else {
    const dir = keys.right && !keys.left ? 1 : keys.left && !keys.right ? -1 : player.facing === 'right' ? 1 : -1
    if (gameNow >= player.actUntil) player.facing = dir > 0 ? 'right' : 'left'   // 硬直中瞬移不轉向
    player.x = Math.max(30, Math.min(STAGE_W - 30, player.x + dir * teleportDist.value))
  }
  player.vx = 0
  if (player.vy < 0) player.vy = 0   // 空中瞬移:上升動能歸零,直接開始下墜
  const skill = skillById(TELEPORT_ID)
  if (!skill) return
  loadNode(TELEPORT_ID, 'effect').then((tr) => {
    casts.push({
      skill, start: gameNow, facing: player.facing, cycle: tr.total, onlyNode: 'effect', hb: null, inRange: true, fx: true,
      tracks: [{ ...tr, anchor: null, follow: true, offset: 0, dmgAt: null }],
    })
  })
}
const approach = (v, target, d) => (v < target ? Math.min(v + d, target) : Math.max(v - d, target))

function stepPlayer(dt) {
  const p = player
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
  const locked = gameNow < p.actUntil
  const onGround = p.y >= 0 && p.vy >= 0
  p.prone = false
  if (!locked && dir) p.facing = dir > 0 ? 'right' : 'left'
  if (onGround) {
    if (locked) p.vx = 0
    else if (keys.jumpPressed) {
      p.vy = -JUMP_V
      p.y = -0.01
      if (dir && dir * p.vx < 160) p.vx = Math.max(-WALK_MAX, Math.min(WALK_MAX, p.vx + 0.8 * dir * WALK_MAX))
    } else if (keys.down && !dir) {
      p.vx = 0
      p.prone = true
    } else {
      let v = p.vx
      if (Math.abs(v) > WALK_MAX) v = Math.sign(v) * Math.max(WALK_MAX, Math.abs(v) - WALK_DEC * dt)
      if (!dir) v = approach(v, 0, WALK_DEC * dt)
      else if (dir * v < WALK_MAX) v = dir * Math.min(WALK_MAX, dir * v + WALK_ACC * dt)
      p.vx = v
    }
  }
  keys.jumpPressed = false
  const vx0 = p.vx
  const vy0 = p.vy
  if (p.y < 0 || p.vy < 0) {
    if (!locked && dir && dir * p.vx < WALK_MAX) p.vx = approach(p.vx, dir * WALK_MAX, AIR_ACC * dt)
    p.vy = p.vy > FALL_MAX ? Math.max(FALL_MAX, p.vy - 100 * dt) : Math.min(FALL_MAX, p.vy + GRAVITY * dt)
  }
  p.x += ((vx0 + p.vx) / 2) * dt
  p.y += ((vy0 + p.vy) / 2) * dt
  if (p.y >= 0) { p.y = 0; p.vy = 0 }
  if (p.x < 30) { p.x = 30; p.vx = 0 }
  if (p.x > STAGE_W - 30) { p.x = STAGE_W - 30; p.vx = 0 }
}

// 目前姿勢 → [pose, frame]
function poseCycle(name, fallbackDelay) {
  const frames = body.value?.poses?.[name]
  if (!frames?.length) return [name, 0]
  const total = frames.reduce((s, f) => s + (f.delay || fallbackDelay), 0)
  let tt = gameNow % total
  for (let i = 0; i < frames.length; i++) {
    tt -= frames[i].delay || fallbackDelay
    if (tt < 0) return [name, i]
  }
  return [name, 0]
}
function currentPose() {
  const p = player
  if (p.act && gameNow < p.actUntil) {
    let tt = gameNow - p.actStart
    const fr = p.act.frames
    for (const f of fr) {
      if (tt < f.scaled) return [f.pose, f.frame, true]
      tt -= f.scaled
    }
    const last = fr[fr.length - 1]
    return [last.pose, last.frame, true]
  }
  if (p.y < 0) return ['jump', 0]
  if (p.prone) return ['prone', 0]
  if (Math.abs(p.vx) > 1) return poseCycle('walk1', 180)
  return poseCycle('stand1', 500)
}

// ── 快捷欄 ────────────────────────────────────────────────────────────────
const SLOT_CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG']
const SLOT_LABEL = (code) => code.replace('Key', '')
// 預設只放光暗基本攻擊:A 光反射 Reflection / S 暗黑烈焰 Apocalypse / D 絕對擊殺 Ender
const DEFAULT_SLOTS = [null, null, null, null, null, 27121100, 27121202, 27121303, null, null]
const SLOT_STORE = 'msucp.fxTest.slots.v2'
function loadSlots() {
  try {
    const v = JSON.parse(localStorage.getItem(SLOT_STORE) || 'null')
    if (Array.isArray(v) && v.length === SLOT_CODES.length) return v
  } catch { /* 忽略 */ }
  return [...DEFAULT_SLOTS]
}
const slots = ref(loadSlots())
const selectingSlot = ref(null)
function saveSlots() {
  try { localStorage.setItem(SLOT_STORE, JSON.stringify(slots.value)) } catch { /* 忽略 */ }
}
const skillById = (id) => skills.value.find((s) => s.skillId === id) || null
function clickSlot(i) {
  selectingSlot.value = selectingSlot.value === i ? null : i
}
function clearSlot(i) {
  slots.value[i] = null
  saveSlots()
}
const heldSlots = []   // 按住中的快捷鍵(後按的優先)

// ── 施放 ─────────────────────────────────────────────────────────────────
let casts = []          // [{ skill, start, facing, tracks, cycle, onlyNode }]
let lastCast = null
let castPending = false

// ball.front / ball.rear = 光束頭尾的淡出遮罩(黑色 + alpha 漸層),不是特效本身 → 不直接播放
const MASK_NODE = /^(ball|shootobj)\.(front|rear)$/
function pickVariants(names) {
  const groups = new Map()
  const out = []
  for (const n of names) {
    if (MASK_NODE.test(n)) continue
    const m = n.match(/^(hit\d*|mob\d*)\.(\d+)$/)
    if (!m) { out.push(n); continue }
    if (!groups.has(m[1])) groups.set(m[1], [])
    groups.get(m[1]).push(n)
  }
  for (const list of groups.values()) out.push(list[Math.floor(Math.random() * list.length)])
  return out
}

// 命中特效對齊點(節點 pos):1 / 5 = 腳底(光柱類,origin 在圖片底部)、2 = 頭頂、3 / 無 = 身體中心
function hitAnchor(skill, node) {
  const pos = nodeProp(skill, node, 'pos')
  const r = mobRect()
  if (pos === 1 || pos === 5) return { x: (r.x1 + r.x2) / 2, y: r.y2 }
  if (pos === 2) return mobHead()
  return mobCenter()
}
function anchorFor(node, cx, cy, skill) {
  const head = node.split('.')[0]
  if (head === 'hit' || /^hit\d+$/.test(head) || head === 'mob' || head === 'specialAffected') return skill ? hitAnchor(skill, node) : mobCenter()
  if (head === 'ball' || head === 'shootobj') return { x: cx, y: cy }
  if (head === 'screen') return { x: STAGE_W / 2, y: STAGE_H / 2 }
  return { x: cx, y: cy }
}

// 技能按鈕 / 節點按鈕 / 快捷鍵共用入口
function onSkillButton(skill, onlyNode = null) {
  if (selectingSlot.value != null && !onlyNode) {
    slots.value[selectingSlot.value] = skill.skillId
    saveSlots()
    selectingSlot.value = null
    return
  }
  cast(skill, onlyNode, true)
}

// 放置物 / 召喚物還在場上 → 快捷鍵(按住連發 / 循環)不重放,避免一直重設攻擊時程(技能按鈕 force 可強制重放)
function placedActive(skill) {
  return summons.some((s) => (s.baseId ?? s.skill.skillId) === skill.skillId && gameNow < s.end) || auraActive(skill.skillId)
}

async function cast(skill, onlyNode = null, force = false) {
  if (castPending) return
  if (!force && gameNow < player.actUntil) return
  if (!force && placedActive(skill)) return
  castPending = true
  // 召喚技能(有 summon.stand):summon.* / hit* 由召喚物處理,不當一般節點播放
  // 連擊型(Baptism:summonedSequenceAttack)優先於一般召喚物
  const seqSkill = !onlyNode && !!skill.sequence?.delays?.length
  const auraCfg = !onlyNode ? AURA_SKILLS[skill.skillId] : null
  const summonSkill = !onlyNode && !seqSkill && !!skill.nodes?.['summon.stand']
  // 放置型:施放特效(effect / effect0 / prepare)用原技能,tile / special / hit / 範圍 / 傷害用狀態型態
  const vSkill = variantSkill(skill)
  const placeSkill = !onlyNode && !!vSkill.place && !!vSkill.nodes?.tile
  const allNames = onlyNode ? [onlyNode] : pickVariants(Object.keys(skill.nodes))
  const names = auraCfg ? allNames.filter((n) => !auraCfg.nodes.includes(n))
    : (summonSkill || seqSkill) ? allNames.filter((n) => !/^(summon|hit\d*)\./.test(n))
    : placeSkill ? allNames.filter((n) => !PLACE_NODES.includes(n) && !/^hit\d*\./.test(n)) : allNames
  loading.value = true
  const SUMMON_NODES = ['summon.summoned', 'summon.stand', 'summon.die', 'hit.0']
  const [loaded, summonLoaded] = await Promise.all([
    Promise.all(names.map((n) => loadNode(skill.skillId, n))),
    summonSkill ? Promise.all(SUMMON_NODES.map((n) => (skill.nodes[n] ? loadNode(skill.skillId, n) : null)))
      : placeSkill ? Promise.all(PLACE_NODES.map((n) => (vSkill.nodes[n] ? loadNode(vSkill.skillId, n) : null)))
        : seqSkill ? Promise.all(skill.sequence.delays.map((_, i) => (skill.nodes[`hit.${i}`] ? loadNode(skill.skillId, `hit.${i}`) : null)))
          : auraCfg ? Promise.all(auraCfg.nodes.map((n) => (skill.nodes[n] ? loadNode(skill.skillId, n) : null))) : null,
  ])
  loading.value = false
  castPending = false
  const sc = scaleAction(primaryAction(skill), stage.value)
  const hitAt = delayHits.value ? (sc?.preHit || 0) : 0
  const cx = player.x
  const cy = GROUND_Y + player.y
  const hb = (placeSkill || seqSkill) ? null : hitboxRect(skill, cx, cy, player.facing)
  const inRange = !hb || overlaps(hb, mobRect())
  // 飛行路徑:發射點 → 目標中心
  const [emitX, emitY] = BALL_EMIT[skill.skillId] || BALL_EMIT.default
  const from = { x: cx + (player.facing === 'right' ? -emitX : emitX), y: cy + emitY }
  const to = mobCenter()
  // MISS:不播 hit / mob,也不播 ball / shootobj
  const tracks = loaded.filter((tr) => inRange || !(isHitNode(tr.node) || /^(ball|shootobj)(\.|$)/.test(tr.node))).map((tr) => {
    const f = nodeScaled(tr.node) ? asMult.value : 1
    const frames = f === 1 ? tr.frames : tr.frames.map((fr) => ({ ...fr, delay: fr.delay * f }))
    const total = frames.reduce((sum, fr) => sum + fr.delay, 0)
    let offset = 0
    let dmgAt = null
    // 光束 / 飛行物:出手點才發射(出手前不顯示)
    if (/^(ball|shootobj)(\.|$)/.test(tr.node) && delayHits.value) offset = hitAt
    if (isHitNode(tr.node)) {
      const ha = nodeProp(skill, tr.node, 'hitAfter')
      const dt = nodeProp(skill, tr.node, 'delayedTime')
      if (ha != null) { offset = 0; dmgAt = ha * f }
      else {
        offset = !delayHits.value ? 0 : dt != null ? dt * f : hitAt
        dmgAt = offset
      }
    }
    const z = nodeProp(skill, tr.node, 'z') ?? tr.z
    const travel = /^(ball|shootobj)(\.|$)/.test(tr.node)
      ? { from, to, beam: (tr.frames[0]?.w || 0) >= 300 }
      : null
    return { ...tr, frames, total, z, anchor: anchorFor(tr.node, cx, cy, skill), offset, dmgAt, travel }
  }).sort((a, b) => a.z - b.z)
  // 放置 / 召喚技能:一輪 = 到放置物 / 召喚物結束(循環模式等它結束才重放)
  const seqMs = seqSkill ? (skill.nodes['summon.summoned']?.durationMs || 0) + skill.sequence.delays.reduce((a, b) => a + b, 0) + 1000 : 0
  const placeMs = placeSkill ? vSkill.place.durationMs : summonSkill ? hitAt + (skill.hitbox?.summonSec || 30) * 1000
    : auraCfg ? (skill.timeSec || 30) * 1000 : seqMs
  const cycle = Math.max(sc?.total || 0, placeMs, ...tracks.map((tr) => tr.offset + tr.total))
  // 角色動作:地面施放期間鎖定移動
  player.act = sc
  player.actStart = gameNow
  player.actUntil = gameNow + (sc?.total || 0)
  const splash = hb && inRange ? splashRect(skill, player.facing) : null
  const c = { skill, start: gameNow, facing: player.facing, tracks, cycle, onlyNode, hb, inRange, splash }
  casts.push(c)
  lastCast = c
  activeSkill.value = skill
  activeNodes.value = names
  cycleMs.value = cycle
  hitMarks.value = tracks.filter((tr) => tr.dmgAt != null).map((tr) => ({ node: tr.node, at: tr.dmgAt }))
  if (summonSkill) spawnSummon(skill, summonLoaded, cx, cy, player.facing, c.start + hitAt)
  if (placeSkill) spawnPlacement(skill, vSkill, summonLoaded, cx, cy, player.facing, c.start)
  if (auraCfg) spawnAura(skill, summonLoaded, c.start)
  if (seqSkill) spawnSequence(skill, summonLoaded, cx, cy, player.facing, c.start + (skill.nodes['summon.summoned']?.durationMs || 0))
  // 傷害數字:命中時點(最早的 hit 傷害時點;無 hit 節點則用出手點);召喚技能由召喚物攻擊時才算
  if (!summonSkill && !placeSkill && !seqSkill && inRange && skill.damagePct) {
    const at = hitMarks.value.length ? Math.min(...hitMarks.value.map((m) => m.at)) : hitAt
    scheduleDamage(skill, c.start + at)
    queueOrbPassive(skill, c.start + at)
  }
}

function stop() {
  casts = []
  summons = []
  orbPending = []
  orbCdUntil = -Infinity
  auras = []
  orbActPending = []
  dmgPops = []
  lastCast = null
  player.act = null
  player.actUntil = 0
  activeNodes.value = []
}

// ── 光暗狀態(夜光):依狀態換成對應型態的技能 ─────────────────────────────────
// Aether Conduit(混沌共鳴):光 400021041 橫向 / 暗 400021049 直向 / 平衡 400021050 十字(橫 + 直兩個範圍)
//   三型態共用施放動作與施放特效(effect / effect0 / prepare 取光的),tile / special / hit / 範圍 / 傷害各自不同
const mirrorState = ref('equilibrium')
const MIRROR_VARIANTS = {
  400021041: { light: 400021041, dark: 400021049, equilibrium: 400021050 },
}
function variantSkill(skill) {
  const id = MIRROR_VARIANTS[skill.skillId]?.[mirrorState.value]
  return (id && skillById(id)) || skill
}

// ── 放置型(Aether Conduit):放在角色腳下,attackDelay 後每 intervalMs 攻擊一次,持續 durationMs ────────
//   次數 = ceil((持續 − attackDelay) / 間隔):光 24 / 暗 28 / 平衡 28(與戰鬥模擬 ticks 一致)
//   tile 循環 = 共鳴器本體(attackDelay 後到結束);special = tile 前 5 格 + alpha 255→0 = 結束淡出,只在最後播一次
//   每次攻擊:目標 hit(randomHitOrigin 抖動)+ 傷害數字
//   範圍:lt / rb,有 lt2 / rb2 時(平衡)兩個範圍任一命中即可
const PLACE_NODES = ['tile', 'special', 'hit.0']
function spawnPlacement(base, vs, [tile, special, hit], x, y, facing, start) {
  const pl = vs.place
  summons = summons.filter((s) => s.baseId !== base.skillId)
  const first = start + (pl.attackDelayMs || 0)
  const end = start + pl.durationMs
  summons.push({
    kind: 'place', baseId: base.skillId, skill: vs, x, y, facing, start, end, first,
    count: Math.ceil((pl.durationMs - (pl.attackDelayMs || 0)) / pl.intervalMs - 1e-9),
    interval: pl.intervalMs, done: 0, tile, special, hit, lastAttack: -Infinity,
  })
}
function placementRects(s) {
  const hb = s.skill.hitbox || {}
  const out = []
  if (hb.lt && hb.rb) out.push(boxAt(hb.lt, hb.rb, s.x, s.y, s.facing))
  if (hb.lt2 && hb.rb2) out.push(boxAt(hb.lt2, hb.rb2, s.x, s.y, s.facing))
  return out
}
function placementAttack(s, at) {
  s.lastAttack = at
  if (!placementRects(s).some((r) => overlaps(r, mobRect()))) return
  if (s.hit) {
    const j = nodeProp(s.skill, 'hit.0', 'randomHitOrigin') || 0
    const a = hitAnchor(s.skill, 'hit.0')
    casts.push({
      skill: s.skill, start: at, facing: s.facing, cycle: s.hit.total, onlyNode: 'hit.0', hb: null, inRange: true, fx: true,
      tracks: [{ ...s.hit, anchor: { x: a.x + (Math.random() * 2 - 1) * j, y: a.y + (Math.random() * 2 - 1) * j }, offset: 0, dmgAt: null }],
    })
  }
  if (s.skill.damagePct) scheduleDamage(s.skill, at)
}

// ── 夜光身後的狀態寶珠(Effect/BasicEff.img/LMchange,0 轉起常駐)──────────────────────────
// normal / light / dark / mix(平衡)循環;切換光暗狀態時疊一次 changeEffect;跟著角色(背後上方,origin −25,75)
const LM_ORB_NODES = ['normal', 'light', 'dark', 'mix', 'changeEffect']
const lmOrb = {}
let lmChangeAt = -Infinity
async function preloadLmOrb() {
  for (const n of LM_ORB_NODES) {
    try { lmOrb[n] = await loadNode('LMchange', n) } catch { /* 無素材 */ }
  }
}
watch(mirrorState, () => { lmChangeAt = gameNow })
function drawLmOrb(ctx) {
  const key = { light: 'light', dark: 'dark', equilibrium: 'mix' }[mirrorState.value] || 'normal'
  const tr = lmOrb[key]
  const mirror = player.facing === 'right'
  const x = player.x
  const y = GROUND_Y + player.y
  const f = tr && frameOfLoop(tr.frames, gameNow)
  if (f?.img) drawSprite(ctx, f.img, x, y, f.origin[0], f.origin[1], mirror)
  const ch = lmOrb.changeEffect
  const cf = ch && frameAt(ch, gameNow - lmChangeAt)?.f
  if (cf?.img) drawSprite(ctx, cf.img, x, y, cf.origin[0], cf.origin[1], mirror)
}

// ── 光暗量表 Larkness(UI/UIWindow2.img/larkness 舊版 — MSU 使用;New_UI 翅膀版為 GMS 改版,MSU 未用)──────
// 畫面右上角,由後到前:frame 底框 → bg/<light|dark|mix> 背景光(normal 用 bgNormal)→ 狀態球 light / dark / equilibrium
//   → cover 圓環 → twinkle/<light|dark|mixleft> 外圈法陣;皆循環播放
// 切換光暗狀態:alram/<狀態> 提醒一次 + 全螢幕 LMscreenEffect/<狀態>/1024(縮放到畫布)+ 文字 msg / msgEquilibrium
const showLarkness = ref(true)
const lk = {}                                     // 路徑 → { frames(含 img), total }
let lkScreenAt = -Infinity
let lkScreenState = 'light'
async function loadLarkness() {
  try {
    const res = await fetch(`${BASE}/larkness/index.json`)
    if (!res.ok) return
    const idx = await res.json()
    await Promise.all(Object.keys(idx).map(async (path) => {
      const dir = `${BASE}/larkness/${path}`
      const meta = await (await fetch(`${dir}/meta.json`)).json()
      const frames = await Promise.all(meta.frames.map(async (f) => ({ ...f, img: await loadImage(`${dir}/${f.file}`) })))
      lk[path] = { frames, total: frames.reduce((a, f) => a + f.delay, 0) }
    }))
  } catch { /* 無素材 */ }
}
watch(mirrorState, (st) => { lkScreenAt = gameNow; lkScreenState = st })
function lkDraw(ctx, path, x, y, tt, loop = false) {
  const tr = lk[path]
  if (!tr) return false
  const f = loop ? frameOfLoop(tr.frames, tt) : frameAt(tr, tt)?.f
  if (!f?.img) return false
  ctx.drawImage(f.img, x - f.origin[0], y - f.origin[1])
  return true
}
function drawLarkness(ctx) {
  if (!showLarkness.value || !lk.frame) return
  // 全螢幕切換特效(在量表下面)
  const scr = lk[`LMscreenEffect/${lkScreenState}/1024`]
  const st = gameNow - lkScreenAt
  if (scr && st >= 0 && st < scr.total) {
    const f = frameAt(scr, st)?.f
    if (f?.img) ctx.drawImage(f.img, 0, 0, STAGE_W, STAGE_H)
    lkDraw(ctx, lkScreenState === 'equilibrium' ? 'LMscreenEffect/msgEquilibrium' : 'LMscreenEffect/msg', STAGE_W / 2, 70, st)
  }
  const key = { light: 'light', dark: 'dark', equilibrium: 'mix' }[mirrorState.value]
  const x = STAGE_W - 130
  const y = 24
  lkDraw(ctx, 'frame', x, y, 0)
  if (key) lkDraw(ctx, `bg/${key}`, x, y, gameNow, true)
  else lkDraw(ctx, 'bgNormal', x, y, 0)
  if (key) lkDraw(ctx, key === 'mix' ? 'equilibrium' : key, x, y, gameNow, true)
  lkDraw(ctx, 'cover', x, y, 0)
  if (key) lkDraw(ctx, `twinkle/${key === 'mix' ? 'mixleft' : key}`, x, y, gameNow, true)
  if (key && st >= 0 && st < (lk[`alram/${key}`]?.total || 0)) lkDraw(ctx, `alram/${key}`, x, y, st)
}

// ── 解放寶珠 被動追擊(Liberation Orb 400021105)────────────────────────────────
// 光技能(wz 105 skillList2)/ 暗技能(skillList3)命中 → 依狀態觸發:光狀態 + 光技能 → 光追擊、暗狀態 + 暗技能 → 暗追擊、
//   平衡 + 任一光 / 暗技能 → 兩種同時;不符合(例:光狀態放暗技能)不觸發也不進冷卻;共用冷卻 6 秒(105 common x = 6)
//   光 400021107:effect(平衡時改 effect2 雙色)= 夜光身後寶珠的發動閃光 → 角色身上;
//     special 光十字爆發 + hit → 被命中的怪物身上(使用者確認),
//     傷害於 delayedTime 660ms 後(750% × 4)
//   暗 400021108:角色身上 effect;ball 光彈於 240ms(common x,推測為發射延遲)從角色前上方(pointInfo p1)射向目標,
//     抵達時播 hit + 傷害(750% × 4)。速度 wz 無明確欄位:預設把 common v = 1000 當 bulletSpeed,
//     飛行 ms = 距離 × 150 / 速度(meaegi 投射物公式),頁面可調
const ORB = {
  lightId: 400021107,
  darkId: 400021108,
  cdMs: 6000,
  light: [27001100, 27101100, 27111100, 27111101, 27121100, 27141001],
  dark: [27001201, 27101202, 27111202, 27121202, 27121201, 27120211],
  darkLaunch: 240,
}
const orbBallSpeed = ref(1000)
const orbPassive = ref(true)
const ORB_ACTIVE_ID = 400021105
let orbCdUntil = -Infinity
let orbPending = []                  // [{ at, skillId }]
const orbNodes = {}                  // `${id}/${node}` → loaded track
async function preloadOrb() {
  const want = [
    [ORB.lightId, ['effect', 'effect2', 'special', 'hit.0']], [ORB.darkId, ['effect', 'ball', 'hit.0']],
    [400021109, ['effect', 'special', 'ball.0', 'ball2.0', 'special3']], [400021110, ['effect', 'special', 'ball.0', 'special3']],
  ]
  for (const [id, nodes] of want) {
    if (!skillById(id)) continue
    for (const n of nodes) orbNodes[`${id}/${n}`] = await loadNode(id, n)
  }
}
function queueOrbPassive(skill, at) {
  if (!orbPassive.value) return
  const id = skill.skillId
  if (!ORB.light.includes(id) && !ORB.dark.includes(id)) return
  orbPending.push({ at, id })
}
function orbFx(skill, start, tracks) {
  const len = (t) => (t.orbit ? t.orbit.fireAt + t.orbit.fly : t.offset + t.total)
  casts.push({ skill, start, facing: player.facing, cycle: Math.max(...tracks.map(len)), onlyNode: 'orb', hb: null, inRange: true, fx: true, tracks })
}
function fireOrb(id, at) {
  if (at < orbCdUntil) return
  if (auraActive(ORB_ACTIVE_ID)) return   // 主動 buff 期間不觸發被動追擊
  // 觸發依光暗狀態(使用者確認):光狀態只有光技能觸發光追擊、暗狀態只有暗技能觸發暗追擊;平衡任一光 / 暗技能同時觸發兩種
  const st = mirrorState.value
  const eq = st === 'equilibrium'
  const doLight = eq || (st === 'light' && ORB.light.includes(id))
  const doDark = eq || (st === 'dark' && ORB.dark.includes(id))
  if (!doLight && !doDark) return
  orbCdUntil = at + ORB.cdMs
  const cx = player.x
  const cy = GROUND_Y + player.y
  const dir = player.facing === 'right' ? 1 : -1
  const mob = mobRect()
  const ls = skillById(ORB.lightId)
  const ds = skillById(ORB.darkId)
  const N = (k) => orbNodes[k]
  const at0 = (tr, extra = {}) => tr && ({ ...tr, anchor: { x: cx, y: cy }, offset: 0, dmgAt: null, ...extra })
  if (doLight && ls) {
    // 出現在被命中的怪物身上(觸發本身就是命中該怪物 → 不另判範圍)
    // 素材以角色腳底為基準設計(origin 在圖片下方)→ 對齊怪物腳底
    const mr = mobRect()
    const onMob = (tr, extra = {}) => tr && ({ ...tr, anchor: { x: (mr.x1 + mr.x2) / 2, y: mr.y2 }, offset: 0, dmgAt: null, ...extra })
    // effect / effect2 = 夜光身後狀態寶珠(BasicEff LMchange)發動的閃光:中心與寶珠重疊(±3px)→ 跟著角色(follow);
    //   光十字 special + hit 在怪物身上
    const tracks = [at0(N(`${ORB.lightId}/${eq ? 'effect2' : 'effect'}`), { follow: true }), onMob(N(`${ORB.lightId}/special`), { z: -1 })]
    const delay = nodeProp(ls, 'hit.0', 'delayedTime') || 0
    if (N(`${ORB.lightId}/hit.0`)) tracks.push({ ...N(`${ORB.lightId}/hit.0`), anchor: hitAnchor(ls, 'hit.0'), offset: delay, dmgAt: null, z: 1 })
    orbFx(ls, at, tracks.filter(Boolean))
    scheduleDamage(ls, at + delay)
  }
  if (doDark && ds) {
    const tracks = eq ? [] : [at0(N(`${ORB.darkId}/effect`), { follow: true })]
    const hb = ds.hitbox
    const hit = hb.lt && overlaps(boxAt(hb.lt, hb.rb, cx, cy, player.facing), mob)
    const ball = N(`${ORB.darkId}/ball`)
    if (hit && ball) {
      const from = { x: cx + dir * 45, y: cy - 49 }
      const to = mobCenter()
      const fly = Math.max(1, (Math.hypot(to.x - from.x, to.y - from.y) * 150) / Math.max(1, orbBallSpeed.value))
      tracks.push({ ...ball, anchor: from, offset: ORB.darkLaunch, dmgAt: null, travel: { from, to, beam: false, dur: fly } })
      const arrive = ORB.darkLaunch + fly
      if (N(`${ORB.darkId}/hit.0`)) tracks.push({ ...N(`${ORB.darkId}/hit.0`), anchor: hitAnchor(ds, 'hit.0'), offset: arrive, dmgAt: null, z: 1 })
      scheduleDamage(ds, at + arrive)
    }
    if (tracks.filter(Boolean).length) orbFx(ds, at, tracks.filter(Boolean))
  }
}
function updateOrb() {
  const due = orbPending.filter((p) => gameNow >= p.at)
  orbPending = orbPending.filter((p) => gameNow < p.at)
  for (const p of due) fireOrb(p.id, p.at)
}

// ── 主動 buff 光環(Liberation Orb 400021105)──────────────────────────────────
// 施放:effect(一般節點)。光環跟著角色(位置 / 面向),持續 timeSec(45 秒):
//   寶珠 special.0(大,粉紫)= 平衡 / special.1(小,藍)= 光或暗(推測)— 角色背後上方,z −3;依當下狀態切換
//   腳下魔法陣 repeat、光點 repeat0(第一格 1620ms = 等施放特效播完)
//   各層播完後從 repeatIdx 開始循環;結束時播 end0(魔法陣)/ end1(光點)/ end2(大寶珠)/ end3(小寶珠)
//   持續期間被動追擊不觸發(使用者確認)
const AURA_SKILLS = {
  400021105: {
    layers: [
      { node: (st) => (st === 'equilibrium' ? 'special.0' : 'special.1'), end: (st) => (st === 'equilibrium' ? 'end2' : 'end3'), behind: true },
      { node: () => 'repeat', end: () => 'end0', behind: true },
      { node: () => 'repeat0', end: () => 'end1', behind: false },
    ],
    nodes: ['special.0', 'special.1', 'repeat', 'repeat0', 'end0', 'end1', 'end2', 'end3'],
  },
}
let auras = []
function auraActive(skillId) {
  return auras.some((a) => a.skill.skillId === skillId && gameNow < a.end)
}
function spawnAura(skill, loaded, start) {
  auras = auras.filter((a) => a.skill.skillId !== skill.skillId)
  const cfg = AURA_SKILLS[skill.skillId]
  const map = Object.fromEntries(cfg.nodes.map((n, i) => [n, loaded[i]]))
  auras.push({ skill, cfg, map, start, end: start + (skill.timeSec || 30) * 1000, endState: null })
}
// 播完一輪後從 repeatIdx 開始循環
function frameRepeat(track, tt, repeatIdx) {
  if (!track?.frames?.length) return null
  if (tt < track.total) return frameAt(track, tt)?.f
  const loop = track.frames.slice(repeatIdx || 0)
  const loopTotal = loop.reduce((a, f) => a + f.delay, 0) || 1
  let r = (tt - track.total) % loopTotal
  for (const f of loop) { if (r < f.delay) return f; r -= f.delay }
  return loop[0]
}
function drawAuras(ctx, behind) {
  const mirror = player.facing === 'right'
  const x = player.x
  const y = GROUND_Y + player.y
  for (const a of auras) {
    if (gameNow < a.end) a.endState = mirrorState.value   // 結束動畫用結束當下的狀態
    for (const layer of a.cfg.layers) {
      if (layer.behind !== behind) continue
      let f = null
      if (gameNow < a.end) {
        const n = layer.node(mirrorState.value)
        f = frameRepeat(a.map[n], gameNow - a.start, nodeProp(a.skill, n, 'repeatIdx'))
      } else {
        const tr = a.map[layer.end(a.endState)]
        f = tr && frameAt(tr, gameNow - a.end)?.f
      }
      if (f?.img) drawSprite(ctx, f.img, x, y, f.origin[0], f.origin[1], mirror)
    }
  }
}
function updateAuras() {
  auras = auras.filter((a) => gameNow < a.end + 1000)
}

// ── 主動寶珠攻擊(Liberation Orb 主動期間)──────────────────────────────────────
// 主動 buff 期間任一攻擊命中 → 觸發寶珠(間隔 ≥ 900ms:105 common w = 900 / t = 0.9;最多 20 次:v2 = 20)
//   20 次用完 → 主動提前結束(光環結束動畫、被動追擊恢復);未用完則 45 秒到期結束
//   型態:平衡 400021110(ball.0 紫)/ 失衡 400021109(光 ball.0 藍、暗 ball2.0 粉)
//   角色身上:effect(光環寶珠發射閃光)+ special(大魔法陣,角色後方)
//   10 顆寶珠(s)環繞魔法陣:中心 = pointInfo p1(79, −80,角色背後上方)、半徑 失衡 170 / 平衡 190(wz q2 120 / 135 偏內,依使用者調整)、
//     固定排在圓周上不旋轉;每 60ms(u2)依序出現一顆,w = 600ms 時 10 顆同時射向目標(使用者確認;s2 / w2 用途未知)
//     飛行速度 = v(450)當作 px/s(使用者確認原本的 bulletSpeed 公式太快;頁面可調)→ 抵達目標播 special3
//     每顆寶珠 = 1 段、各自獨立跳數字 → 一次觸發 10 顆 = 10 段(與戰鬥模擬 hitsPerTrigger 10 一致;使用者確認)
//   傷害% 取型態技能 damagePct(平衡 1300 / 失衡 1200;魔力加成未計)
const ORB_ACT = {
  balance: 400021110, imbalance: 400021109, icdMs: 900, maxTriggers: 20, balls: 10, launch: [79, -80],
  stagger: 60, speed: 450, hover: 600, spinDegPer100ms: 0, circleFadeIdx: 14,   // 使用者確認寶珠不旋轉(w2 = 30 用途未知)
  ring: { 400021109: { r: 170, dir: -1 }, 400021110: { r: 190, dir: 1 } },   // 半徑:wz q2 為 120 / 135,使用者確認要再外面 → 各 +50 / +55
}
const ORB_SKILL_IDS = new Set([400021105, 400021107, 400021108, 400021109, 400021110])
let orbActPending = []
const orbActSpeed = ref(800)   // px/s;450(= wz v)使用者覺得太慢 → 800
function activeOrbAura() {
  return auras.find((a) => a.skill.skillId === ORB_ACTIVE_ID && gameNow < a.end) || null
}
function onAttackHit(skill, at) {
  if (ORB_SKILL_IDS.has(skill.skillId)) return
  const a = activeOrbAura()
  if (!a || at >= a.end) return
  a.triggers ??= 0
  a.lastTrigger ??= -Infinity
  if (a.triggers >= ORB_ACT.maxTriggers || at - a.lastTrigger < ORB_ACT.icdMs) return
  a.triggers++
  a.lastTrigger = at
  orbActPending.push(at)
  // 20 次用完 → 主動結束(光環播結束動畫),回到被動狀態(使用者確認)
  if (a.triggers >= ORB_ACT.maxTriggers) a.end = Math.min(a.end, at)
}
function fireOrbActive(at) {
  const st = mirrorState.value
  const eq = st === 'equilibrium'
  const id = eq ? ORB_ACT.balance : ORB_ACT.imbalance
  const sk = skillById(id)
  if (!sk) return
  const N = (n) => orbNodes[`${id}/${n}`]
  const ball = N(!eq && st === 'dark' ? 'ball2.0' : 'ball.0')
  const cx = player.x
  const cy = GROUND_Y + player.y
  const back = player.facing === 'right' ? -1 : 1      // 素材面向左:+x = 角色背後
  const tracks = []
  if (N('effect')) tracks.push({ ...N('effect'), anchor: { x: cx, y: cy }, offset: 0, dmgAt: null })
  // 大魔法陣:播到寶珠發射(hover)就接上自帶的消失段(第 14 格起:白光 → 淡出),不再停留(使用者確認)
  if (N('special')) {
    const sp = cutToTail(N('special'), ORB_ACT.hover, ORB_ACT.circleFadeIdx)
    tracks.push({ ...sp, anchor: { x: cx, y: cy }, offset: 0, dmgAt: null, z: -1 })
  }
  const to0 = mobCenter()
  const rnd = (r) => (Math.random() * 2 - 1) * r
  const ring = ORB_ACT.ring[id]
  const center = { x: cx + back * ORB_ACT.launch[0], y: cy + ORB_ACT.launch[1] }
  const spin = ((ORB_ACT.spinDegPer100ms * Math.PI) / 180 / 100) * ring.dir * -back   // rad/ms(面向右時鏡像)
  const ringPos = (a0, t) => ({ x: center.x + ring.r * Math.cos(a0 + spin * t), y: center.y + ring.r * Math.sin(a0 + spin * t) })
  const arrivals = []
  for (let i = 0; i < ORB_ACT.balls; i++) {
    const a0 = (i / ORB_ACT.balls) * Math.PI * 2
    const appearAt = i * ORB_ACT.stagger
    const fireAt = ORB_ACT.hover
    const from = ringPos(a0, fireAt)
    const to = { x: to0.x + rnd(15), y: to0.y + rnd(15) }
    const fly = Math.max(1, (Math.hypot(to.x - from.x, to.y - from.y) / Math.max(1, orbActSpeed.value)) * 1000)
    if (ball) {
      tracks.push({
        ...ball, anchor: from, offset: 0, dmgAt: null,
        orbit: { ringPos, a0, appearAt, fireAt, from, to, fly, repeatIdx: nodeProp(sk, ball.node, 'repeatIdx') ?? 0 },
      })
    }
    if (N('special3')) tracks.push({ ...N('special3'), anchor: to, offset: fireAt + fly, dmgAt: null, z: 1 })
    // 每顆寶珠 = 1 段傷害,各自獨立(都從頭頂第 0 行開始;使用者確認)
    arrivals.push(fireAt + fly)
  }
  orbFx(sk, at, tracks)
  for (const t0 of arrivals) scheduleDamage(sk, at + t0, { lines: 1 })
}
// 動畫播到 cutMs 為止,之後接 tailIdx 起的格(例:魔法陣停留段截斷,直接進消失段)
function cutToTail(track, cutMs, tailIdx) {
  const head = []
  let tt = 0
  for (let i = 0; i < Math.min(tailIdx, track.frames.length); i++) {
    const f = track.frames[i]
    if (tt >= cutMs) break
    const d = Math.min(f.delay, cutMs - tt)
    head.push({ ...f, delay: d })
    tt += d
  }
  const frames = [...head, ...track.frames.slice(tailIdx)]
  return { ...track, frames, total: frames.reduce((a, f) => a + f.delay, 0) }
}

function updateOrbActive() {
  const due = orbActPending.filter((p) => gameNow >= p)
  orbActPending = orbActPending.filter((p) => gameNow < p)
  for (const p of due) fireOrbActive(p)
}

// ── 連擊型召喚(Baptism of Light and Darkness):summonedSequenceAttack ─────────────────
// 施放開始 + summon.summoned(780ms,隱形召喚物出現)後依序打 hit/0 ~ hit/12,間隔 = sequence.delays(0,300,300,270 … 60,360)
// 每擊:範圍(lt / rb,以施放位置為中心)內有目標 → 目標中心播 hit/i(各方向的斬擊,origin 錯開;pos 3)
//   傷害 = 該節點 delayedTime 後(一般 140ms、終結 hit/12 540ms),attackCount 行
function spawnSequence(skill, hits, x, y, facing, start) {
  summons = summons.filter((s) => s.baseId !== skill.skillId)
  let tt = start
  const steps = skill.sequence.delays.map((d, i) => {
    tt += d
    return { at: tt, i }
  })
  summons.push({
    kind: 'seq', baseId: skill.skillId, skill, x, y, facing, start, steps, idx: 0, hits,
    end: tt + Math.max(0, ...hits.map((h) => h?.total || 0)),
  })
}
function sequenceAttack(s, step) {
  const hb = s.skill.hitbox || {}
  const rect = hb.lt && hb.rb ? boxAt(hb.lt, hb.rb, s.x, s.y, s.facing) : null
  if (rect && !overlaps(rect, mobRect())) return
  const node = `hit.${step.i}`
  const h = s.hits[step.i]
  if (h) {
    casts.push({
      skill: s.skill, start: step.at, facing: s.facing, cycle: h.total, onlyNode: node, hb: null, inRange: true, fx: true,
      tracks: [{ ...h, anchor: hitAnchor(s.skill, node), offset: 0, dmgAt: null }],
    })
  }
  if (s.skill.damagePct) scheduleDamage(s.skill, step.at + (nodeProp(s.skill, node, 'delayedTime') || 0))
}

// ── 召喚物(真理之門 Gate of Light 等)───────────────────────────────────────
// 出手點生成在施放位置(面向同角色):summoned 播完 → stand 循環 → 持續 summonSec 秒後 die
// 攻擊:summoned 播完後第一次,之後每 summonInterval;範圍 = summon/attack1/info/range(以召喚物為原點)
//   範圍內有目標 → 目標播 hit.0(依 pos 對齊)+ 傷害數字(attackCount 行)
//   攻擊間隔:wz 無間隔欄位(無 attack1 動畫 / attackAfter);使用者確認目前版本為 4 秒(推測即 common x = 4),頁面可調
//   同技能重放 → 取代舊的召喚物
let summons = []
const summonInterval = ref(4000)
function spawnSummon(skill, [sd, ss, sdie, sh], x, y, facing, start) {
  summons = summons.filter((s) => s.skill !== skill)
  const life = (skill.hitbox?.summonSec || 30) * 1000
  summons.push({
    skill, x, y, facing, start, end: start + life,
    nextAttack: start + (sd?.total || 0),
    summoned: sd, stand: ss, die: sdie, hit: sh, lastRect: null, lastAttack: -Infinity,
  })
}
function summonAttack(s, at) {
  const hb = s.skill.hitbox
  if (!hb?.summonLt || !hb?.summonRb) return
  const rect = boxAt(hb.summonLt, hb.summonRb, s.x, s.y, s.facing)
  s.lastRect = rect
  s.lastAttack = at
  if (!overlaps(rect, mobRect())) return
  if (s.hit) {
    casts.push({
      skill: s.skill, start: at, facing: s.facing, cycle: s.hit.total, onlyNode: 'hit.0', hb: null, inRange: true, fx: true,
      tracks: [{ ...s.hit, anchor: hitAnchor(s.skill, 'hit.0'), offset: 0, dmgAt: null }],
    })
  }
  if (s.skill.damagePct) scheduleDamage(s.skill, at)
}
function updateSummons() {
  for (const s of summons) {
    if (s.kind === 'seq') {
      while (s.idx < s.steps.length && gameNow >= s.steps[s.idx].at) sequenceAttack(s, s.steps[s.idx++])
      continue
    }
    if (s.kind === 'place') {
      while (s.done < s.count && gameNow >= s.first + s.done * s.interval) {
        placementAttack(s, s.first + s.done * s.interval)
        s.done++
      }
      continue
    }
    let guard = 0
    while (gameNow >= s.nextAttack && s.nextAttack < s.end && guard++ < 20) {
      summonAttack(s, s.nextAttack)
      s.nextAttack += Math.max(100, summonInterval.value)
    }
  }
  summons = summons.filter((s) => (s.kind === 'seq' ? gameNow < s.end : s.kind === 'place'
    ? gameNow < s.end + (s.special?.total || 0)
    : gameNow < s.end + (s.die?.total || 0)))
}
function drawPlacement(ctx, s) {
  const mirror = s.facing === 'right'
  // 共鳴器本體:attackDelay 後循環到結束
  if (s.tile && gameNow >= s.first && gameNow < s.end) {
    const f = frameOfLoop(s.tile.frames, gameNow - s.first)
    if (f?.img) drawSprite(ctx, f.img, s.x, s.y, f.origin[0], f.origin[1], mirror)
  }
  // 結束淡出(special 各格自帶 a0 → a1)
  if (s.special && gameNow >= s.end) {
    const hit = frameAt(s.special, gameNow - s.end)
    if (hit?.f?.img) {
      const a0 = hit.f.a0 ?? 255
      const a1 = hit.f.a1 ?? a0
      ctx.globalAlpha = Math.max(0, Math.min(1, (a0 + (a1 - a0) * hit.p) / 255))
      drawSprite(ctx, hit.f.img, s.x, s.y, hit.f.origin[0], hit.f.origin[1], mirror)
      ctx.globalAlpha = 1
    }
  }
  if (showHitbox.value && gameNow < s.end) {
    const flash = Math.max(0, 1 - (gameNow - s.lastAttack) / 150)
    ctx.save()
    ctx.setLineDash([8, 6])
    ctx.strokeStyle = `rgba(255,220,120,${0.25 + 0.6 * flash})`
    for (const r of placementRects(s)) ctx.strokeRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1)
    ctx.setLineDash([])
    ctx.fillStyle = 'rgba(255,220,120,0.8)'
    ctx.font = '12px sans-serif'
    ctx.fillText(`${s.done}/${s.count}`, s.x - 12, s.y + 16)
    ctx.restore()
  }
}
function drawSummons(ctx) {
  for (const s of summons) {
    if (s.kind === 'place') { drawPlacement(ctx, s); continue }
    if (s.kind === 'seq') {
      if (showHitbox.value && s.skill.hitbox?.lt && gameNow < s.end) {
        const r = boxAt(s.skill.hitbox.lt, s.skill.hitbox.rb, s.x, s.y, s.facing)
        ctx.save()
        ctx.setLineDash([8, 6])
        ctx.strokeStyle = 'rgba(255,220,120,0.4)'
        ctx.strokeRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1)
        ctx.setLineDash([])
        ctx.fillStyle = 'rgba(255,220,120,0.8)'
        ctx.font = '12px sans-serif'
        ctx.fillText(`${s.idx}/${s.steps.length}`, s.x - 12, s.y + 16)
        ctx.restore()
      }
      continue
    }
    const tt = gameNow - s.start
    if (tt < 0) continue
    let f = null
    if (s.summoned && tt < s.summoned.total) f = frameAt(s.summoned, tt)?.f
    else if (gameNow < s.end && s.stand) f = frameOfLoop(s.stand.frames, tt - (s.summoned?.total || 0))
    else if (s.die) f = frameAt(s.die, gameNow - s.end)?.f
    if (f?.img) drawSprite(ctx, f.img, s.x, s.y, f.origin[0], f.origin[1], s.facing === 'right')
    if (showHitbox.value && s.skill.hitbox?.summonLt && gameNow < s.end) {
      const r = boxAt(s.skill.hitbox.summonLt, s.skill.hitbox.summonRb, s.x, s.y, s.facing)
      const flash = Math.max(0, 1 - (gameNow - s.lastAttack) / 400)
      ctx.save()
      ctx.setLineDash([8, 6])
      ctx.strokeStyle = `rgba(255,220,120,${0.25 + 0.6 * flash})`
      ctx.strokeRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1)
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(255,220,120,0.8)'
      ctx.font = '12px sans-serif'
      ctx.fillText(`${Math.ceil((s.end - gameNow) / 1000)}s`, s.x - 10, s.y + 16)
      ctx.restore()
    }
  }
}

// ── 繪製 ─────────────────────────────────────────────────────────────────
const canvasRef = ref(null)
const focused = ref(false)

function frameAt(track, elapsed) {
  if (elapsed < 0) return null   // 尚未開始(延後播放的 hit / ball)
  let t0 = 0
  for (const f of track.frames) {
    if (elapsed < t0 + f.delay) return { f, p: (elapsed - t0) / f.delay }
    t0 += f.delay
  }
  return null
}

function drawSprite(ctx, img, ax, ay, ox, oy, mirror) {
  if (mirror) {
    ctx.save()
    ctx.translate(ax, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(img, -ox, ay - oy)
    ctx.restore()
  } else {
    ctx.drawImage(img, ax - ox, ay - oy)
  }
}

// 飛行物發射點(相對腳底、面向左):Reflection = 鏡子中心(出手點第 6 格白光位置);其他 = 手的位置(meaegi 預設 [-30, -40])
const BALL_EMIT = {
  27121100: [-90, -40],
  default: [-30, -40],
}

// 長光束:素材朝左、origin 在發射端 → 旋轉到 from→to 方向,依距離裁切(不足時拉伸)
function drawBeam(ctx, f, from, to) {
  const img = f.img
  const D = Math.hypot(to.x - from.x, to.y - from.y)
  if (D < 1) return
  const ox = f.origin[0]
  const oy = f.origin[1]
  const k = D > ox ? D / ox : 1
  const sx = Math.max(0, ox - D)
  ctx.save()
  ctx.translate(from.x, from.y)
  ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x) - Math.PI)
  ctx.drawImage(img, sx, 0, img.width - sx, img.height, -(ox - sx) * k, -oy, (img.width - sx) * k, img.height)
  ctx.restore()
}

function drawTracks(ctx, behind) {
  for (const c of casts) {
    const elapsed = gameNow - c.start
    for (const tr of c.tracks) {
      if ((tr.z < 0) !== behind) continue
      if (tr.orbit) {
        // 環繞 → 發射:環繞期間依 repeatIdx 循環,發射後直線飛向目標
        const o = tr.orbit
        if (elapsed < (o.appearAt || 0) || elapsed > o.fireAt + o.fly) continue
        const f = frameRepeat(tr, elapsed - (o.appearAt || 0), o.repeatIdx)
        if (!f?.img) continue
        let p
        if (elapsed < o.fireAt) p = o.ringPos(o.a0, elapsed)
        else {
          const k = (elapsed - o.fireAt) / o.fly
          p = { x: o.from.x + (o.to.x - o.from.x) * k, y: o.from.y + (o.to.y - o.from.y) * k }
        }
        ctx.drawImage(f.img, p.x - f.origin[0], p.y - f.origin[1])
        continue
      }
      const hit = frameAt(tr, elapsed - tr.offset)
      if (!hit?.f.img) continue
      const { f, p } = hit
      const a0 = f.a0 ?? 255
      const a1 = f.a1 ?? a0
      ctx.globalAlpha = Math.max(0, Math.min(1, (a0 + (a1 - a0) * p) / 255))
      if (tr.travel?.beam) {
        drawBeam(ctx, f, tr.travel.from, tr.travel.to)
        ctx.globalAlpha = 1
        continue
      }
      if (tr.travel) {
        // 小型飛行物:播放期間由角色飛向目標
        const dur = tr.travel.dur ?? tr.total
        if (elapsed - tr.offset > dur) { ctx.globalAlpha = 1; continue }
        const k = Math.min(1, (elapsed - tr.offset) / Math.max(1, dur))
        const px = tr.travel.from.x + (tr.travel.to.x - tr.travel.from.x) * k
        const py = tr.travel.from.y + (tr.travel.to.y - tr.travel.from.y) * k
        drawSprite(ctx, f.img, px, py, f.origin[0], f.origin[1], tr.travel.to.x > tr.travel.from.x)
        ctx.globalAlpha = 1
        continue
      }
      const ax = tr.follow ? player.x : tr.anchor.x
      const ay = tr.follow ? GROUND_Y + player.y : tr.anchor.y
      const fc = tr.follow ? player.facing : c.facing
      drawSprite(ctx, f.img, ax, ay, f.origin[0], f.origin[1], fc === 'right')
      ctx.globalAlpha = 1
    }
  }
}

function drawPlayer(ctx) {
  const x = player.x
  const y = GROUND_Y + player.y
  const mirror = player.facing === 'right'
  const [pose, frame, casting] = currentPose()
  const fr = body.value?.poses?.[pose]?.[frame]
  const im = fr?.file && bodyImgs.get(fr.file)
  if (bodyReady.value && im) {
    drawSprite(ctx, im, x, y, fr.origin[0], fr.origin[1], mirror)
    return
  }
  // 佔位人形(素材面向左;dir = 面向)
  const dir = mirror ? 1 : -1
  const h = player.prone ? 26 : 64
  ctx.save()
  ctx.fillStyle = casting ? 'rgba(255,200,87,0.85)' : 'rgba(220,228,240,0.85)'
  ctx.strokeStyle = 'rgba(20,24,34,0.9)'
  ctx.lineWidth = 1.5
  if (player.prone) {
    ctx.fillRect(x - 28, y - 14, 44, 14)
    ctx.beginPath(); ctx.arc(x + dir * 22, y - 10, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  } else {
    ctx.fillRect(x - 10, y - 34, 20, 34)
    ctx.strokeRect(x - 10, y - 34, 20, 34)
    ctx.beginPath(); ctx.arc(x, y - h + 15, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    // 眼睛 = 面向
    ctx.fillStyle = '#1a1f2c'
    ctx.fillRect(x + dir * 8 - 2, y - h + 13, 4, 4)
    // 施放中:手臂前伸
    ctx.strokeStyle = casting ? 'rgba(255,200,87,0.95)' : 'rgba(220,228,240,0.85)'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(x, y - 28)
    if (casting) ctx.lineTo(x + dir * 26, y - 36)
    else ctx.lineTo(x + dir * 6, y - 10)
    ctx.stroke()
  }
  ctx.restore()
}

function drawStage(ctx) {
  ctx.clearRect(0, 0, STAGE_W, STAGE_H)
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.beginPath()
  ctx.moveTo(0, GROUND_Y); ctx.lineTo(STAGE_W, GROUND_Y)
  ctx.stroke()
  // 目標:怪物圖(沒有 → 假怪物框);開啟範圍顯示時畫出身體範圍
  const mr = mobRect()
  const drawn = drawMob(ctx)
  if (!drawn || showHitbox.value) {
    ctx.fillStyle = drawn ? 'rgba(0,0,0,0)' : 'rgba(255,120,120,0.08)'
    ctx.fillRect(mr.x1, mr.y1, mr.x2 - mr.x1, mr.y2 - mr.y1)
    ctx.strokeStyle = 'rgba(255,120,120,0.35)'
    ctx.strokeRect(mr.x1, mr.y1, mr.x2 - mr.x1, mr.y2 - mr.y1)
  }
  if (showHitbox.value) drawHitboxes(ctx)
  if (orbPassive.value) {
    const left = orbCdUntil - gameNow
    ctx.fillStyle = left > 0 ? 'rgba(255,170,85,0.85)' : 'rgba(120,230,140,0.85)'
    ctx.font = '12px sans-serif'
    const act = auras.find((a) => a.skill.skillId === ORB_ACTIVE_ID && gameNow < a.end)
    if (act) {
      ctx.fillStyle = 'rgba(190,150,255,0.9)'
      ctx.fillText(`${t('fxTest.orbActive')} ${((act.end - gameNow) / 1000).toFixed(1)}s · ${act.triggers || 0}/${ORB_ACT.maxTriggers}`, 12, 20)
    } else ctx.fillText(`${t('fxTest.orbPassive')} ${left > 0 ? (left / 1000).toFixed(1) + 's' : 'READY'}`, 12, 20)
  }
  if (showGuide.value) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.font = '12px sans-serif'
    ctx.fillText(t('fxTest.controlHint'), 12, STAGE_H - 14)
  }
}

function rectPath(ctx, r) {
  ctx.beginPath()
  ctx.rect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1)
}
function drawHitboxes(ctx) {
  ctx.save()
  // 預覽:目前選取技能的範圍(跟著角色)
  const cur = activeSkill.value
  const busy = casts.some((c) => c.skill === cur && gameNow - c.start < c.cycle)
  const curV = cur ? variantSkill(cur) : null
  const pv = !busy && hitboxRect(curV, player.x, GROUND_Y + player.y, player.facing)
  const pv2 = !busy && curV?.hitbox?.lt2 && boxAt(curV.hitbox.lt2, curV.hitbox.rb2, player.x, GROUND_Y + player.y, player.facing)
  if (pv2) {
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = overlaps(pv2, mobRect()) ? 'rgba(120,230,140,0.45)' : 'rgba(255,255,255,0.25)'
    rectPath(ctx, pv2)
    ctx.stroke()
  }
  if (pv) {
    const hitNow = overlaps(pv, mobRect())
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = hitNow ? 'rgba(120,230,140,0.45)' : 'rgba(255,255,255,0.25)'
    rectPath(ctx, pv)
    ctx.stroke()
  }
  // 施放中:實際判定框(綠 = 命中、紅 = 範圍外),隨時間淡出
  for (const c of casts) {
    if (!c.hb) continue
    const k = 1 - Math.min(1, (gameNow - c.start) / Math.max(1, c.cycle))
    const rgb = c.inRange ? '120,230,140' : '255,90,110'
    ctx.setLineDash(c.hb.approx ? [6, 4] : [])
    ctx.fillStyle = `rgba(${rgb},${0.12 * k})`
    ctx.strokeStyle = `rgba(${rgb},${0.8 * k})`
    rectPath(ctx, c.hb)
    ctx.fill()
    ctx.stroke()
    if (c.splash) {
      ctx.setLineDash([2, 3])
      ctx.fillStyle = `rgba(110,200,255,${0.06 * k})`
      ctx.strokeStyle = `rgba(110,200,255,${0.6 * k})`
      rectPath(ctx, c.splash)
      ctx.fill()
      ctx.stroke()
    }
    if (!c.inRange && gameNow - c.start < 800) {
      ctx.setLineDash([])
      const miss = dmgFont.data?.sets?.NoRed0?.digits?.Miss
      const missImg = miss && dmgFont.imgs.get(miss.file)
      if (missImg) {
        ctx.globalAlpha = k
        const hd = mobHead()
        ctx.drawImage(missImg, hd.x - miss.w / 2, hd.y - 12 - miss.h)
        ctx.globalAlpha = 1
      } else {
        ctx.fillStyle = `rgba(${rgb},${k})`
        ctx.font = 'bold 16px sans-serif'
        const hd = mobHead()
        ctx.fillText('MISS', hd.x - 20, hd.y - 10)
      }
    }
  }
  ctx.restore()
}

// ── 傷害數字(參考 meaegi:calculateDamageSkinLayout + basic 動畫)─────────────
// 字型:Effect/DamageSkin.img/208(基本字型 + glUnit 單位 . K M B);NoX1 = 第一位大字、NoX0 = 其餘;爆擊用 NoCri + effect3 符號
// 排版:下一字 x = x + origin.x + ceil((w − origin.x) × 0.4) + numberSpace;未 bottomFix 時上下交錯 −4 / −1px
// 多段:每次攻擊一組 attackCount 行、行間 50ms、行距 30px;每次攻擊獨立,都從頭頂第 0 行開始(不疊在前一次上方)
// 動畫(basic):1000ms 內上飄 30px,alpha = (1 − r) / 0.6;數值為簡化隨機值(基礎 × 技能% × 浮動,爆擊 × (1 + 爆傷%))
const DMG_SKIN = 208
const DMG_DURATION = 1000
const DMG_LINE_GAP = 30
const DMG_LINE_DELAY = 50
const showDamage = ref(true)
const dmgBase = ref(5000000)
const dmgVariance = ref(90)      // 最低浮動 %(90 = 90%~100%)
const critRate = ref(100)
const critDmg = ref(100)
const dmgFont = { data: null, imgs: new Map() }
let dmgPops = []                 // [{ at, line, layout, value, crit }]

async function loadDamageFont() {
  try {
    const dir = `${BASE}/damage/${DMG_SKIN}`
    const res = await fetch(`${dir}/index.json`)
    if (!res.ok) return
    const data = await res.json()
    const files = []
    for (const grp of [data.sets, data.units?.sets || {}]) {
      for (const st of Object.values(grp)) for (const d of Object.values(st.digits)) files.push(d.file)
    }
    await Promise.all(files.map(async (f) => dmgFont.imgs.set(f, await loadImage(`${dir}/${f}`))))
    dmgFont.data = data
  } catch { /* 無字型 → 文字顯示 */ }
}

// 數值 → 字元;glUnit:≥ 1000 以 K / M / B 表示,小數最多 2 位(截斷,去尾 0)— 遊戲實際位數待確認
function damageChars(v) {
  const n = Math.floor(v)
  if (dmgFont.data?.units?.customType !== 'glUnit' || n < 1000) return String(n).split('')
  const [div, unit] = [[1e9, '3'], [1e6, '2'], [1e3, '1']].find(([d]) => n >= d)
  const txt = (Math.floor((n / div) * 100) / 100).toFixed(2).replace(/\.?0+$/, '')
  return [...txt.split('').map((ch) => (ch === '.' ? { unit: '0' } : ch)), { unit }]
}

function layoutDamage(value, crit) {
  const f = dmgFont.data
  if (!f) return null
  const S = f.sets
  const U = f.units?.sets || {}
  const small = S[crit ? 'NoCri0' : 'NoRed0'] || S.NoRed0
  const big = S[crit ? 'NoCri1' : 'NoRed1'] || S.NoRed1 || small
  const uSmall = U[crit ? 'NoCri0' : 'NoRed0'] || U.NoRed0
  const uBig = U[crit ? 'NoCri1' : 'NoRed1'] || U.NoRed1 || uSmall
  let firstUnit = true
  const items = []
  damageChars(value).forEach((ch, i) => {
    let g
    let key
    if (typeof ch === 'object') {
      key = ch.unit
      if (firstUnit && uBig?.digits[key]) { g = uBig; firstUnit = false } else g = uSmall?.digits[key] ? uSmall : uBig
    } else {
      key = ch
      g = i === 0 && big?.digits[key] ? big : small?.digits[key] ? small : big
    }
    const el = g?.digits[key]
    if (el) items.push({ el, g, unit: typeof ch === 'object', key })
  })
  const gh = Math.max(0, ...items.map((it) => it.el.h))
  const out = []
  let x = 0
  let jit = 0
  for (const it of items) {
    const { w, h, origin: [ox, oy] } = it.el
    let y = it.g.relmoveOriginH ? -oy : gh - h
    if (!it.g.bottomFix) y -= jit++ % 2 ? 1 : 4
    out.push({ el: it.el, x, y })
    const space = it.unit ? (it.key === '0' ? it.g.dotSpace || 0 : 0) : it.g.numberSpace || 0
    x = x + ox + Math.ceil((w - ox) * 0.4) + space
  }
  if (crit && out.length) {
    const e = big?.digits.effect3 || big?.digits.effect
    if (e) {
      const t0 = out[0]
      out.unshift({ el: e, x: t0.x + t0.el.origin[0] - e.origin[0], y: t0.y + t0.el.origin[1] - e.origin[1] })
    }
  }
  const minX = Math.min(...out.map((o) => o.x))
  const minY = Math.min(...out.map((o) => o.y))
  const maxX = Math.max(...out.map((o) => o.x + o.el.w))
  const maxY = Math.max(...out.map((o) => o.y + o.el.h))
  for (const o of out) { o.x -= minX; o.y -= minY }
  return { items: out, w: maxX - minX, h: maxY - minY }
}

function scheduleDamage(skill, at, opts = {}) {
  onAttackHit(skill, at)
  if (!showDamage.value) return
  const lines = Math.max(1, Math.min(15, opts.lines ?? (skill.hitbox?.attackCount || 1)))
  const lineDelay = opts.lineDelay ?? DMG_LINE_DELAY
  const base = 0   // 每次攻擊獨立:都從頭頂第 0 行開始,不疊在前一次上面
  dmgGroupCount++
  const lo = Math.max(0, Math.min(100, dmgVariance.value)) / 100
  for (let i = 0; i < lines; i++) {
    const crit = Math.random() * 100 < critRate.value
    let value = dmgBase.value * (skill.damagePct / 100) * (lo + (1 - lo) * Math.random())
    if (crit) value *= 1 + critDmg.value / 100
    dmgPops.push({ at: at + i * lineDelay, line: base + i, value, crit, layout: layoutDamage(value, crit) })
    const hitDur = curMob()?.actions?.hit1?.reduce((a, f) => a + f.delay, 0) || 0
    mobHitUntil.at = Math.max(mobHitUntil.at, at + i * lineDelay + hitDur)
  }
}


function drawDamage(ctx) {
  dmgPops = dmgPops.filter((d) => gameNow - d.at <= DMG_DURATION)
  const hd = mobHead()
  const headY = hd.y
  ctx.save()
  for (const d of dmgPops) {
    const tt = gameNow - d.at
    if (tt < 0) continue
    const r = tt / DMG_DURATION
    ctx.globalAlpha = Math.max(0, Math.min(1, (1 - r) / 0.6))
    const bottom = headY - 12 - DMG_LINE_GAP * d.line - 30 * r
    if (d.layout) {
      const x0 = Math.round(hd.x - d.layout.w / 2)
      const y0 = Math.round(bottom - d.layout.h)
      for (const it of d.layout.items) {
        const im = dmgFont.imgs.get(it.el.file)
        if (im) ctx.drawImage(im, x0 + it.x, y0 + it.y)
      }
    } else {
      ctx.font = 'bold 22px sans-serif'
      ctx.textAlign = 'center'
      ctx.lineWidth = 4
      ctx.strokeStyle = '#431407'
      ctx.fillStyle = d.crit ? '#ff5fa2' : '#fb923c'
      const txt = Math.floor(d.value).toLocaleString()
      ctx.strokeText(txt, hd.x, bottom)
      ctx.fillText(txt, hd.x, bottom)
    }
  }
  ctx.restore()
}

// ── 遊戲迴圈(遊戲時間 = 實際時間 × 速度)────────────────────────────────
let gameNow = 0
let lastFrame = 0
let raf = 0
function tick(now) {
  raf = requestAnimationFrame(tick)
  const real = lastFrame ? Math.min(50, now - lastFrame) : 0
  lastFrame = now
  const dt = real * speed.value
  gameNow += dt
  if (keys.shift) teleport()
  stepPlayer(dt / 1000)
  updateSummons()
  updateOrb()
  updateAuras()
  updateOrbActive()
  // 按住快捷鍵 → 動作結束後連發
  if (gameNow >= player.actUntil && !castPending && heldSlots.length) {
    const s = skillById(slots.value[heldSlots[heldSlots.length - 1]])
    if (s) cast(s)
  } else if (loop.value && lastCast && !castPending && !heldSlots.length && gameNow >= lastCast.start + lastCast.cycle && !placedActive(lastCast.skill)) {
    cast(lastCast.skill, lastCast.onlyNode, true)
  }
  casts = casts.filter((c) => gameNow - c.start < c.cycle + 50)
  if (lastCast) cursorMs.value = Math.min(gameNow - lastCast.start, lastCast.cycle)
  if (!casts.length && activeNodes.value.length) activeNodes.value = []
  const ctx = canvasRef.value?.getContext('2d')
  if (!ctx) return
  drawStage(ctx)
  drawSummons(ctx)
  drawAuras(ctx, true)
  drawTracks(ctx, true)
  drawLmOrb(ctx)
  drawPlayer(ctx)
  drawAuras(ctx, false)
  drawTracks(ctx, false)
  drawDamage(ctx)
  drawLarkness(ctx)
}

// ── 鍵盤(只在畫面取得焦點時)──────────────────────────────────────────
function onKey(e, down) {
  const code = e.code
  let handled = true
  if (code === 'ArrowLeft') keys.left = down
  else if (code === 'ArrowRight') keys.right = down
  else if (code === 'ArrowDown') keys.down = down
  else if (code === 'Space' || code === 'AltLeft' || code === 'AltRight') { if (down && !e.repeat) keys.jumpPressed = true }
  else if (code === 'ShiftLeft' || code === 'ShiftRight') keys.shift = down
  else if (code === 'ArrowUp') keys.up = down
  else {
    const i = SLOT_CODES.indexOf(code)
    if (i < 0) handled = false
    else if (!down) {
      const k = heldSlots.indexOf(i)
      if (k >= 0) heldSlots.splice(k, 1)
    } else if (!e.repeat) {
      if (!heldSlots.includes(i)) heldSlots.push(i)
      const s = skillById(slots.value[i])
      if (s) cast(s)
    }
  }
  if (handled) e.preventDefault()
}
function onBlur() {
  focused.value = false
  keys.left = keys.right = keys.up = keys.down = keys.jumpPressed = keys.shift = false
  heldSlots.length = 0
}

// 時間軸:角色動作各格(負值 = 出手前),已依攻速換算
const timeline = computed(() => {
  const act = primaryAction(activeSkill.value)
  const sc = scaleAction(act, stage.value)
  const total = Math.max(cycleMs.value, sc?.total || 0) || 1
  const segs = (sc?.frames || []).map((f, i) => ({
    key: i, ...f, pct: (f.scaled / total) * 100,
  }))
  return { act, sc, total, segs }
})
const fmtMs = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2))
const cursorPct = computed(() => Math.min(100, (cursorMs.value / (timeline.value.total || 1)) * 100))

function skillLabel(s) {
  return s.name || String(s.skillId)
}

// dev 除錯用:於瀏覽器 console 檢查排程(正式 build 移除)
let dmgGroupCount = 0
if (import.meta.env.DEV) {
  window.__fxDebug = {
    stats: () => ({ groups: dmgGroupCount, pops: dmgPops.length, summons: summons.map((x) => ({ kind: x.kind, done: x.done, count: x.count })), gameNow, speed: speed.value }),
    cast: (id) => cast(skillById(id), null, true),
    reset: () => { dmgGroupCount = 0 },
    setMirror: (v) => { mirrorState.value = v },
  }
}

onMounted(() => {
  loadJob()
  loadBody()
  loadDamageFont()
  loadMobs()
  loadLarkness()
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <section class="fx-page">
    <header class="fx-head">
      <h1>{{ t('fxTest.title') }}</h1>
      <span class="fx-badge">DEV</span>
      <select v-model="job" class="fx-select">
        <option v-for="j in JOBS" :key="j" :value="j">{{ j }}</option>
      </select>
    </header>

    <div class="fx-stage-wrap">
      <div class="fx-stage-box">
        <canvas
          ref="canvasRef"
          class="fx-stage"
          tabindex="0"
          :width="STAGE_W"
          :height="STAGE_H"
          @keydown="onKey($event, true)"
          @keyup="onKey($event, false)"
          @focus="focused = true"
          @blur="onBlur"
        />
        <div v-if="!focused" class="fx-focus-hint">{{ t('fxTest.focusHint') }}</div>
      </div>
      <p v-if="body && !bodyReady" class="fx-note">{{ t('fxTest.bodyMissing') }}</p>

      <div class="fx-slots">
        <span class="fx-slots__title">{{ t('fxTest.slots') }}</span>
        <button
          v-for="(code, i) in SLOT_CODES"
          :key="code"
          type="button"
          class="fx-slot"
          :class="{ 'fx-slot--sel': selectingSlot === i }"
          :title="skillById(slots[i])?.name || ''"
          @click="clickSlot(i)"
          @contextmenu.prevent="clearSlot(i)"
        >
          <b>{{ SLOT_LABEL(code) }}</b>
          <span>{{ skillById(slots[i]) ? skillLabel(skillById(slots[i])) : '—' }}</span>
        </button>
        <span class="fx-muted fx-slots__hint">
          {{ selectingSlot != null ? t('fxTest.slotAssigning', { key: SLOT_LABEL(SLOT_CODES[selectingSlot]) }) : t('fxTest.slotHint') }}
        </span>
      </div>

      <div class="fx-controls">
        <label><input v-model="loop" type="checkbox"> {{ t('fxTest.loop') }}</label>
        <label><input v-model="showGuide" type="checkbox"> {{ t('fxTest.guide') }}</label>
        <label><input v-model="delayHits" type="checkbox"> {{ t('fxTest.delayHits') }}</label>
        <label>
          {{ t('fxTest.mirror') }}
          <select v-model="mirrorState" class="fx-select">
            <option value="light">{{ t('fxTest.mirrorLight') }}</option>
            <option value="dark">{{ t('fxTest.mirrorDark') }}</option>
            <option value="equilibrium">{{ t('fxTest.mirrorEq') }}</option>
          </select>
        </label>
        <label v-if="mobList.length">
          {{ t('fxTest.target') }}
          <select v-model="mobId" class="fx-select">
            <option v-for="m in mobList" :key="m.id" :value="m.id">{{ t(`fxTest.mob.${m.id}`, m.id) }}</option>
          </select>
        </label>
        <label><input v-model="showHitbox" type="checkbox"> {{ t('fxTest.hitbox') }}</label>
        <label><input v-model="orbPassive" type="checkbox"> {{ t('fxTest.orbPassive') }}</label>
        <label>{{ t('fxTest.orbBallSpeed') }} <input v-model.number="orbBallSpeed" type="number" min="10" step="50" class="fx-num"></label>
        <label>{{ t('fxTest.orbActSpeed') }} <input v-model.number="orbActSpeed" type="number" min="10" step="50" class="fx-num">px/s</label>
        <span class="fx-scale">
          <label><input v-model="showDamage" type="checkbox"> {{ t('fxTest.damage') }}</label>
          <label>{{ t('fxTest.dmgBase') }} <input v-model.number="dmgBase" type="number" min="0" step="100000" class="fx-num fx-num--wide"></label>
          <label>{{ t('fxTest.dmgVar') }} <input v-model.number="dmgVariance" type="number" min="0" max="100" class="fx-num">%</label>
          <label>{{ t('fxTest.critRate') }} <input v-model.number="critRate" type="number" min="0" max="100" class="fx-num">%</label>
          <label>{{ t('fxTest.critDmg') }} <input v-model.number="critDmg" type="number" min="0" class="fx-num">%</label>
        </span>
        <label>
          {{ t('fxTest.attackSpeed') }}
          <select v-model.number="stage" class="fx-select">
            <option v-for="st in STAGES" :key="st" :value="st">Stage {{ st }} (AS{{ 10 - st }}) ×{{ ((20 - st) / 16).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') }}</option>
          </select>
        </label>
        <span class="fx-scale">
          {{ t('fxTest.scaleFx') }}:
          <label><input v-model="scaleCast" type="checkbox"> {{ t('fxTest.cat.cast') }}</label>
          <label><input v-model="scaleHit" type="checkbox"> {{ t('fxTest.cat.hit') }}</label>
          <label><input v-model="scaleOther" type="checkbox"> {{ t('fxTest.cat.other') }}</label>
        </span>
        <label>
          {{ t('fxTest.speed') }}
          <select v-model.number="speed" class="fx-select">
            <option :value="0.25">0.25×</option>
            <option :value="0.5">0.5×</option>
            <option :value="1">1×</option>
            <option :value="2">2×</option>
          </select>
        </label>
        <label><input v-model="showLarkness" type="checkbox"> {{ t('fxTest.larkness') }}</label>
        <label>{{ t('fxTest.summonInterval') }} <input v-model.number="summonInterval" type="number" min="100" step="100" class="fx-num">ms</label>
        <span class="fx-scale">
          {{ t('fxTest.teleport') }}:
          <label>{{ t('fxTest.tpInterval') }} <input v-model.number="teleportBase" type="number" min="0" step="30" class="fx-num">ms</label>
          <label><input v-model="teleportScaleAS" type="checkbox"> {{ t('fxTest.tpScaleAS') }} → {{ teleportCooldown }}ms</label>
          <label>{{ t('fxTest.tpDist') }} <input v-model.number="teleportDist" type="number" min="0" step="10" class="fx-num">px</label>
          <label>{{ t('fxTest.tpUp') }} <input v-model.number="teleportUp" type="number" min="0" step="10" class="fx-num">px</label>
        </span>
        <button type="button" class="fx-btn" @click="stop">{{ t('fxTest.stop') }}</button>
        <span v-if="loading" class="fx-muted">{{ t('fxTest.loading') }}</span>
      </div>

      <div v-if="activeSkill" class="fx-timeline">
        <div class="fx-timeline__head">
          <template v-if="timeline.act && timeline.sc">
            <span>{{ t('fxTest.action') }}: <b>{{ timeline.act.name }}</b></span>
            <span>{{ t('fxTest.baseTotal') }} {{ timeline.act.totalMs }}ms</span>
            <span>
              Stage {{ stage }}: <b>{{ timeline.sc.total }}ms</b>
              <span v-if="timeline.sc.total !== timeline.sc.rawTotal" class="fx-muted">({{ fmtMs(timeline.sc.rawTotal) }})</span>
            </span>
            <span class="fx-pre">{{ t('fxTest.preHit') }} {{ fmtMs(timeline.sc.preHit) }}ms</span>
          </template>
          <span v-else class="fx-muted">{{ t('fxTest.noAction') }}</span>
          <span class="fx-hb">{{ t('fxTest.hitbox') }} {{ hitboxLabel(activeSkill) }}</span>
          <span v-if="activeSkill.attackDelay">attackDelay {{ activeSkill.attackDelay.atMax ?? activeSkill.attackDelay.raw }}ms</span>
          <span v-for="m in hitMarks" :key="m.node" class="fx-dmg-label">{{ t('fxTest.dmgAt') }} {{ m.node }} {{ fmtMs(m.at) }}ms</span>
          <span class="fx-muted">{{ Math.round(cursorMs) }} / {{ Math.round(timeline.total) }}ms</span>
        </div>
        <div class="fx-timeline__bar">
          <div
            v-for="seg in timeline.segs"
            :key="seg.key"
            class="fx-seg"
            :class="[seg.pre ? 'fx-seg--pre' : 'fx-seg--post', { 'fx-seg--floor': seg.floored }]"
            :style="{ width: seg.pct + '%' }"
            :title="`${seg.pose}[${seg.frame}] ${seg.base}ms → ${fmtMs(seg.scaled)}ms`"
          >{{ fmtMs(seg.scaled) }}</div>
          <div
            v-for="m in hitMarks"
            :key="m.node"
            class="fx-dmg"
            :style="{ left: Math.min(100, (m.at / (timeline.total || 1)) * 100) + '%' }"
            :title="`${m.node} ${fmtMs(m.at)}ms`"
          />
          <div class="fx-cursor" :style="{ left: cursorPct + '%' }" />
        </div>
        <p class="fx-note">{{ t('fxTest.timelineNote') }}</p>
      </div>

      <div v-if="activeSkill" class="fx-nodes">
        <span class="fx-nodes__title">{{ skillLabel(activeSkill) }} · {{ activeSkill.skillId }}</span>
        <button type="button" class="fx-chip" @click="onSkillButton(activeSkill)">{{ t('fxTest.playAll') }}</button>
        <button
          v-for="(info, node) in activeSkill.nodes"
          :key="node"
          type="button"
          class="fx-chip"
          :class="{ 'fx-chip--on': activeNodes.includes(node) }"
          @click="onSkillButton(activeSkill, node)"
        >
          {{ node }}
          <small>
            {{ info.frames }}f · {{ nodeScaled(node) ? fmtMs(info.durationMs * asMult) : info.durationMs }}ms
            <template v-if="nodeHitDelay(activeSkill, node) != null"> · {{ nodeScaled(node) ? fmtMs(nodeHitDelay(activeSkill, node) * asMult) : nodeHitDelay(activeSkill, node) }}</template>
          </small>
        </button>
      </div>
    </div>

    <p v-if="loadError" class="fx-error">{{ t('fxTest.loadError', { msg: loadError }) }}</p>

    <div v-for="g in grouped" :key="g.key" class="fx-group">
      <h2>{{ t(`fxTest.groups.${g.key}`) }}</h2>
      <div class="fx-grid">
        <button
          v-for="s in g.skills"
          :key="s.skillId"
          type="button"
          class="fx-skill"
          :class="{ 'fx-skill--on': activeSkill?.skillId === s.skillId, 'fx-skill--assign': selectingSlot != null }"
          @click="onSkillButton(s)"
        >
          <span>{{ skillLabel(s) }}</span>
          <small>{{ s.skillId }} · {{ Object.keys(s.nodes).length }}</small>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.fx-page { padding: 1rem 1.25rem 3rem; color: #e8edf2; }
.fx-head { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; }
.fx-head h1 { font-size: 1.2rem; margin: 0; }
.fx-badge { font-size: 0.65rem; padding: 2px 6px; border-radius: 4px; background: #ff8a3d; color: #1a1a1a; font-weight: 800; }
.fx-select { background: #232838; color: #e8edf2; border: 1px solid #3d4554; border-radius: 4px; padding: 2px 6px; }
.fx-stage-wrap { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 1rem; }
.fx-stage {
  width: 100%; max-width: 960px; aspect-ratio: 4 / 3;
  background: radial-gradient(ellipse at 50% 80%, #1d2233 0%, #0e1018 70%);
  border: 1px solid #2f3642; border-radius: 8px;
}
.fx-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; font-size: 0.85rem; }
.fx-btn { background: #3e8ab8; color: #fff; border: 0; border-radius: 4px; padding: 0.25rem 0.8rem; cursor: pointer; }
.fx-muted { color: #8ea6b8; }
.fx-nodes { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; max-width: 960px; }
.fx-nodes__title { font-weight: 700; color: #ffc857; margin-right: 0.4rem; }
.fx-chip {
  background: #232838; color: #c9d2dd; border: 1px solid #3d4554; border-radius: 999px;
  padding: 0.15rem 0.6rem; font-size: 0.75rem; cursor: pointer;
}
.fx-chip small { color: #6b7393; }
.fx-chip--on { border-color: #ffc857; color: #ffc857; }
.fx-error { color: #ff8a8a; }
.fx-timeline { max-width: 960px; display: flex; flex-direction: column; gap: 4px; }
.fx-timeline__head { display: flex; flex-wrap: wrap; gap: 1rem; font-size: 0.8rem; color: #c9d2dd; }
.fx-timeline__head b { color: #ffc857; }
.fx-pre { color: #ff9d6b; }
.fx-timeline__bar { position: relative; display: flex; height: 22px; background: #151924; border: 1px solid #2f3642; border-radius: 4px; overflow: hidden; }
.fx-seg { display: flex; align-items: center; justify-content: center; font-size: 0.65rem; color: rgba(0,0,0,0.75); border-right: 1px solid rgba(0,0,0,0.35); overflow: hidden; white-space: nowrap; }
.fx-seg--pre { background: #ff9d6b; }
.fx-seg--post { background: #5faee4; }
.fx-scale { display: inline-flex; gap: 0.6rem; align-items: center; }
.fx-seg--floor { box-shadow: inset 0 0 0 2px #ffe14d; }
.fx-dmg { position: absolute; top: -2px; bottom: -2px; width: 2px; background: #ff4d6d; }
.fx-dmg-label { color: #ff6b85; }
.fx-hb { color: #7fe08f; }
.fx-num--wide { width: 7em !important; }
.fx-num { width: 4.2em; background: #232838; color: #e8edf2; border: 1px solid #3d4554; border-radius: 4px; padding: 1px 4px; }
.fx-cursor { position: absolute; top: 0; bottom: 0; width: 2px; background: #fff; box-shadow: 0 0 4px #fff; }
.fx-note { margin: 0; font-size: 0.7rem; color: #6b7393; }
.fx-group h2 { font-size: 0.9rem; color: #8ea6b8; margin: 1rem 0 0.4rem; }
.fx-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 0.5rem; }
.fx-skill {
  display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
  background: #1a1f2c; color: #e8edf2; border: 1px solid #2f3642; border-radius: 6px;
  padding: 0.5rem 0.65rem; cursor: pointer; text-align: left; font-size: 0.85rem;
}
.fx-skill small { color: #6b7393; font-size: 0.7rem; }
.fx-skill:hover { border-color: #5faee4; }
.fx-skill--on { border-color: #ffc857; background: #262b3a; }
.fx-stage-box { position: relative; max-width: 960px; }
.fx-stage:focus { outline: 2px solid #ffc857; outline-offset: 1px; }
.fx-focus-hint {
  position: absolute; top: 10px; left: 50%; transform: translateX(-50%); pointer-events: none;
  background: rgba(0,0,0,0.55); color: #ffc857; font-size: 0.8rem; padding: 0.2rem 0.7rem; border-radius: 999px;
}
.fx-slots { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; max-width: 960px; }
.fx-slots__title { font-size: 0.8rem; color: #8ea6b8; margin-right: 0.25rem; }
.fx-slots__hint { font-size: 0.72rem; }
.fx-slot {
  display: flex; flex-direction: column; align-items: flex-start; width: 84px; padding: 0.2rem 0.4rem;
  background: #1a1f2c; color: #c9d2dd; border: 1px solid #2f3642; border-radius: 6px; cursor: pointer; font-size: 0.68rem;
}
.fx-slot b { color: #ffc857; font-size: 0.75rem; }
.fx-slot span { width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.fx-slot--sel { border-color: #ffc857; box-shadow: 0 0 0 1px #ffc857; }
.fx-skill--assign { border-style: dashed; }
</style>
