// Corsair — 3 轉技能(wz 521.img common,x = 技能等級)
//   Cross Cut Blast   padX 20+2x                      → Lv20:ATT +60
//   Fullmetal Jacket  cr 10+x / ignoreMobpdpR x / pdR x → Lv20:爆擊率 30、無視防禦 20、終傷 20
// 排除:Outlaw's Code(防禦 / HP / 抗性)、All Aboard(召喚本體;船員加成見 4 轉 Ahoy Mateys)、
//   Roll of the Dice(隨機骰子 buff,不收)、攻擊技能

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/corsair/Skill_${skillId}.png`)

export const CORSAIR_3RD_SKILLS = [
  {
    id: 'cs_cross_cut_blast',
    name: 'Cross Cut Blast',
    imageUrl: ICON(5210009),
    jobs: ['corsair'],
    advancement: 3,
    kind: 'passive',
    stats: { atk: 60 },
    cp: { role: 'passive' },
  },
  {
    id: 'cs_fullmetal_jacket',
    name: 'Fullmetal Jacket',
    imageUrl: ICON(5210013),
    jobs: ['corsair'],
    advancement: 3,
    kind: 'passive',
    stats: { critRate: 30, ignoreDef: 20, finalDmg: 20 },
    cp: { role: 'passive' },
  },
]
