// Corsair — 超技能(wz 522.img common)
// 強化類(Rapid Fire / Brain Scrambler 的 Reinforce・Boss Rush 等)只影響單一技能,不收錄(同其他職業)
// Double Down 強化(Saving Grace / Addition / Enhance)屬骰子機率,不收錄
// Epic Adventure:indieDamR 10,60 秒 / CD 120 秒 → 臨時增益
// Whaler's Potion:回血 / 減傷 / 召喚物終傷,無 CP 屬性,不收錄

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/corsair/Skill_${skillId}.png`)

export const CORSAIR_HYPER_SKILLS = []

export const CORSAIR_HYPER_ACTIVE_SKILLS = [
  {
    id: 'cs_epic_adventure',
    name: 'Epic Adventure',
    icon: ICON(5221053),
    imageUrl: ICON(5221053),
    jobs: ['corsair'],
    advancement: 'hyper',
    hyperKind: 'active',
    kind: 'buff',
    baseLevel: 1,
    stats: { dmgPct: 10 },
    cp: { role: 'buff' },
    _temporary: true,
  },
]
