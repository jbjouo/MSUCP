// Evan — 3 轉技能(數值與 wz 2214.img common 一致)
// 排除:Magic Resistance(抗性)、Elemental Decrease 主動效果(怪物屬性抗性 −10%,屬戰鬥模擬)、Magic Debris / 攻擊技

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/evan/Skill_${skillId}.png`)

export const EVAN_3RD_SKILLS = [
  {
    id: 'evan_critical_magic',
    name: 'Critical Magic',
    imageUrl: ICON(22140018),
    jobs: ['evan'],
    advancement: 3,
    kind: 'passive',
    stats: { critRate: 30, critDmg: 20 },   // prop 10+2*x / criticaldamage 10+x
    cp: { role: 'passive' },
  },
  {
    id: 'evan_dragon_potential',
    name: 'Dragon Potential',
    imageUrl: ICON(22140021),
    jobs: ['evan'],
    advancement: 3,
    kind: 'passive',
    stats: { ignoreDef: 20 },   // ignoreMobpdpR x
    cp: { role: 'passive' },
  },
  {
    id: 'evan_elemental_decrease',
    name: 'Elemental Decrease',
    imageUrl: ICON(22141016),
    jobs: ['evan'],
    advancement: 3,
    kind: 'passive',
    stats: { finalDmg: 17 },   // 被動效果 mdR x+3(Lv14)
    cp: { role: 'passive' },
  },
  {
    id: 'evan_magic_amplification',
    name: 'Magic Amplification',
    imageUrl: ICON(22140020),
    jobs: ['evan'],
    advancement: 3,
    kind: 'passive',
    stats: { finalDmg: 30 },   // z 10+2*x(MP 消耗 130%;被動,使用者確認)
    cp: { role: 'passive' },
  },
]

export const EVAN_3RD_SIM_SKILLS     = EVAN_3RD_SKILLS.filter((s) => s.sim)
export const EVAN_3RD_PASSIVE_SKILLS = EVAN_3RD_SKILLS.filter((s) => s.cp?.role === 'passive')
export const EVAN_3RD_BUFFS          = EVAN_3RD_SKILLS.filter((s) => s.cp?.role === 'buff')
export const EVAN_3RD_BATTLE_BUFFS   = EVAN_3RD_SKILLS.filter((s) => s.battle)
export const EVAN_3RD_VMATRIX_SKILLS = EVAN_3RD_SKILLS.filter((s) => s.vmatrix)
