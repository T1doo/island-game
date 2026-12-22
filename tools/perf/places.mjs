// The places the audit scripts look at: the busy spots of the island, inside and out.
// `at` is [x, z] or [x, z, y]; `cam` is a free camera [x, y, z, targetX, targetY, targetZ].
export const PLACES = [
  { name: 'spawn', at: [-20, 205], yaw: 0, pitch: 0.2 },
  { name: 'bay from sea', at: [-20, 205], yaw: Math.PI, pitch: 0.2 },
  { name: 'market', at: [20, 212], yaw: 0.6, pitch: 0.15 },
  { name: 'camp', at: [-62, 185], yaw: 0.2, pitch: 0.15 },
  { name: 'jungle', at: [-60, -40], yaw: 1.2, pitch: 0.15 },
  { name: 'beach inland', at: [-250, 150], yaw: 0.6, pitch: 0.1 },
  { name: 'villa A', at: [-170, 214], yaw: 0, pitch: 0.15 },
  { name: 'villa A inside', at: [-170, 197], yaw: 0.8, pitch: 0.1 },
  { name: 'football hall', at: [-118, 192], yaw: 1.2, pitch: 0.1 },
  { name: 'restaurant', at: [150, 268], yaw: 0, pitch: 0.1 },
  { name: 'restaurant inside', at: [150, 246], yaw: 0.8, pitch: 0.1 },
  { name: 'cafe', at: [62, 150], yaw: 0, pitch: 0.1 },
  { name: 'pier hamlet', at: [245, 285], yaw: 0.4, pitch: 0.15 },
  { name: 'lagoon', at: [-334, 240], yaw: 1.5, pitch: 0.1 },
  { name: 'cliff villa', at: [-396, -180], yaw: 1.57, pitch: 0.1 },
  { name: 'north cliff', at: [-300, -350], yaw: 3.0, pitch: 0.0 },
  { name: 'cave', at: [-10, -204, 38.7], yaw: -2.2, pitch: 0.12 },
  { name: 'summit', at: [50, -199], yaw: 3.6, pitch: 0.3 },
  { name: 'surf beach', at: [522, 70], yaw: 1.6, pitch: 0.15 },
  { name: 'high above', cam: [-420, 160, 420, 0, 30, 0] },
];
