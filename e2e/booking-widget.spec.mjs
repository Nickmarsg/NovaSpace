import { test, expect } from "@playwright/test";

const SITE_ORIGIN = "http://127.0.0.1:4323";
const DEV_ORIGIN = "https://abmdqbwkblijswsgidyc.supabase.co";
const PROD_HOST = "lciqrptrxqqjkdogngbi.supabase.co";
const TEST_MARKER = "NOVA SPACE — TEST · Supabase DEV";

function createState() {
  return {
    requestOrigins: new Set(),
    unexpectedRequests: [],
    consoleErrors: [],
    catalogOrigin: "",
    catalogFailure: false,
    delayCatalog: false,
    releaseCatalog: null,
    slotRequests: [],
    holdService: "",
    heldSlot: null,
    createPayload: null
  };
}

function slotFor(args) {
  const date = args.p_date;
  const hourOffset = { "vr-30": 1, "vr-60": 2, "vr-90": 3, "studio-light": 4 }[args.p_service_slug] || 5;
  const duration = { "vr-30": 30, "vr-60": 60, "vr-90": 90, "studio-light": 60 }[args.p_service_slug] || 60;
  const start = new Date(Date.parse(`${date}T12:00:00.000Z`) + hourOffset * 60 * 60 * 1000);
  return {
    slot_start: start.toISOString(),
    slot_end: new Date(start.getTime() + duration * 60_000).toISOString(),
    available_places: 5,
    total_places: 6
  };
}

async function openBooking(page, state, { delayCatalog = false, failCatalog = false } = {}) {
  state.delayCatalog = delayCatalog;
  state.catalogFailure = failCatalog;
  await page.context().grantPermissions(["local-network-access"], { origin: SITE_ORIGIN });

  await page.routeWebSocket("**/*", (socketRoute) => {
    const url = new URL(socketRoute.url());
    const local = url.protocol === "ws:"
      && ["127.0.0.1", "localhost"].includes(url.hostname)
      && ["4323", "5173"].includes(url.port);
    const dev = url.protocol === "wss:" && url.hostname === new URL(DEV_ORIGIN).hostname;
    if (!local && !dev) {
      state.unexpectedRequests.push(`websocket://${url.host}`);
      socketRoute.close();
      return;
    }
    socketRoute.connectToServer();
  });

  page.on("console", (message) => {
    if (message.type() === "error") state.consoleErrors.push(message.text());
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    state.requestOrigins.add(url.origin);
    if (url.pathname === "/rest/v1/services") state.catalogOrigin = url.origin;
  });

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const local = url.origin === SITE_ORIGIN;
    const dev = url.origin === DEV_ORIGIN;
    if (!local && !dev) {
      state.unexpectedRequests.push(url.origin);
      await route.abort("blockedbyclient");
      return;
    }

    if (url.hostname === PROD_HOST) {
      state.unexpectedRequests.push("SUPABASE_PRODUCTION");
      await route.abort("blockedbyclient");
      return;
    }

    if (dev && url.pathname === "/rest/v1/services") {
      if (failCatalog) {
        await route.abort("failed");
        return;
      }
      if (delayCatalog) {
        await new Promise((resolve) => { state.releaseCatalog = resolve; });
      }
    }

    if (dev && url.pathname === "/rest/v1/rpc/get_available_slots") {
      const args = request.postDataJSON();
      state.slotRequests.push(args);
      if (state.holdService === args.p_service_slug && !state.heldSlot) {
        state.heldSlot = { route, args };
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: {
          "access-control-allow-origin": SITE_ORIGIN,
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS"
        },
        json: [slotFor(args)]
      });
      return;
    }

    if (dev && url.pathname === "/rest/v1/rpc/create_pending_booking") {
      state.createPayload = request.postDataJSON();
      await route.abort("blockedbyclient");
      return;
    }

    const response = await route.fetch({ maxRedirects: 0 });
    if (response.status() >= 300 && response.status() < 400) {
      const location = response.headers().location;
      let redirectOrigin = "unknown";
      try { redirectOrigin = new URL(location, url).origin; } catch { /* keep unknown */ }
      state.unexpectedRequests.push(`redirect:${redirectOrigin}`);
      await response.dispose();
      await route.abort("blockedbyclient");
      return;
    }
    await route.fulfill({ response });
  });

  await page.goto("/booking/", { waitUntil: "domcontentloaded" });
  await expect(page.getByText(TEST_MARKER, { exact: false })).toBeVisible();
  await expect.poll(() => state.catalogOrigin).toBe(DEV_ORIGIN);
  expect(state.requestOrigins).toContain(SITE_ORIGIN);
  expect(state.unexpectedRequests).toEqual([]);
}

async function setService(page, slug) {
  await page.locator("[data-service-select]").selectOption(slug);
  await expect(page.locator("[data-service-select]")).toHaveValue(slug);
}

async function setDate(page, date) {
  await page.locator("[data-booking-date]").fill(date);
}

async function selectCurrentSlot(page) {
  const slot = page.locator("[data-slot]").first();
  await expect(slot).toBeVisible();
  const start = await slot.getAttribute("data-slot");
  await slot.click();
  await expect(page.locator("[data-selected-slot]")).toHaveValue(start);
  return start;
}

