// Night Lord — 4 轉技能
// 4 轉被動吃 Combat Orders(+1 級,ctx.skillLevelBonus);公式與 wz(412.img common)一致(x = 技能等級):
//   Claw Expert   x / criticaldamage d(x/3)                 → ATT = x、爆傷 = floor(x/3)(熟練度由 JOB_ATT_META 處理)
//   Dark Harmony  padX 5+d(x/2) / ignoreMobpdpR x / pdR 2+d(x/5) → ATT、無視防禦、終傷(pdR = API 的 Final Damage)
//   Frailty Curse bdR u(x/3)                                 → Boss 傷害(Lv30 = 10、CO Lv31 = 11)
// 排除:Shadow Shifter(閃避 / 抗擊退)、Toxic Venom(DoT)、Night Lord's Mark(追擊)、攻擊技能本體

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/nightlord/Skill_${skillId}.png`)

export const NIGHT_LORD_4TH_SKILLS = [
  {
    id: 'nl_claw_expert',
    name: 'Claw Expert',
    imageUrl: ICON(4120012),
    jobs: ['nightlord'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 30,
    contribute(ctx) {
      const x = 30 + (ctx.skillLevelBonus || 0)
      return { atk: x, critDmg: Math.floor(x / 3) }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'nl_dark_harmony',
    name: 'Dark Harmony',
    imageUrl: ICON(4120014),
    jobs: ['nightlord'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 30,
    contribute(ctx) {
      const x = 30 + (ctx.skillLevelBonus || 0)
      return { atk: 5 + Math.floor(x / 2), ignoreDef: x, finalDmg: 2 + Math.floor(x / 5) }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'nl_frailty_curse',
    name: 'Frailty Curse',
    imageUrl: ICON(4121015),
    jobs: ['nightlord'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 30,
    contribute(ctx) {
      const x = 30 + (ctx.skillLevelBonus || 0)
      return { bossDmg: Math.ceil(x / 3) }
    },
    cp: { role: 'passive' },
  },
]

export const NIGHT_LORD_4TH_SIM_SKILLS     = NIGHT_LORD_4TH_SKILLS.filter((s) => s.sim)
export const NIGHT_LORD_4TH_PASSIVE_SKILLS = NIGHT_LORD_4TH_SKILLS.filter((s) => s.cp?.role === 'passive')
export const NIGHT_LORD_4TH_BUFFS          = NIGHT_LORD_4TH_SKILLS.filter((s) => s.cp?.role === 'buff')
export const NIGHT_LORD_4TH_BATTLE_BUFFS   = NIGHT_LORD_4TH_SKILLS.filter((s) => s.battle)
export const NIGHT_LORD_4TH_VMATRIX_SKILLS = NIGHT_LORD_4TH_SKILLS.filter((s) => s.vmatrix)
