// Corsair — 彙整 barrel
// 槍神目前只收錄 CP 被動 / buff(未列入戰鬥模擬);0 轉無專屬技能(共用技能在 _shared)

import { CORSAIR_1ST_SKILLS } from './1st.js'
import { CORSAIR_2ND_SKILLS } from './2nd.js'
import { CORSAIR_3RD_SKILLS } from './3rd.js'
import { CORSAIR_4TH_SKILLS } from './4th.js'
import { CORSAIR_5TH_SKILLS } from './5th.js'
import { CORSAIR_HYPER_SKILLS, CORSAIR_HYPER_ACTIVE_SKILLS } from './hyper.js'

const TIERED = [
  ...CORSAIR_1ST_SKILLS,
  ...CORSAIR_2ND_SKILLS,
  ...CORSAIR_3RD_SKILLS,
  ...CORSAIR_4TH_SKILLS,
  ...CORSAIR_5TH_SKILLS,
]

export const CORSAIR_SKILLS = [...TIERED, ...CORSAIR_HYPER_SKILLS, ...CORSAIR_HYPER_ACTIVE_SKILLS]

export const CORSAIR_SIM_SKILLS = TIERED.filter((s) => s.sim)

export const CORSAIR_PASSIVE_SKILLS = [
  ...TIERED.filter((s) => s.cp?.role === 'passive'),
  ...CORSAIR_HYPER_ACTIVE_SKILLS.filter((s) => s.cp?.role === 'passive'),
]

export const CORSAIR_BUFFS = [
  ...TIERED.filter((s) => s.cp?.role === 'buff'),
  ...CORSAIR_HYPER_ACTIVE_SKILLS.filter((s) => s.cp?.role === 'buff'),
]

export const CORSAIR_BATTLE_BUFFS = TIERED.filter((s) => s.battle)

export const CORSAIR_VMATRIX_SKILLS = TIERED.filter((s) => s.vmatrix)

export const CORSAIR_HYPER_SKILLS_ALL = CORSAIR_HYPER_SKILLS

export const CORSAIR_LINK_SKILLS = []
