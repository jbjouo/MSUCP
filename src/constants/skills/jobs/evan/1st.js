// Evan — 1 轉技能(數值與 wz 2200.img common 一致)
// 排除:Dragon Soul(防禦 / 移速 / MP 吸收)、Magic Guard

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/evan/Skill_${skillId}.png`)

export const EVAN_1ST_SKILLS = [
  {
    id: 'evan_magic_link',
    name: 'Magic Link',
    imageUrl: ICON(22000014),
    jobs: ['evan'],
    advancement: 1,
    kind: 'passive',
    stats: { matk: 20 },   // madX 5+x(MP% 不收)
    cp: { role: 'passive' },
  },
]

export const EVAN_1ST_SIM_SKILLS     = EVAN_1ST_SKILLS.filter((s) => s.sim)
export const EVAN_1ST_PASSIVE_SKILLS = EVAN_1ST_SKILLS.filter((s) => s.cp?.role === 'passive')
export const EVAN_1ST_BUFFS          = EVAN_1ST_SKILLS.filter((s) => s.cp?.role === 'buff')
export const EVAN_1ST_BATTLE_BUFFS   = EVAN_1ST_SKILLS.filter((s) => s.battle)
