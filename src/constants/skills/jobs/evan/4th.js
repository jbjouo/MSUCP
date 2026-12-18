// Evan — 4 轉技能(公式與 wz 2217.img common 一致;x = 技能等級,吃 Combat Orders)
//   Magic Mastery          MATK 10+x、爆傷 10+d(x/2)(熟練度由 JOB_ATT_META 處理)
//   Dragon Fury            MATK% madR 10+x
//   High Dragon Potential  Boss 傷害 bdR x
//   Blessing of the Onyx   MATK emad 25+x(防禦不收)
// 排除:Onyx Will(受傷減少 / 抗擊退)、Dark Fog(只對自身爆擊率)、攻擊技能

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/evan/Skill_${skillId}.png`)

export const EVAN_4TH_SKILLS = [
  {
    id: 'evan_magic_mastery',
    name: 'Magic Mastery',
    imageUrl: ICON(22170071),
    jobs: ['evan'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 20,
    contribute(ctx) {
      const x = 20 + (ctx.skillLevelBonus || 0)
      return { matk: 10 + x, critDmg: 10 + Math.floor(x / 2) }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'evan_dragon_fury',
    name: 'Dragon Fury',
    imageUrl: ICON(22170074),
    jobs: ['evan'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 20,
    contribute(ctx) {
      return { matkPct: 10 + 20 + (ctx.skillLevelBonus || 0) }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'evan_high_dragon_potential',
    name: 'High Dragon Potential',
    imageUrl: ICON(22170075),
    jobs: ['evan'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 20,
    contribute(ctx) {
      return { bossDmg: 20 + (ctx.skillLevelBonus || 0) }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'evan_blessing_of_the_onyx',
    name: 'Blessing of the Onyx',
    icon: ICON(22171073),
    imageUrl: ICON(22171073),
    jobs: ['evan'],
    advancement: 4,
    kind: 'buff',
    baseLevel: 30,
    contribute(ctx) {
      const x = ctx.effectiveLevel || 30
      return [{ key: 'matk', value: 25 + x }]
    },
    cp: { role: 'buff' },
  },
]

export const EVAN_4TH_SIM_SKILLS     = EVAN_4TH_SKILLS.filter((s) => s.sim)
export const EVAN_4TH_PASSIVE_SKILLS = EVAN_4TH_SKILLS.filter((s) => s.cp?.role === 'passive')
export const EVAN_4TH_BUFFS          = EVAN_4TH_SKILLS.filter((s) => s.cp?.role === 'buff')
export const EVAN_4TH_BATTLE_BUFFS   = EVAN_4TH_SKILLS.filter((s) => s.battle)
export const EVAN_4TH_VMATRIX_SKILLS = EVAN_4TH_SKILLS.filter((s) => s.vmatrix)
