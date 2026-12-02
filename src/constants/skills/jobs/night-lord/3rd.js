// Night Lord — 3 轉技能
// 排除:Enveloping Darkness(HP% / 抗性)、Shadow Partner(分身追擊,非 CP 屬性)

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/nightlord/Skill_${skillId}.png`)

export const NIGHT_LORD_3RD_SKILLS = [
  {
    id: 'nl_expert_throwing_star_handling',
    name: 'Expert Throwing Star Handling',
    imageUrl: ICON(4110012),
    jobs: ['nightlord'],
    advancement: 3,
    kind: 'passive',
    stats: { finalDmg: 25, critRate: 20 },
    cp: { role: 'passive' },
  },
  {
    id: 'nl_alchemic_adrenaline',
    name: 'Alchemic Adrenaline',
    imageUrl: ICON(4110014),
    jobs: ['nightlord'],
    advancement: 3,
    kind: 'passive',
    stats: { critDmg: 10 },
    cp: { role: 'passive' },
  },
  {
    id: 'nl_spirit_of_the_star',
    name: 'Spirit of the Star',
    imageUrl: ICON(4110016),
    jobs: ['nightlord'],
    advancement: 3,
    kind: 'passive',
    stats: { atk: 10 },
    cp: { role: 'passive' },
  },
]

export const NIGHT_LORD_3RD_SIM_SKILLS     = NIGHT_LORD_3RD_SKILLS.filter((s) => s.sim)
export const NIGHT_LORD_3RD_PASSIVE_SKILLS = NIGHT_LORD_3RD_SKILLS.filter((s) => s.cp?.role === 'passive')
export const NIGHT_LORD_3RD_BUFFS          = NIGHT_LORD_3RD_SKILLS.filter((s) => s.cp?.role === 'buff')
export const NIGHT_LORD_3RD_BATTLE_BUFFS   = NIGHT_LORD_3RD_SKILLS.filter((s) => s.battle)
export const NIGHT_LORD_3RD_VMATRIX_SKILLS = NIGHT_LORD_3RD_SKILLS.filter((s) => s.vmatrix)
