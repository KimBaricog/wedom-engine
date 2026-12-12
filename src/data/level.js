const make = (id, name, purpose, x, y, w, h, color) => ({ id, name, purpose, x, y, w, h, color })

export const level = {
  name: 'Level 1',
  width: 880,
  height: 620,
  objects: [
    make('ground', 'Ground', 'floor', 0, 530, 880, 90, '#8a5a3b'),
    make('platform1', 'Platform 1', 'floor', 340, 390, 220, 34, '#5cb85c'),
    make('hero', 'Hero', 'player', 120, 482, 36, 48, '#3b5bdb'),
    make('coin1', 'Coin 1', 'coin', 435, 340, 28, 28, '#ffd166'),
    make('spikes', 'Spikes', 'hazard', 620, 506, 110, 24, '#d9534f'),
    make('tree', 'Tree', 'decoration', 780, 420, 60, 110, '#3f8f55'),
  ],
}
