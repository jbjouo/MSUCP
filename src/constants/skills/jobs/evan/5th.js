// Evan — 5 轉技能
//   Spiral of Mana(400021095)被動:MATK = 5 + V 等級(wz madX 5+x;Lv25 = 30 / Lv30 = 35)— V 矩陣面板輸入等級
//   共用(不在此):Decent 系列 / Blink(all-jobs)、MWGB(adventurer + heroes)、Mana Overload(magician branch)
//   Boost 核心(Mana Burst / Dragon Spark / Circle 系列 Final Damage)只增強單一技能,不收錄
//   待確認:Freud's Wisdom(英雄團共用 V,層數 buff)、Elemental Barrage(每元素終傷 +5%、10 秒)

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/evan/Skill_${skillId}.png`)

const EVAN_5TH_SKILLS = [
  {
    id: 'evan_spiral_of_mana',
    name: 'Spiral of Mana',
    nameKey: 'vmatrix.skills.evan_spiral_of_mana',
    imageUrl: ICON(400021095),
    jobs: ['evan'],
    advancement: 5,
    kind: 'attack',
    vSlot: 4,
    vmatrix: { kind: 'skill', passive: { type: 'stat', statKey: 'matk', per: 1, base: 5 } },
  },
]

export const EVAN_5TH_SIM_SKILLS     = EVAN_5TH_SKILLS.filter((s) => s.sim)
export const EVAN_5TH_PASSIVE_SKILLS = EVAN_5TH_SKILLS.filter((s) => s.cp?.role === 'passive')
export const EVAN_5TH_BUFFS          = EVAN_5TH_SKILLS.filter((s) => s.cp?.role === 'buff')
export const EVAN_5TH_BATTLE_BUFFS   = EVAN_5TH_SKILLS.filter((s) => s.battle)
export const EVAN_5TH_VMATRIX_SKILLS = EVAN_5TH_SKILLS.filter((s) => s.vmatrix)
