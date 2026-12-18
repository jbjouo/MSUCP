// Evan — 2 轉技能(數值與 wz 2211.img common 一致)
// 熟練度(Spell Mastery)由 JOB_ATT_META.evan 處理;Return Flash(怪物減益,Mir 返回技)不收
// Partners(Mir 技能後 5 秒傷害 +20%)不收(使用者確認)

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/evan/Skill_${skillId}.png`)

export const EVAN_2ND_SKILLS = [
  {
    id: 'evan_high_wisdom',
    name: 'High Wisdom',
    imageUrl: ICON(22110015),
    jobs: ['evan'],
    advancement: 2,
    kind: 'passive',
    stats: { int: 40 },
    cp: { role: 'passive' },
  },
  {
    id: 'evan_spell_mastery',
    name: 'Spell Mastery',
    imageUrl: ICON(22110018),
    jobs: ['evan'],
    advancement: 2,
    kind: 'passive',
    // MATK +10(x)、爆擊率 +15(cr 10+d(x/2));裝備短杖時爆擊率再 +5(API 說明)
    contribute(ctx) {
      return { matk: 10, critRate: 15 + (ctx.weaponSubType === 'wand' ? 5 : 0) }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'evan_agile_magic',
    name: 'Agile Magic',
    imageUrl: ICON(22110026),
    jobs: ['evan'],
    advancement: 2,
    kind: 'passive',
    stats: { int: 20 },   // intX x(攻速不收)
    cp: { role: 'passive' },
  },
]

export const EVAN_2ND_SIM_SKILLS     = EVAN_2ND_SKILLS.filter((s) => s.sim)
export const EVAN_2ND_PASSIVE_SKILLS = EVAN_2ND_SKILLS.filter((s) => s.cp?.role === 'passive')
export const EVAN_2ND_BUFFS          = EVAN_2ND_SKILLS.filter((s) => s.cp?.role === 'buff')
export const EVAN_2ND_BATTLE_BUFFS   = EVAN_2ND_SKILLS.filter((s) => s.battle)
export const EVAN_2ND_VMATRIX_SKILLS = EVAN_2ND_SKILLS.filter((s) => s.vmatrix)
