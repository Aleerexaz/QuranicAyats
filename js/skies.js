// Eight skies. Each theme owns a palette; the whole realm is lit from these eight colours.
export const SKIES = [
  { id: 'light', ar: 'نور', name: 'Light', line: 'For when the way is dark',
    uZen: '#0a4660', uMid: '#3d9ba0', uHor: '#ffdc9a', uSun: '#ffb84f', uSea: '#06333c', uCBack: '#ffcf86', uCTop: '#ffdcc4', uCLow: '#c06a78', stars: .22, veil: .5, k: { uHor: .74, uMid: .85, uCTop: .85 } },
  { id: 'majesty', ar: 'جلال', name: 'Majesty', line: 'For awe',
    uZen: '#0a1a4e', uMid: '#2a5a9e', uHor: '#f0b88a', uSun: '#ffb765', uSea: '#061129', uCBack: '#ffc494', uCTop: '#a9bfe6', uCLow: '#33457c', stars: .8, veil: .7 },
  { id: 'mercy', ar: 'رحمة', name: 'Mercy', line: 'For whoever wants to return',
    uZen: '#0a4f40', uMid: '#52b48f', uHor: '#fdeebc', uSun: '#ffd672', uSea: '#05382f', uCBack: '#ffedb4', uCTop: '#e2fbf0', uCLow: '#479a82', stars: .12, veil: .8, k: { uHor: .62, uMid: .72, uZen: .8, uCTop: .78, uCBack: .85 } },
  { id: 'stillness', ar: 'سكينة', name: 'Stillness', line: 'For a restless heart',
    uZen: '#0c2c52', uMid: '#4d8db4', uHor: '#f6d0c8', uSun: '#ffdcb0', uSea: '#08263f', uCBack: '#ffe2cf', uCTop: '#cbe2f6', uCLow: '#6c7bb0', stars: .6, veil: .6, k: { uHor: .66, uMid: .8, uCTop: .85 } },
  { id: 'patience', ar: 'صبر', name: 'Patience', line: 'For hard days',
    uZen: '#3a1a63', uMid: '#a1456e', uHor: '#ffb06a', uSun: '#ff9a45', uSea: '#1c1035', uCBack: '#ffab69', uCTop: '#f0958f', uCLow: '#5c295e', stars: .5, veil: .4 },
  { id: 'gratitude', ar: 'شكر', name: 'Gratitude', line: 'For counting blessings',
    uZen: '#1767a4', uMid: '#74c1de', uHor: '#ffe5b8', uSun: '#ffcb78', uSea: '#0b4a70', uCBack: '#fff0ca', uCTop: '#ffffff', uCLow: '#e39a86', stars: 0, veil: .3, k: { uHor: .62, uMid: .8, uCTop: .74, uCBack: .85 } },
  { id: 'nearness', ar: 'قرب', name: 'Nearness', line: 'For calling on Him',
    uZen: '#04303c', uMid: '#137076', uHor: '#eaa852', uSun: '#ffa63a', uSea: '#02141b', uCBack: '#ffae4c', uCTop: '#40918e', uCLow: '#0d353a', stars: .95, veil: 1.1 },
  { id: 'gardens', ar: 'جنّات', name: 'Gardens', line: 'For longing',
    uZen: '#0b5868', uMid: '#66c4ac', uHor: '#ffd5b4', uSun: '#ffc768', uSea: '#07403f', uCBack: '#ffdca4', uCTop: '#ffd6da', uCLow: '#d5748a', stars: .15, veil: .6, k: { uHor: .66, uMid: .74, uCTop: .84 } },
];
// three more, each made for one ayah: every colour at once, a rose dawn after a long night, and a clear morning
export const MORE = [
  { id: 'colour',
    uZen: '#3a2f9e', uMid: '#1e9fc0', uHor: '#ff9f9a', uSun: '#ffb43e', uSea: '#1a2470', uCBack: '#ffc25c', uCTop: '#ff8fbe', uCLow: '#3f4fd0', stars: .25, veil: .3, k: { uHor: .6, uMid: .95, uCTop: .85 } },
  { id: 'tidings',
    uZen: '#0b1440', uMid: '#2b3f86', uHor: '#ff9f8a', uSun: '#ffb27a', uSea: '#070d2c', uCBack: '#ffab94', uCTop: '#7f8fd0', uCLow: '#2a2a66', stars: .6, veil: .6 },
  { id: 'wholeness',
    uZen: '#0f86a8', uMid: '#5fd6d0', uHor: '#fff3d0', uSun: '#ffe9a8', uSea: '#0a5468', uCBack: '#fff6dc', uCTop: '#f4ffff', uCLow: '#5fb8c0', stars: 0, veil: .2, k: { uHor: .5, uMid: .8, uCTop: .8, uCBack: .75 } },
];
// before dawn, outside the gate
export const THRESHOLD = { uZen: '#050c26', uMid: '#173e63', uHor: '#d98a58', uSun: '#ffab52', uSea: '#040d1f', uCBack: '#ff9f63', uCTop: '#5d7fb2', uCLow: '#2c2a5c', stars: 1, veil: .7, k: { uHor: .75 } };
