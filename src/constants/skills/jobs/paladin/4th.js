// Paladin — 4 轉技能(公式與 wz 122.img common 一致;x = 技能等級,吃 Combat Orders)
//   High Paladin   爆擊率 cr 10+x、爆傷 criticaldamage 10+d(x/3)、終傷 pdR 10+x、無視 ignoreMobpdpR 15+u(x/2)
//                  依武器(API 說明):單手劍 爆傷 +6 / 雙手劍 爆傷 +5 / 單手棍、雙手棍 爆傷 +5、無視 +10(熟練度不收)
//   Greater Vessel of Light  每顆光之力 傷害 x 4+d(x/9)、ATT y 10+d(x/5),最多 z = 5 顆 → 以滿 5 顆計
//   Divine Blessing          終傷 indiePMdR 5+d(x/2)
// 排除:Divine Judgment / Divine Mark / Blast / Heaven's Hammer(攻擊;Heaven's Hammer 的 Boss +30% 只對自身)

import { ASSET } from '../../_shared/helpers.js'

const ICON = (skillId) => ASSET(`skills/paladin/Skill_${skillId}.png`)

const HIGH_PALADIN_WEAPON = {
  sword:            { critDmg: 6 },
  two_handed_sword: { critDmg: 5 },
  mace:             { critDmg: 5, ignoreDef: 10 },
  two_handed_mace:  { critDmg: 5, ignoreDef: 10 },
}

export const PALADIN_4TH_SKILLS = [
  {
    id: 'pal_high_paladin',
    name: 'High Paladin',
    imageUrl: ICON(1220018),
    jobs: ['paladin'],
    advancement: 4,
    kind: 'passive',
    baseLevel: 30,
    contribute(ctx) {
      const x = 30 + (ctx.skillLevelBonus || 0)
      const w = HIGH_PALADIN_WEAPON[ctx.weaponSubType] || {}
      // 被動 bag 為 { key: value };棍類的無視防禦 +10% 為相乘疊加的獨立來源 → 另列 pal_high_paladin_blunt
      return {
        critRate: 10 + x,
        critDmg: 10 + Math.floor(x / 3) + (w.critDmg || 0),
        finalDmg: 10 + x,
        ignoreDef: 15 + Math.ceil(x / 2),
      }
    },
    cp: { role: 'passive' },
  },
  {
    id: 'pal_high_paladin_blunt',
    name: 'High Paladin (Blunt)',
    imageUrl: ICON(1220018),
    jobs: ['paladin'],
    advancement: 4,
    kind: 'passive',
    // 裝備單手棍 / 雙手棍:無視防禦 +10%(與本體 30% 分開相乘,推測)
    contribute(ctx) {
      return HIGH_PALADIN_WEAPON[ctx.weaponSubType]?.ignoreDef ? { ignoreDef: HIGH_PALADIN_WEAPON[ctx.weaponSubType].ignoreDef } : null
    },
    cp: { role: 'passive' },
  },
  {
    id: 'pal_vessel_of_light',
    name: 'Greater Vessel of Light',
    icon: ICON(1220010),
    imageUrl: ICON(1220010),
    jobs: ['paladin'],
    advancement: 4,
    kind: 'buff',
    baseLevel: 10,
    // 光之力 5 顆(使用 Holy Power 技能累積,戰鬥中維持滿層)
    contribute(ctx) {
      const x = ctx.effectiveLevel || 10
      const stacks = 5
      const label = ctx.t ? ctx.t('cp.tip.buffPrefix', { name: `${this.name} (${stacks})` }) : this.name
      return [
        { key: 'dmgPct', label, value: (4 + Math.floor(x / 9)) * stacks, isPct: true },
        { key: 'atk', label, value: (10 + Math.floor(x / 5)) * stacks },
      ]
    },
    cp: { role: 'buff' },
  },
  {
    id: 'pal_divine_blessing',
    name: 'Divine Blessing',
    icon: ICON(1221015),
    imageUrl: ICON(1221015),
    jobs: ['paladin'],
    advancement: 4,
    kind: 'buff',
    baseLevel: 30,
    contribute(ctx) {
      const x = ctx.effectiveLevel || 30
      return [{ key: 'finalDmg', value: 5 + Math.floor(x / 2), isPct: true }]
    },
    cp: { role: 'buff' },
  },
]

export const PALADIN_4TH_SIM_SKILLS     = PALADIN_4TH_SKILLS.filter((s) => s.sim)
export const PALADIN_4TH_PASSIVE_SKILLS = PALADIN_4TH_SKILLS.filter((s) => s.cp?.role === 'passive')
export const PALADIN_4TH_BUFFS          = PALADIN_4TH_SKILLS.filter((s) => s.cp?.role === 'buff')
export const PALADIN_4TH_BATTLE_BUFFS   = PALADIN_4TH_SKILLS.filter((s) => s.battle)
export const PALADIN_4TH_VMATRIX_SKILLS = PALADIN_4TH_SKILLS.filter((s) => s.vmatrix)
