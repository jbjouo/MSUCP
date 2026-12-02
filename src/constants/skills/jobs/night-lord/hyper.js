// Night Lord — 超技能
// 強化類(Showdown / Frailty Curse / Quad Star 的 Reinforce・Boss Rush 等)只影響單一技能,不收錄(同其他職業)
// Bleed Dart:wz common 無 cooltime(只有 PVPcommon 有 90 秒)、持續 90 秒、可加入自動 Buff(isPetAutoBuff)
//   → 一般模式可常駐維持,視為一般 buff(indiePad 50);出血 DoT(每秒 2000% × 3 秒)屬戰鬥模擬,未收錄

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/nightlord/Skill_${skillId}.png`)

const NIGHT_LORD_ALL_HYPER = []

export const NIGHT_LORD_HYPER_SKILLS = NIGHT_LORD_ALL_HYPER.filter((s) => s.hyperKind === 'enhancement')

export const NIGHT_LORD_HYPER_ACTIVE_SKILLS = [
  {
    id: 'nl_epic_adventure',
    name: 'Epic Adventure',
    icon: ICON(4121053),
    imageUrl: ICON(4121053),
    jobs: ['nightlord'],
    advancement: 'hyper',
    hyperKind: 'active',
    kind: 'buff',
    baseLevel: 1,
    stats: { dmgPct: 10 },
    cp: { role: 'buff' },
    _temporary: true,
  },
  {
    id: 'nl_bleed_dart',
    name: 'Bleed Dart',
    icon: ICON(4121054),
    imageUrl: ICON(4121054),
    jobs: ['nightlord'],
    advancement: 'hyper',
    hyperKind: 'active',
    kind: 'buff',
    baseLevel: 1,
    stats: { atk: 50 },
    cp: { role: 'buff' },
  },
]
