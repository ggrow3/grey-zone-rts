// The Kharkiv - Belgorod border: the original map. Coordinates are latitude and longitude; the projection
// in map.ts turns them into pixels. See docs/MODDING.md for how to make a map.
import type { MapData } from '../map';

export const KHARKIV_MAP: MapData = {
  id: 'kharkiv',
  name: 'Kharkiv front',
  blurb:
    'Kharkiv against Belgorod across the Hoptivka crossing: six border towns, the Donets and its reservoirs, and the Kursk pipeline.',
  bounds: { lon0: 35.1, lon1: 37.9, lat0: 49.68, lat1: 50.73 },
  cities: ['Kharkiv', 'Belgorod'],
  labels: [
    ['Ukraine, Kharkiv Oblast', 49.88, 35.7],
    ['Russian Federation, Belgorod Oblast', 50.66, 37.3],
  ],
  // [name, lat, lon, size, font]
  places: [
    ['Kharkiv', 49.99, 36.23, 70, 17],
    ['Belgorod', 50.6, 36.59, 46, 16],
    ['Chuhuiv', 49.84, 36.68, 18, 12],
    ['Derhachi', 50.11, 36.12, 14, 12],
    ['Shebekino', 50.41, 36.89, 18, 12],
    ['Vovchansk', 50.29, 36.94, 14, 12],
    ['Zolochiv', 50.28, 35.98, 10, 12],
    ['Bohodukhiv', 50.16, 35.53, 12, 12],
    ['Velykyi Burluk', 50.06, 37.38, 8, 11],
    ['Grayvoron', 50.48, 35.67, 10, 12],
    ['Borisovka', 50.6, 36.02, 10, 11],
    ['Staryi Saltiv', 50.09, 36.79, 7, 11],
    ['Pechenihy', 49.87, 36.93, 6, 11],
    ['Lyptsi', 50.2, 36.42, 8, 11],
    ['Kozacha Lopan', 50.34, 36.3, 8, 11],
    ['Zhuravlyovka', 50.4, 36.44, 6, 11],
    ['Tsyrkuny', 50.07, 36.37, 8, 11],
    ['Ruska Lozova', 50.17, 36.22, 6, 11],
    ['Hoptivka crossing', 50.36, 36.35, 5, 10],
    ['Maslova Pristan', 50.45, 36.73, 6, 11],
    ['Razumnoye', 50.53, 36.67, 9, 11],
    ['Kupiansk', 49.71, 37.62, 16, 12],
    ['Volokonovka', 50.48, 37.86, 10, 12],
  ],
  // [name, points, width, index of the point the label sits at]
  rivers: [
    [
      'Siverskyi Donets',
      [
        [50.7, 36.56],
        [50.6, 36.61],
        [50.52, 36.66],
        [50.45, 36.72],
        [50.36, 36.85],
        [50.28, 36.98],
        [50.2, 36.9],
        [50.12, 36.82],
        [50.05, 36.86],
        [49.96, 36.9],
        [49.88, 36.8],
        [49.84, 36.68],
        [49.8, 36.62],
      ],
      5,
      7,
    ],
    [
      'Lopan',
      [
        [50.52, 36.28],
        [50.42, 36.29],
        [50.34, 36.3],
        [50.25, 36.22],
        [50.15, 36.14],
        [50.08, 36.18],
        [49.99, 36.23],
      ],
      3,
      3,
    ],
    [
      'Kharkiv',
      [
        [50.3, 36.5],
        [50.2, 36.42],
        [50.1, 36.33],
        [50, 36.25],
      ],
      2.5,
      2,
    ],
    [
      'Udy',
      [
        [50.58, 36.3],
        [50.45, 36.12],
        [50.35, 36],
        [50.28, 35.98],
        [50.18, 36.02],
        [50.08, 36.08],
        [49.98, 36.16],
        [49.92, 36.24],
        [49.85, 36.35],
        [49.8, 36.42],
      ],
      3,
      4,
    ],
    [
      'Vovcha',
      [
        [50.42, 37.15],
        [50.33, 37.02],
        [50.29, 36.94],
        [50.24, 36.9],
        [50.19, 36.87],
      ],
      2.5,
      1,
    ],
    [
      'Nezhegol',
      [
        [50.45, 37.1],
        [50.41, 36.89],
        [50.4, 36.78],
        [50.37, 36.72],
      ],
      2.5,
      2,
    ],
    [
      'Oskil',
      [
        [50.73, 37.55],
        [50.55, 37.58],
        [50.35, 37.62],
        [50.1, 37.6],
        [49.85, 37.58],
        [49.71, 37.62],
        [49.68, 37.66],
      ],
      4,
      3,
    ],
  ],
  reservoirs: [
    [
      'Belgorod Reservoir',
      [
        [50.55, 36.62],
        [50.53, 36.68],
        [50.48, 36.7],
        [50.44, 36.73],
        [50.42, 36.7],
        [50.46, 36.65],
        [50.5, 36.62],
      ],
    ],
    [
      'Pechenihy Reservoir',
      [
        [50.05, 36.84],
        [50.02, 36.9],
        [49.97, 36.93],
        [49.9, 36.93],
        [49.87, 36.89],
        [49.92, 36.86],
        [49.98, 36.85],
        [50.03, 36.82],
      ],
    ],
  ],
  border: [
    [50.7, 35.1],
    [50.62, 35.3],
    [50.55, 35.45],
    [50.45, 35.58],
    [50.42, 35.75],
    [50.4, 35.95],
    [50.37, 36.15],
    [50.36, 36.35],
    [50.35, 36.55],
    [50.33, 36.75],
    [50.33, 36.95],
    [50.28, 37.15],
    [50.23, 37.4],
    [50.19, 37.7],
    [50.12, 37.9],
  ],
  borderLabelAt: 6,
  roads: [
    {
      w: 9,
      pts: [
        [49.99, 36.23],
        [50.17, 36.22],
        [50.36, 36.35],
        [50.48, 36.48],
        [50.6, 36.59],
      ],
    },
    {
      w: 6,
      pts: [
        [49.99, 36.23],
        [50.07, 36.37],
        [50.15, 36.6],
        [50.29, 36.94],
      ],
    },
    {
      w: 8,
      pts: [
        [49.99, 36.23],
        [49.92, 36.45],
        [49.84, 36.68],
        [49.8, 36.8],
      ],
    },
    {
      w: 6,
      pts: [
        [49.99, 36.23],
        [50.1, 36.05],
        [50.28, 35.98],
      ],
    },
    {
      w: 6,
      pts: [
        [49.99, 36.23],
        [50.05, 35.95],
        [50.16, 35.53],
      ],
    },
    {
      w: 6,
      pts: [
        [50.6, 36.59],
        [50.5, 36.75],
        [50.41, 36.89],
      ],
    },
    {
      w: 6,
      pts: [
        [50.6, 36.59],
        [50.6, 36.3],
        [50.6, 36.02],
        [50.48, 35.67],
      ],
    },
    {
      w: 5,
      pts: [
        [49.84, 36.68],
        [49.95, 37],
        [50.06, 37.38],
      ],
    },
    {
      w: 5,
      pts: [
        [50.29, 36.94],
        [50.15, 37.2],
        [50.06, 37.38],
      ],
    },
    {
      w: 5,
      pts: [
        [50.41, 36.89],
        [50.35, 37.05],
        [50.29, 36.94],
      ],
    },
    {
      w: 5,
      pts: [
        [50.11, 36.12],
        [50.2, 36.05],
        [50.28, 35.98],
      ],
    },
    {
      w: 7,
      pts: [
        [49.84, 36.68],
        [49.78, 37.1],
        [49.71, 37.62],
      ],
    },
    {
      w: 6,
      pts: [
        [50.6, 36.59],
        [50.55, 37.2],
        [50.48, 37.86],
      ],
    },
    {
      w: 5,
      pts: [
        [49.71, 37.62],
        [49.88, 37.5],
        [50.06, 37.38],
      ],
    },
  ],
  railways: [
    [
      [49.99, 36.23],
      [50.11, 36.12],
      [50.34, 36.3],
      [50.45, 36.42],
      [50.6, 36.59],
    ],
  ],
  // [lat, lon, radius]
  forests: [
    [50.1, 36.28, 55],
    [50.15, 36.38, 40],
    [50.2, 36.52, 40],
    [50.5, 36.68, 50],
    [50.45, 36.62, 35],
    [50.38, 36.98, 40],
    [49.9, 36.78, 45],
    [49.95, 36.95, 35],
    [50.45, 35.78, 40],
    [50.16, 36.02, 30],
    [50.05, 37.1, 30],
    [50.3, 36.62, 30],
    [50.55, 36.4, 35],
    [50.25, 35.8, 30],
    [50.02, 36.6, 30],
  ],
  // high ground: hills [lat, lon, radius] and ridges [[lat, lon], [lat, lon], half-width]. The ground along the
  // rivers is low on its own. One ridge across the middle, a hill by each flank town, one behind each front
  hills: [
    // the Lyptsi ridge between Kozacha Lopan, Zhuravlyovka and Lyptsi
    [[50.25, 36.34], [50.26, 36.52], 46],
    // the high right bank of the Donets west of Vovchansk
    [50.22, 36.78, 95],
    // the hills west of Zolochiv
    [50.33, 35.85, 95],
    // the heights south of Shebekino
    [50.5, 36.85, 95],
    // behind the Ukrainian front, north of Kharkiv
    [50.08, 36.6, 95],
    // behind the Russian front, south of Belgorod
    [50.48, 36.5, 95],
  ],
  // [kind, name, lat, lon, starting owner: 0 Ukraine, 1 Russia, -1 neutral]
  resources: [
    ['gas', 'Gas wells', 49.72, 36.45, 0],
    ['gas', 'Gas wells', 49.76, 36.12, 0],
    ['gas', 'Belgorod fuel depot', 50.62, 36.66, 1],
    ['wheat', 'Wheat fields', 49.95, 35.75, 0],
    ['wheat', 'Wheat fields', 50.12, 36.8, 0],
    ['wheat', 'Wheat fields', 50.3, 36.12, -1],
    ['wheat', 'Wheat fields', 50.55, 36.2, 1],
    ['wheat', 'Wheat fields', 50.5, 37.2, 1],
  ],
  pipelines: [
    {
      team: 0,
      name: 'Shebelynka line',
      pts: [
        [49.72, 36.45],
        [49.8, 36.4],
        [49.88, 36.33],
        [49.95, 36.28],
        [49.99, 36.23],
      ],
      pumps: [1, 3],
    },
    {
      team: 0,
      name: '',
      pts: [
        [49.76, 36.12],
        [49.86, 36.18],
        [49.95, 36.28],
      ],
      pumps: [1],
    },
    {
      team: 1,
      name: 'Line from Kursk',
      pts: [
        [50.73, 36.7],
        [50.68, 36.68],
        [50.62, 36.66],
        [50.6, 36.59],
      ],
      pumps: [1],
    },
  ],
  towns: [
    ['Kozacha Lopan', 50.34, 36.3],
    ['Lyptsi', 50.2, 36.42],
    ['Vovchansk', 50.29, 36.94],
    ['Zhuravlyovka', 50.4, 36.44],
    ['Shebekino', 50.41, 36.89],
    ['Zolochiv', 50.28, 35.98],
  ],
  // [type, nation, place, dx, dy]
  civSites: [
    ['apartments', 0, 'Kharkiv', 90, 60],
    ['apartments', 0, 'Kharkiv', -70, 86],
    ['hospital', 0, 'Kharkiv', 70, 146],
    ['school', 0, 'Kharkiv', -140, 126],
    ['power', 0, 'Kharkiv', 150, 126],
    ['market', 0, 'Kharkiv', 0, 196],
    ['apartments', 0, 'Kharkiv', 70, -184],
    ['school', 0, 'Derhachi', 30, 30],
    ['apartments', 0, 'Tsyrkuny', 30, -30],
    ['school', 0, 'Lyptsi', 50, 40],
    ['hospital', 0, 'Vovchansk', -40, 42],
    ['apartments', 0, 'Vovchansk', 50, 32],
    ['apartments', 0, 'Zolochiv', -40, 37],
    ['hospital', 0, 'Chuhuiv', 0, -38],
    ['apartments', 1, 'Belgorod', -60, -96],
    ['apartments', 1, 'Belgorod', 60, -96],
    ['hospital', 1, 'Belgorod', 40, 184],
    ['school', 1, 'Belgorod', -50, 184],
    ['power', 1, 'Belgorod', 210, -36],
    ['market', 1, 'Belgorod', -200, -36],
    ['apartments', 1, 'Razumnoye', 0, 36],
    ['apartments', 1, 'Shebekino', -30, 39],
    ['school', 1, 'Shebekino', 40, 29],
    ['school', 1, 'Zhuravlyovka', 40, 33],
    ['market', 1, 'Maslova Pristan', 0, 31],
  ],
  volunteerTowns: ['Shebekino', 'Zhuravlyovka'],
  tradeEdges: [
    [50.16, 35.53],
    [50.48, 37.86],
  ],
  firstTowns: ['Lyptsi', 'Zhuravlyovka'],
  briefing: [
    [
      'Kharkiv group. The full war: no scripted enemy, no pauses. Belgorod is building from the first second.',
      'Take Lyptsi first, put a recon quad and a Stingray over the substation before the four-minute mark, and keep your strikes off civilians: support is income.',
      'Destroy the headquarters in Belgorod, or hold all six towns for three minutes. Slava Ukraini, commander.',
    ],
    [
      'Belgorod group. The full war: Kharkiv is researching and building from the first second, and every one of its drones has a human on the sticks until it buys autonomy.',
      'Your drones need nobody. Take Zhuravlyovka, hunt their trucks, keep the pump on the Kursk line standing, and launch the waves when the crews are ready.',
      'Destroy the headquarters in Kharkiv, or hold all six towns for three minutes. Za Rodinu, commander.',
    ],
  ],
};
