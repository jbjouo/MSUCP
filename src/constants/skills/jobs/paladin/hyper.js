// Paladin — 超技能
// 強化類(Blast / Heaven's Hammer / Divine Charge 的 Reinforce・Critical Chance 等)只影響單一技能,不收錄

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/paladin/Skill_${skillId}.png`)

const PALADIN_ALL_HYPER = []

export const PALADIN_HYPER_SKILLS = PALADIN_ALL_HYPER.filter((s) => s.hyperKind === 'enhancement')

export const PALADIN_HYPER_ACTIVE_SKILLS = [
  {
    id: 'pal_epic_adventure',
    name: 'Epic Adventure',
    icon: ICON(1221053),
    imageUrl: ICON(1221053),
    jobs: ['paladin'],
    advancement: 'hyper',
    hyperKind: 'active',
    kind: 'buff',
    baseLevel: 1,
    stats: { dmgPct: 10 },
    cp: { role: 'buff' },
    _temporary: true,
  },
]
