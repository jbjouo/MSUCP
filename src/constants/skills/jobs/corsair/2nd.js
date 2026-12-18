// Corsair — 2 轉技能(wz 520.img common,x = 技能等級)
//   Gun Mastery        cr 10(熟練度由 JOB_ATT_META.corsair 統一處理)
//   Physical Training  strX / dexX 6x → Lv5:STR / DEX +30
//   Agile Guns         dexX 2x        → Lv10:DEX +20(攻速不收)
//   Infinity Blast     padX x         → Lv10:ATT +10
// 排除:攻擊技能、Scurvy Summons(召喚)、Wings / Recoil Shot(位移)

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/corsair/Skill_${skillId}.png`)

export const CORSAIR_2ND_SKILLS = [
  {
    id: 'cs_gun_mastery',
    name: 'Gun Mastery',
    imageUrl: ICON(5200000),
    jobs: ['corsair'],
    advancement: 2,
    kind: 'passive',
    stats: { critRate: 10 },
    cp: { role: 'passive' },
  },
  {
    id: 'cs_physical_training',
    name: 'Physical Training',
    imageUrl: ICON(5200009),
    jobs: ['corsair'],
    advancement: 2,
    kind: 'passive',
    stats: { str: 30, dex: 30 },
    cp: { role: 'passive' },
  },
  {
    id: 'cs_agile_guns',
    name: 'Agile Guns',
    imageUrl: ICON(5200015),
    jobs: ['corsair'],
    advancement: 2,
    kind: 'passive',
    stats: { dex: 20 },
    cp: { role: 'passive' },
  },
  {
    id: 'cs_infinity_blast',
    name: 'Infinity Blast',
    imageUrl: ICON(5200016),
    jobs: ['corsair'],
    advancement: 2,
    kind: 'passive',
    stats: { atk: 10 },
    cp: { role: 'passive' },
  },
]
