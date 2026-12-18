// Corsair — 4 轉技能
// 4 轉被動 / buff 吃 Combat Orders(+1 級:被動 ctx.skillLevelBonus、buff ctx.effectiveLevel);
// 公式與 wz(522.img common)一致(x = 技能等級):
//   Majestic Presence  padX x / pdR 8(熟練度 55+u(x/2) 由 JOB_ATT_META 處理)→ ATT、終傷 8
//   Ahoy Mateys        被動 criticaldamage 10+x                              → 爆傷(Lv15 = 25)
//                      船員召喚時 w 3x / z 2+d(x/5) / s 5+d(x/3)             → ATT、爆傷、爆擊率
//                        (All Aboard 召喚 120 秒 / CD 45 秒,實戰可常駐 → 做成一般 buff 開關)
//   Aggressive Stance  indieDamR 5+x(攻擊命中即獲得、命中刷新 10 秒)          → Damage(實戰常駐 → 一般 buff)
//   Jolly Roger        indiePadR x(可自動 Buff)                              → ATT%
//   Parrotargetting    被動 criticaldamage x+10                              → 爆傷(Lv10 = 20);標記目標終傷 +25% 不收
// 排除:Quickdraw(機率強化下一擊)、Double Down(隨機骰子,不收)、
//   Hero's Will、Maple Warrior(共用 all-jobs)、攻擊 / 召喚技能本體

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/corsair/Skill_${skillId}.png`)

// CP tooltip 來源標籤:「Buff: <名稱>」
function buffLabel(ctx, skill) {
  const name = skill.nameKey && ctx.t ? ctx.t(skill.nameKey) : skill.name
  return ctx.t ? ctx.t('cp.tip.buffPrefix', { name }) : `Buff: ${name}`
}

export const CORSAIR_4TH_SKILLS = [
  {
    id: 'cs_majestic_presence',
    name: 'Majestic Presence',
    imageUrl: ICON(5220020),
    jobs: ['corsair'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 30,
    contribute(ctx) {
      const x = 30 + (ctx.skillLevelBonus || 0)
      return { atk: x, finalDmg: 8 }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'cs_ahoy_mateys',
    name: 'Ahoy Mateys',
    imageUrl: ICON(5220019),
    jobs: ['corsair'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 15,
    contribute(ctx) {
      const x = 15 + (ctx.skillLevelBonus || 0)
      return { critDmg: 10 + x }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'cs_parrotargetting',
    name: 'Parrotargetting',
    imageUrl: ICON(5221015),
    jobs: ['corsair'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 10,
    contribute(ctx) {
      const x = 10 + (ctx.skillLevelBonus || 0)
      return { critDmg: x + 10 }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'cs_ahoy_mateys_crew',
    name: 'Ahoy Mateys (Crew)',
    nameKey: 'skills.corsair.ahoy_mateys_crew.name',
    icon: ICON(5210015),
    imageUrl: ICON(5210015),
    jobs: ['corsair'],
    advancement: 4,
    kind: 'buff',
    baseLevel: 15,
    contribute(ctx) {
      const x = ctx.effectiveLevel || 15
      const label = buffLabel(ctx, this)
      return [
        { key: 'atk', label, value: 3 * x },
        { key: 'critDmg', label, value: 2 + Math.floor(x / 5), isPct: true },
        { key: 'critRate', label, value: 5 + Math.floor(x / 3), isPct: true },
      ]
    },
    cp: { role: 'buff' },
  },
  {
    id: 'cs_aggressive_stance',
    name: 'Aggressive Stance',
    icon: ICON(5220012),
    imageUrl: ICON(5220012),
    jobs: ['corsair'],
    advancement: 4,
    kind: 'buff',
    baseLevel: 10,
    contribute(ctx) {
      const x = ctx.effectiveLevel || 10
      return [{ key: 'dmgPct', label: buffLabel(ctx, this), value: 5 + x, isPct: true }]
    },
    cp: { role: 'buff' },
  },
  {
    id: 'cs_jolly_roger',
    name: 'Jolly Roger',
    icon: ICON(5221018),
    imageUrl: ICON(5221018),
    jobs: ['corsair'],
    advancement: 4,
    kind: 'buff',
    baseLevel: 20,
    contribute(ctx) {
      const x = ctx.effectiveLevel || 20
      return [{ key: 'atkPct', label: buffLabel(ctx, this), value: x, isPct: true }]
    },
    cp: { role: 'buff' },
  },
]
