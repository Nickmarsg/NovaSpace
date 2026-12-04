export interface BookingSelectionContextInput {
  service?: string;
  databaseService?: string;
  duration?: string | number;
  min?: string | number;
  max?: string | number;
  date?: string;
  partySize?: string | number;
}

export function bookingSelectionContext(selection: BookingSelectionContextInput): string;

export interface BookingSelectionCheck {
  catalogReady: boolean;
  selectedSlotContext: string;
  currentContext: string;
  serviceSlug: string;
  databaseServiceSlug: string;
  duration: number;
  minPeople: number;
  maxPeople: number;
  partySize: number;
  slotStart: string;
}

export function canSubmitBookingSelection(selection: BookingSelectionCheck): boolean;
