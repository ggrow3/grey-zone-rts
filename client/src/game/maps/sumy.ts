// The Sumy - Kursk border: the 2024 Kursk incursion axis. Sumy in the south-west, the Russian forward
// headquarters at Rylsk on the Seym in the north, Sudzha and its gas metering station between them.
// Coordinates are latitude and longitude; the projection in map.ts turns them into pixels.
import type { MapData } from '../map';

export const SUMY_MAP: MapData = {
  id: 'sumy',
  name: 'Sumy front',
  blurb:
    'Sumy against the Kursk group at Rylsk: the Seym and the Psel, the Sudzha salient and its gas metering station, and open wheat country between.',
  bounds: { lon0: 33.85, lon1: 36.65, lat0: 50.72, lat1: 51.77 },
  cities: ['Sumy', 'Rylsk'],
  labels: [
    ['Ukraine, Sumy Oblast', 50.8, 34.3],
    ['Russian Federation, Kursk Oblast', 51.55, 35.85],
  ],
  // [name, lat, lon, size, font]
  places: [
    ['Sumy', 50.91, 34.8, 60, 17],
    ['Rylsk', 51.57, 34.68, 36, 15],
    ['Kursk', 51.73, 36.19, 70, 17],
    ['Sudzha', 51.19, 35.27, 16, 12],
    ['Korenevo', 51.41, 34.92, 12, 12],
    ['Hlushkovo', 51.34, 34.63, 10, 11],
    ['Lgov', 51.66, 35.26, 14, 12],
    ['Yunakivka', 50.98, 34.97, 8, 11],
    ['Krasnopillia', 50.77, 35.27, 10, 12],
    ['Bilopillia', 51.15, 34.3, 12, 12],
    ['Vorozhba', 51.17, 34.24, 8, 11],
    ['Oboyan', 51.21, 36.28, 12, 12],
    ['Sverdlikovo', 51.12, 35.15, 5, 10],
    ['Kazachya Loknya', 51.23, 35.2, 5, 10],
    ['Malaya Loknya', 51.27, 35.15, 5, 10],
    ['Guevo', 51.14, 35.43, 5, 10],
    ['Plekhovo', 51.11, 35.36, 5, 10],
    ['Khotin', 51.06, 34.72, 6, 11],
    ['Bilovody', 51.03, 34.95, 5, 10],
    ['Kurchatov', 51.66, 35.65, 12, 12],
    ['Ryzhevka', 51.2, 34.45, 5, 10],
  ],
  // [name, points, width, index of the point the label sits at]
  rivers: [
    [
      'Seym',
      [
        [51.73, 36.19],
        [51.7, 35.9],
        [51.66, 35.55],
        [51.66, 35.26],
        [51.6, 35.0],
        [51.57, 34.68],
        [51.5, 34.45],
        [51.4, 34.15],
        [51.35, 33.9],
      ],
      5,
      4,
    ],
    [
      'Psel',
      [
        [51.55, 36.65],
        [51.35, 36.45],
        [51.21, 36.28],
        [51.05, 35.95],
        [50.95, 35.55],
        [50.93, 35.2],
        [50.88, 34.82],
        [50.8, 34.55],
        [50.72, 34.4],
      ],
      4,
      3,
    ],
    [
      'Sudzha',
      [
        [51.35, 35.55],
        [51.28, 35.4],
        [51.19, 35.27],
        [51.1, 35.12],
        [51.02, 35.05],
        [50.93, 35.02],
      ],
      2.5,
      1,
    ],
    [
      'Snagost',
      [
        [51.55, 34.85],
        [51.41, 34.92],
        [51.3, 34.85],
        [51.22, 34.7],
      ],
      2,
      2,
    ],
    [
      'Vyr',
      [
        [51.35, 34.3],
        [51.15, 34.3],
        [51.05, 34.45],
        [50.95, 34.6],
        [50.88, 34.7],
      ],
      2,
      1,
    ],
  ],
  reservoirs: [
    [
      'Kurchatov Reservoir',
      [
        [51.7, 35.5],
        [51.7, 35.65],
        [51.68, 35.8],
        [51.65, 35.78],
        [51.65, 35.62],
        [51.67, 35.5],
      ],
    ],
  ],
  border: [
    [51.3, 33.85],
    [51.28, 34.1],
    [51.25, 34.35],
    [51.3, 34.55],
    [51.28, 34.8],
    [51.24, 35.0],
    [51.13, 35.13],
    [51.1, 35.3],
    [51.05, 35.45],
    [50.95, 35.6],
    [50.85, 35.8],
    [50.75, 36.0],
    [50.72, 36.1],
  ],
  borderLabelAt: 5,
  roads: [
    {
      w: 8,
      pts: [
        [50.91, 34.8],
        [50.98, 34.97],
        [51.1, 35.12],
        [51.19, 35.27],
        [51.4, 35.3],
        [51.66, 35.26],
      ],
    },
    {
      w: 6,
      pts: [
        [50.91, 34.8],
        [51.06, 34.72],
        [51.25, 34.8],
        [51.41, 34.92],
        [51.57, 34.68],
      ],
    },
    {
      w: 6,
      pts: [
        [50.91, 34.8],
        [51.05, 34.55],
        [51.15, 34.3],
        [51.17, 34.24],
      ],
    },
    {
      w: 6,
      pts: [
        [50.91, 34.8],
        [50.85, 35.05],
        [50.77, 35.27],
      ],
    },
    {
      w: 5,
      pts: [
        [51.57, 34.68],
        [51.34, 34.63],
        [51.25, 34.45],
        [51.15, 34.3],
      ],
    },
    {
      w: 8,
      pts: [
        [51.57, 34.68],
        [51.66, 35.26],
        [51.7, 35.8],
        [51.73, 36.19],
      ],
    },
    {
      w: 6,
      pts: [
        [51.73, 36.19],
        [51.45, 36.25],
        [51.21, 36.28],
      ],
    },
    {
      w: 5,
      pts: [
        [51.19, 35.27],
        [51.2, 35.75],
        [51.21, 36.28],
      ],
    },
    {
      w: 5,
      pts: [
        [51.41, 34.92],
        [51.32, 35.1],
        [51.19, 35.27],
      ],
    },
    {
      w: 5,
      pts: [
        [50.77, 35.27],
        [50.95, 35.4],
        [51.14, 35.43],
        [51.19, 35.27],
      ],
    },
    {
      w: 5,
      pts: [
        [51.15, 34.3],
        [51.2, 34.45],
        [51.25, 34.8],
      ],
    },
  ],
  railways: [
    [
      [50.91, 34.8],
      [51.05, 34.5],
      [51.17, 34.24],
    ],
    [
      [51.57, 34.68],
      [51.66, 35.26],
      [51.66, 35.65],
      [51.73, 36.19],
    ],
  ],
  // [lat, lon, radius]
  forests: [
    [51.05, 34.85, 45],
    [51.12, 35.2, 40],
    [51.28, 34.7, 40],
    [51.5, 34.9, 45],
    [51.2, 34.5, 35],
    [51.6, 35.5, 40],
    [50.85, 35.15, 35],
    [51.0, 35.5, 40],
    [51.35, 35.8, 30],
    [51.45, 35.35, 35],
    [51.1, 34.35, 30],
    [50.8, 34.6, 35],
    [51.65, 34.95, 30],
    [51.25, 35.95, 30],
    [51.05, 36.2, 30],
    [51.3, 35.0, 30],
  ],
  // high ground: hills [lat, lon, radius] and ridges [[lat, lon], [lat, lon], half-width]. The ground along the
  // rivers is low on its own. One ridge across the middle, a hill by each flank town, one behind each front
  hills: [
    // the ridge north of Yunakivka, over the neutral wheat fields
    [[51.13, 34.75], [51.1, 35.0], 46],
    // the hills east of Sudzha
    [51.25, 35.6, 95],
    // the heights west of Korenevo
    [51.45, 34.75, 95],
    // the hills north-east of Bilopillia
    [51.22, 34.45, 95],
    // behind the Ukrainian front, west of the Vyr
    [51.0, 34.3, 95],
    // behind the Russian front, south of the Seym
    [51.55, 35.15, 95],
  ],
  // [kind, name, lat, lon, starting owner: 0 Ukraine, 1 Russia, -1 neutral]
  resources: [
    ['gas', 'Gas wells', 50.85, 35.05, 0],
    ['gas', 'Gas wells', 50.8, 34.62, 0],
    ['gas', 'Sudzha gas metering station', 51.22, 35.36, 1],
    ['wheat', 'Wheat fields', 51.0, 34.55, 0],
    ['wheat', 'Wheat fields', 50.8, 35.4, 0],
    ['wheat', 'Wheat fields', 51.09, 35.02, -1],
    ['wheat', 'Wheat fields', 51.35, 34.8, 1],
    ['wheat', 'Wheat fields', 51.5, 35.3, 1],
  ],
  pipelines: [
    {
      team: 0,
      name: 'Krasnopillia line',
      pts: [
        [50.85, 35.05],
        [50.88, 34.95],
        [50.9, 34.87],
        [50.91, 34.8],
      ],
      pumps: [1, 2],
    },
    {
      team: 0,
      name: '',
      pts: [
        [50.8, 34.62],
        [50.86, 34.72],
        [50.9, 34.87],
      ],
      pumps: [1],
    },
    {
      team: 1,
      name: 'Urengoy line',
      pts: [
        [51.22, 35.36],
        [51.3, 35.15],
        [51.41, 34.92],
        [51.5, 34.78],
        [51.57, 34.68],
      ],
      pumps: [2],
    },
  ],
  towns: [
    ['Yunakivka', 50.98, 34.97],
    ['Bilopillia', 51.15, 34.3],
    ['Krasnopillia', 50.77, 35.27],
    ['Sudzha', 51.19, 35.27],
    ['Korenevo', 51.41, 34.92],
    ['Hlushkovo', 51.34, 34.63],
  ],
  // [type, nation, place, dx, dy]
  civSites: [
    ['apartments', 0, 'Sumy', 90, 60],
    ['apartments', 0, 'Sumy', -70, 86],
    ['hospital', 0, 'Sumy', 70, 146],
    ['school', 0, 'Sumy', -140, 126],
    ['power', 0, 'Sumy', 150, 126],
    ['market', 0, 'Sumy', 0, 196],
    ['apartments', 0, 'Sumy', 70, -184],
    ['apartments', 0, 'Bilopillia', 40, 30],
    ['school', 0, 'Krasnopillia', 40, 30],
    ['school', 0, 'Yunakivka', 40, 30],
    ['hospital', 0, 'Khotin', 0, -36],
    ['apartments', 1, 'Rylsk', -60, -96],
    ['apartments', 1, 'Rylsk', 60, -96],
    ['hospital', 1, 'Rylsk', 40, 184],
    ['school', 1, 'Rylsk', -50, 184],
    ['power', 1, 'Rylsk', 210, -36],
    ['market', 1, 'Rylsk', -200, -36],
    ['apartments', 1, 'Sudzha', -40, 40],
    ['school', 1, 'Sudzha', 45, 32],
    ['school', 1, 'Korenevo', 40, 30],
    ['apartments', 1, 'Lgov', 0, 40],
    ['market', 1, 'Hlushkovo', 0, 30],
  ],
  volunteerTowns: ['Sudzha', 'Korenevo'],
  tradeEdges: [
    [51.17, 33.85],
    [51.21, 36.65],
  ],
  firstTowns: ['Yunakivka', 'Korenevo'],
  briefing: [
    [
      'Sumy group. The Kursk salient is open country: the Psel behind you, the Seym behind them, and the road through Yunakivka to Sudzha between.',
      'Take Yunakivka first and the wheat by the border, get a recon quad over the metering station, and keep the squads in the woods along the Sudzha road: the fields are the kill zone.',
      'Destroy the headquarters at Rylsk, or hold all six towns for three minutes. Slava Ukraini, commander.',
    ],
    [
      'Kursk group, forward headquarters Rylsk. Sumy is building from the first second; both sides fly their drones from the squads until someone buys Full autonomy.',
      "Hold Sudzha and the metering station, take Korenevo's wheat, and send the Lancets after anything that shoots. The Seym crossings are yours to keep.",
      'Destroy the headquarters in Sumy, or hold all six towns for three minutes. Za Rodinu, commander.',
    ],
  ],
};
