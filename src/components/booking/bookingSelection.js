export const bookingSelectionContext = (selection) => JSON.stringify({
  service: selection.service || "",
  databaseService: selection.databaseService || "",
  duration: selection.duration || "",
  min: selection.min || "",
  max: selection.max || "",
  date: selection.date || "",
  partySize: selection.partySize || ""
});

export const canSubmitBookingSelection = ({
  catalogReady,
  selectedSlotContext,
  currentContext,
  serviceSlug,
  databaseServiceSlug,
  duration,
  minPeople,
  maxPeople,
  partySize,
  slotStart
}) => catalogReady
  && Boolean(slotStart)
  && selectedSlotContext === currentContext
  && Boolean(serviceSlug)
  && Boolean(databaseServiceSlug)
  && Number.isFinite(duration)
  && duration > 0
  && Number.isInteger(partySize)
  && Number.isFinite(minPeople)
  && Number.isFinite(maxPeople)
  && partySize >= minPeople
  && partySize <= maxPeople;
