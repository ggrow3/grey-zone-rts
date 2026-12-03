// The keys and mouse controls, shown in the manual's Controls tab and the Settings panel. The bindings themselves are
// in the controller (game/controller.ts): change both together.
export const CONTROLS: [string, string][] = [
  ['Left-drag', 'select units'],
  ['Right-click', 'move, attack, or set a factory rally point'],
  ['Shift+right-click', 'queue a waypoint: units go there after finishing their current move, as many as you like'],
  [
    'Z X C V B H J U I',
    'with one factory selected: produce the first to ninth thing on its list. With units selected the same letters are orders (X patrol, B fire, H mines, J smoke, U dismount, I stow or launch)',
  ],
  [
    'Y',
    'take the sticks of the selected drone: it flies to your cursor, left-click attacks a target (or dives a kamikaze drone onto a point), right-click lets go, Y or Esc hands the drone back',
  ],
  [
    'R',
    'cycle the posture of the selected units: hunt, hold, or ambush for FPVs; patrol or guard for interceptors; high or low for recon quads; shoot and scoot for guns; hull down for armor; creep for infantry; silent jammers, passive air defense',
  ],
  [
    'Q, then click',
    'attack-move: units stop to fight anything they meet on the way, then carry on (Shift-click queues it)',
  ],
  [
    'X, then click',
    'patrol: units walk between where they stand and the point you click, fighting what they meet, round and round until given another order. Shift-click adds points to the round',
  ],
  [
    'H',
    'minefield (needs Combat engineers): a selected infantry squad lays one where it stands in 8 seconds; with a heavy bomber drone selected, the next click is where it flies to lay one. 150 funds, four charges, twelve fields at most. The enemy cannot see it. An enemy vehicle that drives in loses much of its health and is stopped for a few seconds, a squad loses less; your own side crosses freely',
  ],
  [
    'Kit buttons (squads)',
    'a squad within 300 of the headquarters or a barracks changes its weapons: rifles (against troops), anti-tank missiles (against vehicles and buildings) or air defence (against low drones). Anti-tank and air-defence kits are researched first (Infantry branch) and cost 120 and 100 a squad',
  ],
  [
    'V',
    'with a squad on a river bank (needs Combat engineers): it puts a pontoon bridge across in 8 seconds of work (300 funds), which both sides can use',
  ],
  ['Ctrl-click (placing a net)', 'lays the road net tunnel: five nets along the nearest road in one order'],
  [
    'J, then click',
    'smoke (needs Smoke rounds): each selected howitzer puts one smoke round on the point, no damage. The cloud lasts half a minute. Anything on the ground inside it is seen only from 60 away and sees little itself, drones cannot pick targets in it, and artillery fires on it blind. It hides the enemy as well as you',
  ],
  [
    'Right-click an IFV with infantry selected',
    'a squad walks over and gets in. It rides at the speed of the vehicle, unseen and out of reach of fire. U with the vehicle selected puts it out. If the IFV is destroyed the squad gets out with 40% of its health gone',
  ],
  [
    'Right-click one of your own',
    'follow it and fight what comes near: air defence escorting a column, squads guarding a building. If it is lost they stop where they are',
  ],
  ['. and ,', 'cycle through idle squads (.) or idle drones (,), camera and selection jumping to each'],
  [
    'Backspace',
    'jump to the latest thing that happened to your side: a unit lost, a building under attack, a town taken. The minimap pings them in red',
  ],
  [
    'Alt + click',
    'with a teammate on your side: leave them a marker on the map, the minimap, an enemy or a building, and pick the order (Attack, Defend, Go here, Build here, Watch). Alt+click a marker to clear it',
  ],
  [
    '/',
    "jump to your teammate's newest marker; press again for the one before. Right-click a marker with units selected to send them to carry it out",
  ],
  [']', 'solo games: simulation speed 1x, 2x, 3x'],
  ['Home', 'recall every battery drone for fresh batteries: do it before the snow'],
  [
    'I',
    'stow the selected drones on their squads (they ride along, batteries full, out of reach), or launch the drones a selected squad carries',
  ],
  ['Shift-click a product', 'queue five'],
  ['Click a type in a mixed selection', 'keep only that type'],
  ['F', 'selected kamikaze drones dive at the nearest target they can see; a swarm spreads its dives'],
  ['Ctrl+right-click, or B then click', 'artillery fires on a map point, seen or unseen'],
  ['E', 'selected troops dig a trench where they stand'],
  ['O / Shift+O', 'add a person to the selected squad as a drone operator, or send one back'],
  ['M', 'this manual'],
  ['T', 'research tree'],
  ['L', 'unit shape legend'],
  ['K', 'battle log'],
  ['N', 'sound: effects and voice, effects only, off'],
  [
    'Double-click',
    'on a unit: select every unit of that type on screen (tanks, squads, drones alike); on empty ground: every drone on screen. With Ctrl held: every unit of that type on the whole map',
  ],
  ['`', 'select your whole army, wherever it is'],
  [
    'All troops',
    'the top bar button: every soldier and vehicle you have on the ground, wherever it is; drones and squads in buildings stay out',
  ],
  ['G', 'form the selected drones into a swarm, or disband one'],
  [
    'Shift+1 to 0',
    'assign the selection to one of ten groups (Ctrl works too where the browser does not take it); the digit recalls the group, and the same digit again at once moves the camera to it',
  ],
  ['F1 to F4', 'go to a saved camera spot; Shift+F1 to F4 saves the view you are looking at'],
  ['W A S D, arrows, screen edge, minimap', 'move the camera'],
  ['Mouse wheel, + and -', 'zoom'],
  ['Space', 'jump to headquarters'],
  ['P', 'pause (solo games)'],
  ['Enter', 'chat (multiplayer)'],
  ['Esc', 'cancel or deselect'],
];
