// Evan — 超技能
// 強化類(Speedy Dragon Flash / Rolling Thunder / Earth-Shattering Dive 等)只影響單一技能,不收錄

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/evan/Skill_${skillId}.png`)

const EVAN_ALL_HYPER = []

export const EVAN_HYPER_SKILLS = EVAN_ALL_HYPER.filter((s) => s.hyperKind === 'enhancement')

export const EVAN_HYPER_ACTIVE_SKILLS = [
  {
    id: 'evan_heroic_memories',
    name: 'Heroic Memories',
    icon: ICON(22171082),
    imageUrl: ICON(22171082),
    jobs: ['evan'],
    advancement: 'hyper',
    hyperKind: 'active',
    kind: 'buff',
    baseLevel: 1,
    stats: { dmgPct: 10 },   // indieDamR 10,冷卻 120 秒
    cp: { role: 'buff' },
    _temporary: true,
  },
]
