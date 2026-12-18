// Corsair — 1 轉技能(wz 500.img common,x = 技能等級)
//   Shadow Heart  cr 2x / criticaldamage u(x/2) → Lv10:爆擊率 20、爆傷 5
// 排除:Bullet Time(移速 / 跳躍)、攻擊 / 位移技能

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/corsair/Skill_${skillId}.png`)

export const CORSAIR_1ST_SKILLS = [
  {
    id: 'cs_shadow_heart',
    name: 'Shadow Heart',
    imageUrl: ICON(5000007),
    jobs: ['corsair'],
    advancement: 1,
    kind: 'passive',
    stats: { critRate: 20, critDmg: 5 },
    cp: { role: 'passive' },
  },
]
