export const SEAT_COUNT_MIN = 1;
export const SEAT_COUNT_MAX = 20;
export const TABLE_LIMIT = 40;
export const TABLE_NAME_LIMIT = 40;
export const CANVAS_WIDTH = 1800;
export const CANVAS_HEIGHT = 1200;

export type TableShape = "round" | "rect";

export type SeatingGuest = {
  rsvpId: number;
  guestIndex: number;
  name: string;
  partyName: string;
};

export type SeatingSeat = {
  index: number;
  guest: SeatingGuest | null;
};

export type SeatingTable = {
  id: number;
  name: string;
  shape: TableShape;
  seatCount: number;
  x: number;
  y: number;
  seats: SeatingSeat[];
};

export type SeatingPlan = {
  tables: SeatingTable[];
  unseated: SeatingGuest[];
};
