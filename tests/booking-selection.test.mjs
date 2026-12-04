import test from "node:test";
import assert from "node:assert/strict";
import { bookingSelectionContext, canSubmitBookingSelection } from "../src/components/booking/bookingSelection.js";

const validSelection = (overrides = {}) => ({
  catalogReady: true,
  selectedSlotContext: "selection-a",
  currentContext: "selection-a",
  serviceSlug: "vr-60",
  databaseServiceSlug: "vr-60",
  duration: 60,
  minPeople: 1,
  maxPeople: 6,
  partySize: 2,
  slotStart: "2026-12-10T10:00:00+02:00",
  ...overrides
});

test("allows the selected VR duration to submit only with its matching slot selection", () => {
  for (const duration of [30, 60, 90]) {
    const serviceSlug = `vr-${duration}`;
    const context = bookingSelectionContext({
      service: serviceSlug,
      databaseService: serviceSlug,
      duration,
      min: 1,
      max: 6,
      date: "2026-12-10",
      partySize: 2
    });
    assert.equal(canSubmitBookingSelection(validSelection({
      serviceSlug,
      databaseServiceSlug: serviceSlug,
      duration,
      selectedSlotContext: context,
      currentContext: context
    })), true);
  }
});

test("keeps other service types and aliased database slugs bound to submitted parameters", () => {
  const context = bookingSelectionContext({
    service: "studio-rent",
    databaseService: "studio-light",
    duration: 60,
    min: 1,
    max: 5,
    date: "2026-12-10",
    partySize: 3
  });
  assert.equal(canSubmitBookingSelection(validSelection({
    serviceSlug: "studio-rent",
    databaseServiceSlug: "studio-light",
    duration: 60,
    minPeople: 1,
    maxPeople: 5,
    partySize: 3,
    selectedSlotContext: context,
    currentContext: context
  })), true);
});

test("rejects stale availability after a fast service, date, or party-size change", () => {
  const previousContext = bookingSelectionContext({ service: "vr-30", databaseService: "vr-30", duration: 30, date: "2026-12-10", partySize: 2 });
  const nextContext = bookingSelectionContext({ service: "vr-60", databaseService: "vr-60", duration: 60, date: "2026-12-11", partySize: 3 });
  assert.equal(canSubmitBookingSelection(validSelection({ selectedSlotContext: previousContext, currentContext: nextContext })), false);
});

test("blocks submission until the live catalog and a valid current slot are ready", () => {
  assert.equal(canSubmitBookingSelection(validSelection({ catalogReady: false })), false);
  assert.equal(canSubmitBookingSelection(validSelection({ slotStart: "" })), false);
  assert.equal(canSubmitBookingSelection(validSelection({ duration: 0 })), false);
  assert.equal(canSubmitBookingSelection(validSelection({ partySize: 7 })), false);
});
