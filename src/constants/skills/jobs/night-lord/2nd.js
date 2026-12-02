// Night Lord — 2 轉技能
// 熟練度(Claw Mastery 50%)由 JOB_ATT_META.nightlord 統一處理,不在此收錄

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/nightlord/Skill_${skillId}.png`)

export const NIGHT_LORD_2ND_SKILLS = [
  {
    id: 'nl_critical_throw',
    name: 'Critical Throw',
    imageUrl: ICON(4100001),
    jobs: ['nightlord'],
    advancement: 2,
    kind: 'passive',
    stats: { critRate: 50, critDmg: 5 },
    cp: { role: 'passive' },
  },
  {
    id: 'nl_physical_training',
    name: 'Physical Training',
    imageUrl: ICON(4100007),
    jobs: ['nightlord'],
    advancement: 2,
    kind: 'passive',
    stats: { luk: 30, dex: 30 },
    cp: { role: 'passive' },
  },
  {
    id: 'nl_agile_claws',
    name: 'Agile Claws',
    imageUrl: ICON(4100017),
    jobs: ['nightlord'],
    advancement: 2,
    kind: 'passive',
    stats: { luk: 20 },
    cp: { role: 'passive' },
  },
]

export const NIGHT_LORD_2ND_SIM_SKILLS     = NIGHT_LORD_2ND_SKILLS.filter((s) => s.sim)
export const NIGHT_LORD_2ND_PASSIVE_SKILLS = NIGHT_LORD_2ND_SKILLS.filter((s) => s.cp?.role === 'passive')
export const NIGHT_LORD_2ND_BUFFS          = NIGHT_LORD_2ND_SKILLS.filter((s) => s.cp?.role === 'buff')
export const NIGHT_LORD_2ND_BATTLE_BUFFS   = NIGHT_LORD_2ND_SKILLS.filter((s) => s.battle)
export const NIGHT_LORD_2ND_VMATRIX_SKILLS = NIGHT_LORD_2ND_SKILLS.filter((s) => s.vmatrix)
