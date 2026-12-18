// Paladin — 2 轉技能(數值與 wz 120.img common 一致)
// 熟練度(Weapon Mastery)由 JOB_ATT_META.paladin 統一處理;Vessel of Light 由 4 轉 Greater Vessel of Light 取代(見 4th.js)

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/paladin/Skill_${skillId}.png`)

export const PALADIN_2ND_SKILLS = [
  {
    id: 'pal_agile_arms',
    name: 'Agile Arms',
    imageUrl: ICON(1200004),
    jobs: ['paladin'],
    advancement: 2,
    kind: 'passive',
    stats: { str: 20 },
    cp: { role: 'passive' },
  },
  {
    id: 'pal_physical_training',
    name: 'Physical Training',
    imageUrl: ICON(1200009),
    jobs: ['paladin'],
    advancement: 2,
    kind: 'passive',
    stats: { str: 30, dex: 30 },
    cp: { role: 'passive' },
  },
]

export const PALADIN_2ND_SIM_SKILLS     = PALADIN_2ND_SKILLS.filter((s) => s.sim)
export const PALADIN_2ND_PASSIVE_SKILLS = PALADIN_2ND_SKILLS.filter((s) => s.cp?.role === 'passive')
export const PALADIN_2ND_BUFFS          = PALADIN_2ND_SKILLS.filter((s) => s.cp?.role === 'buff')
export const PALADIN_2ND_BATTLE_BUFFS   = PALADIN_2ND_SKILLS.filter((s) => s.battle)
export const PALADIN_2ND_VMATRIX_SKILLS = PALADIN_2ND_SKILLS.filter((s) => s.vmatrix)
