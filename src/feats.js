// What a family can be proud of. Plain data, so the title screen can show it before the game is there.

/** Things done once. has(progress, records) says whether it is. */
export const FEATS = [
  { id: 'fire', icon: 'campfire_big', name: 'Firekeeper', text: 'Light a campfire', deed: 'fire' },
  { id: 'trapped', icon: 'snare', name: 'Trapper', text: 'Take game from a trap', deed: 'trapped' },
  { id: 'tracked', icon: 'pelt', name: 'Tracker', text: 'Follow tracks to the herd', deed: 'tracked' },
  { id: 'rescued', icon: 'ui_heart', name: 'Kind heart', text: 'Save a stranded traveller', deed: 'rescued' },
  { id: 'blueprint', icon: 'markerstone', name: 'Reader of stones', text: 'Learn a plan from ruins', deed: 'blueprint' },
  { id: 'hoard', icon: 'geode', name: 'Crystal finder', text: 'Find a cave full of ore', deed: 'hoard' },
  { id: 'defended', icon: 'woodspear', name: 'Defender', text: 'Get through a raid without a loss', deed: 'defended' },
  { id: 'winter', icon: 'ui_cold', name: 'Winter-hard', text: 'Live through a whole winter', deed: 'winter' },
  { id: 'line', icon: 'ui_people', name: 'Long line', text: 'Reach the third generation', of: (r) => r.generation >= 3 },
  { id: 'village', icon: 'hut', name: 'Village', text: 'Live together with 10 people', of: (r) => r.people >= 10 },
  { id: 'medieval', icon: 'castle', name: 'Stone and steel', text: 'Reach the Middle Ages', of: (r) => r.ages[4] !== undefined },
  { id: 'modern', icon: 'solarpanel', name: 'Out of the cave', text: 'Reach the Modern Age', of: (r) => r.ages[7] !== undefined },
];

export const daysText = (d) => (d < 1 ? `${Math.max(1, Math.round(d * 24))} hours` : `${d < 10 ? Math.round(d * 10) / 10 : Math.round(d)} day${Math.round(d * 10) === 10 ? '' : 's'}`);
