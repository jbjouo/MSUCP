// Corsair — 5 轉技能(wz 40005.img common,x = V 矩陣等級;5 轉不吃 Combat Orders)
//   Loaded Dice  被動 padX 10+x → ATT(Lv25 = 35)— V 矩陣面板輸入等級;主動(選骰子點數)不收
//   Loaded Dice 為冒險家海盜共用技能,目前只開放槍神
//   共用(不在此):Rope Lift / Decent 系列 / Blink(all-jobs)、MWGB(adventurer)
//   未收錄(使用者確認):Overdrive / Pirate's Banner(臨時增益)、攻擊技能(Bullet Barrage / Target Lock /
//     Nautilus Assault / Death Trigger)、Boost 核心

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/corsair/Skill_${skillId}.png`)

export const CORSAIR_5TH_SKILLS = [
  {
    id: 'cs_loaded_dice',
    name: 'Loaded Dice',
    nameKey: 'vmatrix.skills.cs_loaded_dice',
    imageUrl: ICON(400051000),
    jobs: ['corsair'],
    advancement: 5,
    kind: 'buff',
    vmatrix: { kind: 'skill', passive: { type: 'stat', statKey: 'atk', per: 1, base: 10 } },
  },
]
