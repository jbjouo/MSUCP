// Paladin — 5 轉技能
//   Impenetrable Skin(400011066)被動:STR = V 等級(wz strX x;Lv25 = 25 / Lv30 = 30)— V 矩陣面板輸入等級
//     主動效果(被擊中傷害 +6%、最多 5 層,17 秒)未收錄
//   共用(不在此):Rope Lift / Decent 系列 / Blink(all-jobs)、MWGB(adventurer)
//   未收錄(使用者確認):Weapon Aura / Divine Echo、攻擊技能、Boost 核心

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/paladin/Skill_${skillId}.png`)

const PALADIN_5TH_SKILLS = [
  {
    id: 'pal_impenetrable_skin',
    name: 'Impenetrable Skin',
    nameKey: 'vmatrix.skills.pal_impenetrable_skin',
    imageUrl: ICON(400011066),
    jobs: ['paladin'],
    advancement: 5,
    kind: 'buff',
    vmatrix: { kind: 'skill', passive: { type: 'stat', statKey: 'str', per: 1 } },
  },
]

export const PALADIN_5TH_SIM_SKILLS     = PALADIN_5TH_SKILLS.filter((s) => s.sim)
export const PALADIN_5TH_PASSIVE_SKILLS = PALADIN_5TH_SKILLS.filter((s) => s.cp?.role === 'passive')
export const PALADIN_5TH_BUFFS          = PALADIN_5TH_SKILLS.filter((s) => s.cp?.role === 'buff')
export const PALADIN_5TH_BATTLE_BUFFS   = PALADIN_5TH_SKILLS.filter((s) => s.battle)
export const PALADIN_5TH_VMATRIX_SKILLS = PALADIN_5TH_SKILLS.filter((s) => s.vmatrix)
