// Shared constants. World units are art pixels.
export const TILE = 48;
export const CHUNK_TILES = 12;
export const CHUNK_PX = TILE * CHUNK_TILES;
export const CELL = 16; // cliff grid: three cells per tile
export const CHUNK_CELLS = CHUNK_PX / CELL;
export const CLIFF_HEIGHT = 64;
// Caves are the same kind of world, this far south of the land above them.
export const CAVE_Y = CHUNK_PX * 2048;

export const DAY_SECONDS = 720; // real seconds in one in-game day
export const START_HOUR = 8;

export const PLAYER_SPEED = 165; // px per second
export const WADE_FACTOR = 0.6;
export const REACH = 74; // how far the player can pick things up
export const RUN_FACTOR = 1.45;
export const HOTBAR_SLOTS = 10; // the first slots of the bag
export const BAG_SLOTS = 20;
export const STACK_MAX = 99;
