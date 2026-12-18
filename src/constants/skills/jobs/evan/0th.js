// Evan — 0 轉技能
//   Inherited Will(20010194):龍魔導士專屬,MATK +10、全屬性 +10(wz 2001.img common madX / strX・dexX・intX・lukX 10;mddX 不收)
//   解任務才獲得(有些角色沒有)→ 做成開關(同 Will of the Alliance);不在 CP_SKILL_ALLOWLIST → 只增加數值、不計入戰鬥力

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/evan/Skill_${skillId}.png`)

const EVAN_0TH_SKILLS = [
  {
    id: 'evan_inherited_will',
    name: 'Inherited Will',
    icon: ICON(20010194),
    imageUrl: ICON(20010194),
    jobs: ['evan'],
    advancement: 0,
    kind: 'passive',
    stats: { matk: 10, str: 10, dex: 10, int: 10, luk: 10 },
    cp: { role: 'toggle' },
  },
]

export const EVAN_0TH_SIM_SKILLS = []
export const EVAN_0TH_PASSIVE_SKILLS = EVAN_0TH_SKILLS.filter((s) => s.cp?.role === 'passive')
export const EVAN_0TH_TOGGLE_SKILLS = EVAN_0TH_SKILLS.filter((s) => s.cp?.role === 'toggle')
export const EVAN_0TH_LINK_SKILLS = []