async function assertNoUnexpectedNetwork(state) {
  expect(state.unexpectedRequests).toEqual([]);
  for (const origin of state.requestOrigins) {
    expect([SITE_ORIGIN, DEV_ORIGIN]).toContain(origin);
  }
}

test("blocks selection and submission until a delayed live catalog loads", async ({ page }) => {
  const state = createState();
  await openBooking(page, state, { delayCatalog: true });
  const service = page.locator("[data-service-select]");
  const submit = page.locator("[data-booking-submit]");
  await expect(service).toBeDisabled();
  await expect(submit).toBeDisabled();
  await expect(service).toHaveAttribute("aria-busy", "true");

  state.releaseCatalog();
  await expect(service).toBeEnabled();
  await expect(page.locator("[data-slot]").first()).toBeVisible();
  await assertNoUnexpectedNetwork(state);
});

test("loads live VR 30, 60, and 90 options with matching availability RPC parameters", async ({ page }) => {
  const state = createState();
  await openBooking(page, state);
  for (const duration of [30, 60, 90]) {
    const slug = `vr-${duration}`;
    const option = page.locator(`[data-service-select] option[value="${slug}"]`);
    await expect(option).toHaveAttribute("data-duration", String(duration));
    await setService(page, slug);
    await expect.poll(() => state.slotRequests.some((args) => args.p_service_slug === slug)).toBe(true);
    await expect(page.locator("[data-slot]").first()).toBeVisible();
  }
  await assertNoUnexpectedNetwork(state);
});

test("rapid service switching discards an older availability response", async ({ page }) => {
  const state = createState();
  await openBooking(page, state);
  await setService(page, "vr-60");
  await expect(page.locator("[data-slot]").first()).toBeVisible();

  state.holdService = "vr-30";
  await setService(page, "vr-30");
  await expect.poll(() => state.heldSlot !== null).toBe(true);
  const stale = state.heldSlot;

  await setService(page, "vr-60");
  const expectedCurrentSlot = slotFor({ p_date: await page.locator("[data-booking-date]").inputValue(), p_service_slug: "vr-60" }).slot_start;
  await expect(page.locator(`[data-slot="${expectedCurrentSlot}"]`)).toBeVisible();
  await stale.route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: { "access-control-allow-origin": SITE_ORIGIN },
    json: [slotFor(stale.args)]
  });
  await expect(page.locator("[data-service-select]")).toHaveValue("vr-60");
  await expect(page.locator(`[data-slot="${expectedCurrentSlot}"]`)).toBeVisible();
  await expect(page.locator(`[data-slot="${slotFor(stale.args).slot_start}"]`)).toHaveCount(0);
  await assertNoUnexpectedNetwork(state);
});

test("clears the selected slot when service, date, or party size changes", async ({ page }) => {
  const state = createState();
  await openBooking(page, state);
  await setService(page, "vr-30");
  await selectCurrentSlot(page);
  await expect(page.locator("[data-booking-submit]")).toBeEnabled();

  await setDate(page, new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
  await expect(page.locator("[data-selected-slot]")).toHaveValue("");
  await expect(page.locator("[data-booking-submit]")).toBeDisabled();
  await selectCurrentSlot(page);

  await page.locator("[data-party-size]").fill("3");
  await expect(page.locator("[data-selected-slot]")).toHaveValue("");
  await expect(page.locator("[data-booking-submit]")).toBeDisabled();
  await selectCurrentSlot(page);

  await setService(page, "vr-60");
  await expect(page.locator("[data-selected-slot]")).toHaveValue("");
  await expect(page.locator("[data-booking-submit]")).toBeDisabled();
  await assertNoUnexpectedNetwork(state);
});

test("fails closed when the service catalog request fails", async ({ page }) => {
  const state = createState();
  await openBooking(page, state, { failCatalog: true });
  await expect(page.locator("[data-booking-status]")).toHaveAttribute("data-state", "error");
  await expect(page.locator("[data-service-select]")).toBeDisabled();
  await expect(page.locator("[data-booking-submit]")).toBeDisabled();
  await assertNoUnexpectedNetwork(state);
});

test("captures create payload and blocks it before any network transmission", async ({ page }) => {
  const state = createState();
  await openBooking(page, state);
  await setService(page, "vr-60");
  await setDate(page, new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
  const selectedStart = await selectCurrentSlot(page);
  await page.locator("[name=customer_name]").fill("QA synthetic");
  await page.locator("[name=customer_phone]").fill("0000000000");
  await page.locator("[name=customer_email]").fill("qa@example.invalid");
  await page.locator("[data-booking-submit]").click();

  await expect.poll(() => state.createPayload).not.toBeNull();
  expect(state.createPayload.p_service_slug).toBe("vr-60");
  expect(state.createPayload.p_start_at).toBe(selectedStart);
  expect(state.createPayload.p_party_size).toBe(2);
  await assertNoUnexpectedNetwork(state);
});

test("records no console errors and uses only loopback and Supabase DEV", async ({ page }) => {
  const state = createState();
  await openBooking(page, state);
  await setService(page, "vr-90");
  await expect(page.locator("[data-slot]").first()).toBeVisible();
  expect(state.consoleErrors).toEqual([]);
  await assertNoUnexpectedNetwork(state);
});
