// Paladin — 3 轉技能(數值與 wz 121.img common 一致)
// 排除:Achilles(受傷減少)、HP Recovery、Noble Demand(敵人減益)、Rush / Divine Charge(攻擊)

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/paladin/Skill_${skillId}.png`)

export const PALADIN_3RD_SKILLS = [
  {
    id: 'pal_shield_mastery',
    name: 'Shield Mastery',
    imageUrl: ICON(1210001),
    jobs: ['paladin'],
    advancement: 3,
    kind: 'passive',
    // 裝備盾牌或念珠時 ATT +10(wz y = x;抗性 / 防禦 / 格擋不收)
    contribute(ctx) {
      return ['shield', 'rosary'].includes(ctx.secondarySubType) ? { atk: 10 } : null
    },
    cp: { role: 'passive' },
  },
  {
    id: 'pal_divine_shield',
    name: 'Divine Shield',
    icon: ICON(1210016),
    imageUrl: ICON(1210016),
    jobs: ['paladin'],
    advancement: 3,
    kind: 'buff',
    // 被擊中時觸發,持續 90 秒 ATT +20(wz epad 2*x)
    stats: { atk: 20 },
    cp: { role: 'buff' },
  },
  {
    id: 'pal_parashock_guard',
    name: 'Parashock Guard',
    icon: ICON(1211014),
    imageUrl: ICON(1211014),
    jobs: ['paladin'],
    advancement: 3,
    kind: 'buff',
    // 自身 ATT +20(wz indiePad 2*x)
    stats: { atk: 20 },
    cp: { role: 'buff' },
  },
  {
    id: 'pal_combat_orders',
    name: 'Combat Orders',
    icon: ICON(1211011),
    imageUrl: ICON(1211011),
    jobs: ['paladin'],
    advancement: 3,
    kind: 'buff',
    // 聖騎士本體 Combat Orders:全技能 +2 級(wz x = u(x/19),Lv20 = 2);與共用 Combat Orders(+1)同組互斥
    skillLevelBonus: 2,
    cp: { role: 'buff', group: 'combat_orders' },
  },
]

export const PALADIN_3RD_SIM_SKILLS     = PALADIN_3RD_SKILLS.filter((s) => s.sim)
export const PALADIN_3RD_PASSIVE_SKILLS = PALADIN_3RD_SKILLS.filter((s) => s.cp?.role === 'passive')
export const PALADIN_3RD_BUFFS          = PALADIN_3RD_SKILLS.filter((s) => s.cp?.role === 'buff')
export const PALADIN_3RD_BATTLE_BUFFS   = PALADIN_3RD_SKILLS.filter((s) => s.battle)
export const PALADIN_3RD_VMATRIX_SKILLS = PALADIN_3RD_SKILLS.filter((s) => s.vmatrix)
