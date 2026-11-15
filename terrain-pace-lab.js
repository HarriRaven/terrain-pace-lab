(async () => {
  var T = window.HARRI_MODEL;
  if (!T) throw new Error("The Harri model data failed to load.");
  if (!window.TPLV51Engine)
    throw new Error("The Terrain Pace Lab v5.1 engine failed to load.");
  var SharedProcessor = await window.TPLSharedProcessorReady;
  if (!SharedProcessor)
    throw new Error("The shared FIT and terrain processor failed to load.");
  var fetchModelJson = async (url, label) => {
      const response = await fetch(url, { cache: "no-cache" });
      if (!response.ok)
        throw new Error(`${label} failed to load (${response.status}).`);
      return response.json();
    },
    [V3_MODEL, COMPLETED_FIT_MODEL] = await Promise.all([
      fetchModelJson(
        "tpl_route_model_v5_1.json?v=20260803",
        "The Terrain Pace Lab v5.1 route model",
      ),
      fetchModelJson(
        "tpl_completed_fit_model_v5_1.json?v=20260803",
        "The Terrain Pace Lab v5.1 completed-FIT model",
      ),
    ]),
    V3 = window.TPLV51Engine.create(V3_MODEL, COMPLETED_FIT_MODEL),
    APP_VERSION = "v0.3.6-run-comparison-model-v5.1";
  var X = window.L,
    pakoUrl = "https://cdn.jsdelivr.net/npm/pako@2.1.0/+esm",
    pakoModule = import(pakoUrl).then((e) => e.default || e),
    q = ["tarmac", "gravel", "hard_trail", "wet_grass", "mud", "sand"],
    j = {
      tarmac: "Tarmac",
      gravel: "Gravel",
      hard_trail: "Hard trail",
      wet_grass: "Grass",
      mud: "Mud",
      sand: "Sand",
    },
    W = {
      tarmac: "#4b5563",
      gravel: "#d69e2e",
      hard_trail: "#8b5e3c",
      wet_grass: "#3d9970",
      mud: "#5b3a29",
      sand: "#e5c07b",
      unknown: "#94a3b8",
    },
    Q = {
      tarmac: "#4b5563",
      gravel: "#d69e2e",
      hard_trail: "#8b5e3c",
      wet_grass: "#3d9970",
      mud: "#5b3a29",
      sand: "#e5c07b",
      unknown: "#94a3b8",
    },
    me = [
      "motorway",
      "trunk",
      "primary",
      "secondary",
      "tertiary",
      "unclassified",
      "residential",
      "service",
      "track",
      "path",
      "footway",
      "bridleway",
      "cycleway",
      "pedestrian",
      "living_street",
      "steps",
    ],
    he = "https://overpass.openstreetmap.fr/api/interpreter",
    fe = "hard_trail",
    N = {
      abortController: null,
      result: null,
      comparison: null,
      previousMode: "fit",
      terrainMap: null,
      spatialWarnings: [],
    },
    b = (e) => document.querySelector(e);
  function R(e) {
    let t = Number(e);
    return Number.isFinite(t) ? t : null;
  }
  function L(e, t) {
    for (let n of t) if (e && e[n] !== void 0 && e[n] !== null) return e[n];
    return null;
  }
  function U(e) {
    let t = e.filter(Number.isFinite).sort((i, r) => i - r);
    if (!t.length) return null;
    let n = Math.floor(t.length / 2);
    return t.length % 2 ? t[n] : (t[n - 1] + t[n]) / 2;
  }
  function J(e, t, n = "distanceM") {
    let i = 0,
      r = 0;
    for (let a of e) {
      let s = a[t],
        c = a[n];
      Number.isFinite(s) &&
        Number.isFinite(c) &&
        c > 0 &&
        ((i += s * c), (r += c));
    }
    return r > 0 ? i / r : null;
  }
  function B(e, t, n) {
    return Math.max(t, Math.min(n, e));
  }
  function I(e) {
    return String(e ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }
  function currentUnit() {
    return b("#displayUnit")?.value === "mile" ? "mile" : "km";
  }
  function currentDescentMode() {
    return (
      document.querySelector('input[name="descentMode"]:checked')?.value ||
      V3.defaultMode
    );
  }
  function unitPaceFactor() {
    return currentUnit() === "mile" ? 1.609344 : 1;
  }
  function K(e) {
    if (!Number.isFinite(e) || e <= 0) return "\u2014";
    let t = Math.round(e * unitPaceFactor()),
      n = Math.floor(t / 60),
      i = t % 60,
      r = currentUnit() === "mile" ? "/mile" : "/km";
    return `${n}:${String(i).padStart(2, "0")} ${r}`;
  }
  function Dl(e, t = 2) {
    if (!Number.isFinite(e)) return "\u2014";
    let n = currentUnit() === "mile",
      i = e / (n ? 1609.344 : 1000);
    return `${S(i, t)} ${n ? "mi" : "km"}`;
  }
  function Dr(e, t) {
    return `${Dl(e, 2)}–${Dl(t, 2)}`;
  }
  function Peff(e) {
    if (!Number.isFinite(e)) return "\u2014";
    let t = e * unitPaceFactor(),
      n = currentUnit() === "mile" ? "mile" : "km";
    return `${t >= 0 ? "+" : ""}${S(t, 1)} s/${n}`;
  }
  function ae(e) {
    if (!Number.isFinite(e) || e < 0) return "\u2014";
    let t = Math.round(e),
      n = Math.floor(t / 3600),
      i = Math.floor((t % 3600) / 60),
      r = t % 60;
    return n
      ? `${n}:${String(i).padStart(2, "0")}:${String(r).padStart(2, "0")}`
      : `${i}:${String(r).padStart(2, "0")}`;
  }
  function durationCostLabel(e) {
    if (!Number.isFinite(e)) return "\u2014";
    let t = e < 0 ? "\u2212" : "+";
    return `${t}${ae(Math.abs(e))}`;
  }
  function componentSeconds(e, t) {
    return e.reduce(
      (n, i) => n + (Number.isFinite(i[t]) ? (i[t] * i.distanceM) / 1000 : 0),
      0,
    );
  }
  function terrainCostBreakdownHtml(e) {
    let t = e.chunks || [],
      n = e.summary || {},
      i = [
        {
          key: "gradeCostSecPerKm",
          label: "Gradient",
          note: "Net uphill/downhill effect relative to 0% gradient.",
        },
        {
          key: "surfaceCostSecPerKm",
          label: "Surface",
          note: "Extra cost relative to smooth tarmac.",
        },
      ].map((r) => ({ ...r, seconds: componentSeconds(t, r.key) }));
    let r = n.totalTerrainCostS ?? i.reduce((a, c) => a + c.seconds, 0),
      a = r - i.reduce((c, l) => c + l.seconds, 0);
    Math.abs(a) > 30 &&
      i.push({
        key: "residual",
        label: "Model interaction",
        note: "Difference created by combining grade and surface multiplicatively.",
        seconds: a,
      });
    let s = Math.max(1, ...i.map((c) => Math.abs(c.seconds)));
    return `<div class="terrain-cost-grid">${i.map((c) => `<div class="terrain-cost-row"><div><strong>${I(c.label)}</strong><small>${I(c.note)}</small></div><div class="terrain-cost-bar-track"><div class="terrain-cost-bar ${c.seconds < 0 ? "negative" : ""}" style="width:${Math.max(2, (100 * Math.abs(c.seconds)) / s).toFixed(1)}%"></div></div><div class="terrain-cost-value">${durationCostLabel(c.seconds)}</div></div>`).join("")}<p class="terrain-cost-note">Final terrain cost: <strong>${durationCostLabel(r)}</strong>. Positive values mean the route is estimated to cost time relative to flat smooth tarmac; negative values mean net help from the terrain component.</p></div>`;
  }
  function S(e, t = 1) {
    return Number.isFinite(e) ? e.toFixed(t) : "\u2014";
  }
  function pe(e, t, n, i) {
    let a = Math.PI / 180,
      s = t * a,
      c = i * a,
      l = (i - t) * a,
      o = (n - e) * a,
      d =
        Math.sin(l / 2) ** 2 + Math.cos(s) * Math.cos(c) * Math.sin(o / 2) ** 2;
    return 2 * 6371e3 * Math.atan2(Math.sqrt(d), Math.sqrt(1 - d));
  }
  function re(e) {
    let t = R(e);
    return t === null ? null : Math.abs(t) > 180 ? t * (180 / 2 ** 31) : t;
  }
  function ge(e) {
    if (e instanceof Date && Number.isFinite(e.getTime())) return e;
    if (typeof e == "number" && Number.isFinite(e)) {
      let n = e < 1e11 ? (e + 631065600) * 1e3 : e,
        i = new Date(n);
      return Number.isFinite(i.getTime()) ? i : null;
    }
    let t = new Date(e);
    return Number.isFinite(t.getTime()) ? t : null;
  }
  function O(e, t = null, n = "working") {
    let i = b("#status");
    (i.dataset.kind = n), (b("#statusText").textContent = e);
    let r = b("#progressBar");
    Number.isFinite(t)
      ? ((r.style.width = `${B(t, 0, 100)}%`), (r.parentElement.hidden = !1))
      : (r.parentElement.hidden = !0);
  }
  function oe(e) {
    [
      "#analyseButton",
      "#fitFile",
      "#gpxFile",
      "#compareFileA",
      "#compareFileB",
      "#shoeType",
      "#analysisMode",
      "#targetPaceMin",
      "#targetPaceSec",
      "#displayUnit",
      "#demoRouteButton",
    ].forEach((t) => {
      let n = b(t);
      n && (n.disabled = e);
    });
    let t = b("#cancelButton");
    t && (t.disabled = !e);
  }
  function ie() {
    return new Promise((e) => setTimeout(e, 0));
  }
  function ye(e) {
    if (Array.isArray(e.records) && e.records.length) return e.records;
    let t = [],
      n = e.sessions || e.activity?.sessions || [];
    for (let i of n) for (let r of i.laps || []) t.push(...(r.records || []));
    for (let i of e.laps || []) t.push(...(i.records || []));
    return t;
  }
  function Me(e) {
    if (Array.isArray(e.laps) && e.laps.length) return e.laps;
    let t = [],
      n = e.sessions || e.activity?.sessions || [];
    for (let i of n) t.push(...(i.laps || []));
    return t;
  }
  function be(e) {
    let t = 0;
    return e
      .map((n, i) => {
        let r = R(
            L(n, ["total_distance", "totalDistance", "distance", "distance_m"]),
          ),
          a = R(
            L(n, [
              "total_timer_time",
              "totalTimerTime",
              "timer_time",
              "timerTime",
            ]),
          ),
          s = R(
            L(n, [
              "total_elapsed_time",
              "totalElapsedTime",
              "elapsed_time",
              "elapsedTime",
            ]),
          ),
          c = a > 0 ? a : s > 0 ? s : null,
          l = t;
        return (
          r > 0 && (t += r),
          {
            lapNumber: i + 1,
            distanceM: r,
            observedTimeS: c,
            startM: l,
            endM: t,
            trigger: L(n, ["lap_trigger", "lapTrigger", "trigger"]) || "",
            intensity:
              L(n, ["intensity", "lap_intensity", "lapIntensity"]) || "",
          }
        );
      })
      .filter((n) => Number.isFinite(n.distanceM) && n.distanceM > 0);
  }
  async function we(e) {
    let t = new Uint8Array(await e.arrayBuffer());
    if (t[0] === 31 && t[1] === 139) {
      let gz;
      try {
        gz = window.pako || (await pakoModule);
      } catch {
        throw new Error(
          "Compressed FIT support could not load. Check your internet connection and try again.",
        );
      }
      t = gz.ungzip(t);
    }
    let n = t.buffer.slice(t.byteOffset, t.byteOffset + t.byteLength),
      i;
    try {
      i = await ue;
    } catch {
      throw new Error(
        "The FIT decoder could not load. Check your internet connection and try again.",
      );
    }
    let a = await new i({
        force: !0,
        speedUnit: "m/s",
        lengthUnit: "m",
        temperatureUnit: "celsius",
        elapsedRecordField: !0,
        mode: "list",
      }).parseAsync(n),
      s = ye(a);
    if (!s.length) throw new Error("The FIT file contains no record messages.");
    return {
      records: s.map((l, o) => ({
        sourceIndex: o,
        timestamp: ge(L(l, ["timestamp", "time_created", "timeCreated"])),
        latitude: re(L(l, ["position_lat", "positionLat", "latitude"])),
        longitude: re(L(l, ["position_long", "positionLong", "longitude"])),
        altitudeM: R(
          L(l, [
            "enhanced_altitude",
            "enhancedAltitude",
            "altitude",
            "altitude_m",
          ]),
        ),
        rawDistanceM: R(
          L(l, [
            "enhanced_distance",
            "enhancedDistance",
            "distance",
            "distance_m",
          ]),
        ),
        heartRate: R(L(l, ["heart_rate", "heartRate"])),
        powerW: R(L(l, ["power", "power_w", "powerW"])),
        cadence: R(
          L(l, ["cadence", "fractional_cadence", "fractionalCadence"]),
        ),
        temperatureC: R(L(l, ["temperature", "temperature_c", "temperatureC"])),
        rawSpeedMS: R(
          L(l, ["enhanced_speed", "enhancedSpeed", "speed", "speed_m_s"]),
        ),
      })),
      laps: be(Me(a)),
    };
  }
  function $e(e) {
    N.spatialWarnings = [];
    const coordinateValid = (point) =>
      Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude) &&
      point.latitude > -90 &&
      point.latitude < 90 &&
      point.longitude > -180 &&
      point.longitude < 180;
    const validCoordinates = e.filter(coordinateValid);
    const invalidCoordinateCount = e.length - validCoordinates.length;
    const nullIslandCount = validCoordinates.filter(
      (point) =>
        Math.abs(point.latitude) < 1e-7 &&
        Math.abs(point.longitude) < 1e-7,
    ).length;
    let t = validCoordinates
      .filter(
        (point) =>
          Math.abs(point.latitude) >= 1e-7 ||
          Math.abs(point.longitude) >= 1e-7,
      )
      .sort((l, o) =>
        l.timestamp && o.timestamp
          ? l.timestamp - o.timestamp
          : l.sourceIndex - o.sourceIndex,
      );
    const isolated = new Set();
    if (t.length >= 3) {
      const firstGap = pe(
        t[0].longitude,
        t[0].latitude,
        t[1].longitude,
        t[1].latitude,
      );
      const nextGap = pe(
        t[1].longitude,
        t[1].latitude,
        t[2].longitude,
        t[2].latitude,
      );
      if (firstGap > 20000 && nextGap < 2000) isolated.add(0);

      for (let index = 1; index < t.length - 1; index += 1) {
        const previous = t[index - 1];
        const current = t[index];
        const next = t[index + 1];
        const previousGap = pe(
          previous.longitude,
          previous.latitude,
          current.longitude,
          current.latitude,
        );
        const nextGap = pe(
          current.longitude,
          current.latitude,
          next.longitude,
          next.latitude,
        );
        const bridgeGap = pe(
          previous.longitude,
          previous.latitude,
          next.longitude,
          next.latitude,
        );
        if (
          previousGap > 5000 &&
          nextGap > 5000 &&
          bridgeGap < 2000 &&
          bridgeGap < 0.2 * Math.min(previousGap, nextGap)
        ) {
          isolated.add(index);
        }
      }

      const finalIndex = t.length - 1;
      const finalGap = pe(
        t[finalIndex - 1].longitude,
        t[finalIndex - 1].latitude,
        t[finalIndex].longitude,
        t[finalIndex].latitude,
      );
      const previousGap = pe(
        t[finalIndex - 2].longitude,
        t[finalIndex - 2].latitude,
        t[finalIndex - 1].longitude,
        t[finalIndex - 1].latitude,
      );
      if (finalGap > 20000 && previousGap < 2000) isolated.add(finalIndex);
    }
    if (isolated.size) {
      t = t.filter((_, index) => !isolated.has(index));
    }
    if (invalidCoordinateCount) {
      N.spatialWarnings.push(
        `Removed ${invalidCoordinateCount} record${invalidCoordinateCount === 1 ? "" : "s"} with invalid coordinates.`,
      );
    }
    if (nullIslandCount) {
      N.spatialWarnings.push(
        `Removed ${nullIslandCount} impossible 0° latitude/0° longitude record${nullIslandCount === 1 ? "" : "s"}.`,
      );
    }
    if (isolated.size) {
      N.spatialWarnings.push(
        `Removed ${isolated.size} isolated GPS point${isolated.size === 1 ? "" : "s"} that jumped several kilometres away from the surrounding route.`,
      );
    }
    if (t.length < 2)
      throw new Error("The FIT file has fewer than two usable route points.");
    let n = t.map((l) => l.rawDistanceM).filter(Number.isFinite),
      i =
        n.length >= Math.max(2, t.length * 0.5) &&
        Math.max(...n) - Math.min(...n) > 25,
      r = i ? n[0] : 0,
      a = 0,
      s = 0;
    for (let l = 0; l < t.length; l += 1) {
      let o = t[l];
      if (l > 0) {
        let g = t[l - 1];
        a += pe(g.longitude, g.latitude, o.longitude, o.latitude);
      }
      let d =
        i && Number.isFinite(o.rawDistanceM)
          ? Math.max(0, o.rawDistanceM - r)
          : null;
      if (
        ((o.distanceM = d === null ? a : Math.max(s, d)),
        (s = o.distanceM),
        l === 0)
      ) {
        (o.deltaDistanceM = null),
          (o.deltaTimeS = null),
          (o.speedMS = Number.isFinite(o.rawSpeedMS) ? o.rawSpeedMS : null),
          (o.paceSecPerKm = o.speedMS > 0 ? 1e3 / o.speedMS : null);
        continue;
      }
      let u = t[l - 1];
      (o.deltaDistanceM = o.distanceM - u.distanceM),
        (o.deltaTimeS =
          o.timestamp && u.timestamp
            ? (o.timestamp - u.timestamp) / 1e3
            : null);
      let m =
        o.deltaDistanceM > 0 && o.deltaTimeS > 0
          ? o.deltaDistanceM / o.deltaTimeS
          : null;
      (o.speedMS =
        Number.isFinite(o.rawSpeedMS) && o.rawSpeedMS >= 0 ? o.rawSpeedMS : m),
        (o.paceSecPerKm = o.speedMS > 0 ? 1e3 / o.speedMS : null);
    }
    let c = t.at(-1).distanceM;
    if (!Number.isFinite(c) || c < 50)
      throw new Error("The route is too short or has unusable distance data.");
    return t;
  }
  function H(e, t, n) {
    let i = e.findIndex((u) => u.distanceM >= t);
    if (i <= 0) return e[Math.max(0, i)]?.[n] ?? null;
    if (i === -1) return e.at(-1)?.[n] ?? null;
    let r = e[i - 1],
      a = e[i],
      s = r[n] instanceof Date ? r[n].getTime() : r[n],
      c = a[n] instanceof Date ? a[n].getTime() : a[n];
    if (!Number.isFinite(s) || !Number.isFinite(c)) return null;
    let l = a.distanceM - r.distanceM,
      o = l > 0 ? (t - r.distanceM) / l : 0,
      d = s + (c - s) * o;
    return r[n] instanceof Date ? new Date(d) : d;
  }
  function Se(e, t = 100) {
    let n = e.at(-1).distanceM,
      i = [],
      r = Math.ceil(n / t);
    for (let a = 0; a < r; a += 1) {
      let s = a * t,
        c = Math.min((a + 1) * t, n),
        l = c - s;
      if (l < t * 0.5) continue;
      let o = e.filter((M) => M.distanceM >= s && M.distanceM <= c);
      if (!o.length) continue;
      let d = H(e, s, "timestamp"),
        u = H(e, c, "timestamp"),
        m = d && u ? (u - d) / 1e3 : null,
        g = o.map((M) => M.altitudeM).filter(Number.isFinite),
        f = H(e, s, "altitudeM"),
        y = H(e, c, "altitudeM"),
        v =
          Number.isFinite(f) && Number.isFinite(y) ? (100 * (y - f)) / l : null,
        C = Math.max(1, Math.floor(o.length / 5)),
        w = o.filter((M, A) => A % C === 0);
      w.at(-1) !== o.at(-1) && w.push(o.at(-1)),
        i.push({
          chunkId: a,
          points: o,
          samples: w,
          startDistanceM: s,
          endDistanceM: c,
          distanceM: l,
          startTime: d,
          endTime: u,
          durationS: m,
          meanSpeedMS: U(o.map((M) => M.speedMS)),
          observedPaceSecPerKm: U(o.map((M) => M.paceSecPerKm)),
          meanHeartRate: U(o.map((M) => M.heartRate)),
          meanPowerW: U(o.map((M) => M.powerW)),
          meanCadence: U(o.map((M) => M.cadence)),
          meanTemperatureC: U(o.map((M) => M.temperatureC)),
          meanAltitudeM: U(g),
          startAltitudeM: f,
          endAltitudeM: y,
          gradePct: v,
        });
    }
    return i.filter(
      (a) =>
        Number.isFinite(a.gradePct) &&
        Number.isFinite(a.observedPaceSecPerKm),
    );
  }
  function ve(e, t = 2e3, n = 180) {
    let i = e.at(-1).distanceM,
      r = [];
    for (let d = 0; d < i; d += t) {
      let u = e.filter(
        (y) => y.distanceM >= d - 50 && y.distanceM <= d + t + 50,
      );
      if (!u.length) continue;
      let m = u.reduce((y, v) => y + v.latitude, 0) / u.length,
        g = n / 111320,
        f = n / (111320 * Math.max(0.2, Math.cos((m * Math.PI) / 180)));
      r.push({
        south: Math.min(...u.map((y) => y.latitude)) - g,
        west: Math.min(...u.map((y) => y.longitude)) - f,
        north: Math.max(...u.map((y) => y.latitude)) + g,
        east: Math.max(...u.map((y) => y.longitude)) + f,
      });
    }
    if (r.length > 30)
      throw new Error("This route requires too many Overpass windows.");
    let a = r.reduce((d, u) => ({
        south: Math.min(d.south, u.south),
        west: Math.min(d.west, u.west),
        north: Math.max(d.north, u.north),
        east: Math.max(d.east, u.east),
      })),
      s = (d) => (d.north - d.south) * (d.east - d.west),
      c = s(a),
      l = r.reduce((d, u) => d + s(u), 0);
    return a.north - a.south <= 0.08 && a.east - a.west <= 0.08 && c <= l * 1.35
      ? [a]
      : r;
  }
  function xe(e) {
    return `[out:json][timeout:60];
(
  way["highway"~"^(${me.join("|")})$"](${e.south},${e.west},${e.north},${e.east});
);
out tags geom;`;
  }
  function Pe(e) {
    let t = 2166136261;
    for (let n = 0; n < e.length; n += 1)
      (t ^= e.charCodeAt(n)), (t = Math.imul(t, 16777619));
    return (t >>> 0).toString(16);
  }
  function le() {
    return new Promise((e, t) => {
      let n = indexedDB.open("terrain-pace-osm-cache", 1);
      (n.onupgradeneeded = () => {
        n.result.createObjectStore("responses");
      }),
        (n.onsuccess = () => e(n.result)),
        (n.onerror = () => t(n.error));
    });
  }
  async function Te(e) {
    try {
      let t = await le();
      return await new Promise((n, i) => {
        let r = t.transaction("responses").objectStore("responses").get(e);
        (r.onsuccess = () => n(r.result || null)),
          (r.onerror = () => i(r.error));
      });
    } catch {
      return null;
    }
  }
  async function Ce(e, t) {
    try {
      let n = await le();
      await new Promise((i, r) => {
        let a = n.transaction("responses", "readwrite");
        a.objectStore("responses").put(t, e),
          (a.oncomplete = i),
          (a.onerror = () => r(a.error));
      });
    } catch {}
  }
  function se(e, t) {
    return new Promise((n, i) => {
      let a = setTimeout(() => {
          t.removeEventListener("abort", s), n();
        }, e),
        s = () => {
          clearTimeout(a),
            t.removeEventListener("abort", s),
            i(new DOMException("Analysis cancelled.", "AbortError"));
        };
      t.aborted ? s() : t.addEventListener("abort", s, { once: !0 });
    });
  }
  function Ee(e) {
    return [
      ...new Set(
        [
          e,
          "https://overpass.openstreetmap.fr/api/interpreter",
          "https://overpass-api.de/api/interpreter",
        ].filter(Boolean),
      ),
    ];
  }
  async function De(e, t, n, i = 7e4) {
    let r = new AbortController(),
      a = () => r.abort();
    n.addEventListener("abort", a, { once: !0 });
    let s = setTimeout(() => r.abort(), i);
    try {
      let c = await fetch(e, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: `data=${encodeURIComponent(t)}`,
        signal: r.signal,
      });
      if (!c.ok) {
        let l = new Error(`HTTP ${c.status}`);
        throw ((l.status = c.status), l);
      }
      return await c.json();
    } catch (c) {
      throw n.aborted
        ? new DOMException("Analysis cancelled.", "AbortError")
        : c.name === "AbortError"
          ? new Error("request timed out")
          : c;
    } finally {
      clearTimeout(s), n.removeEventListener("abort", a);
    }
  }
  function ce(e, t, n, i = 7e4) {
    return new Promise((r, a) => {
      let s = `harriOverpass${Date.now()}${Math.random().toString(36).slice(2)}`,
        c = document.createElement("script"),
        l = new URL(e);
      l.searchParams.set("data", t),
        l.searchParams.set("jsonp", s),
        (c.src = l.href),
        (c.async = !0);
      let o = () => {
          clearTimeout(m),
            n.removeEventListener("abort", u),
            c.remove(),
            delete window[s];
        },
        d = (g) => {
          o(), a(new Error(g));
        },
        u = () => {
          o(), a(new DOMException("Analysis cancelled.", "AbortError"));
        },
        m = setTimeout(() => d("request timed out"), i);
      (window[s] = (g) => {
        o(), r(g);
      }),
        (c.onerror = () => d("JSONP load failed")),
        n.aborted
          ? u()
          : (n.addEventListener("abort", u, { once: !0 }),
            document.head.append(c));
    });
  }
  async function Fe(e, t, n) {
    if (location.protocol === "file:") return ce(e, t, n);
    try {
      return await De(e, t, n);
    } catch (i) {
      if (i.name === "AbortError" || i.status) throw i;
      return ce(e, t, n);
    }
  }
  let staticTerrainIndexPromise = null;
  function staticRouteBbox(e, t = 0.02) {
    let n = e.filter(
      (i) => Number.isFinite(i.latitude) && Number.isFinite(i.longitude),
    );
    if (!n.length) return null;
    return {
      south: Math.min(...n.map((i) => i.latitude)) - t,
      west: Math.min(...n.map((i) => i.longitude)) - t,
      north: Math.max(...n.map((i) => i.latitude)) + t,
      east: Math.max(...n.map((i) => i.longitude)) + t,
    };
  }
  function staticBboxIntersects(e, t) {
    return (
      e.west <= t.east &&
      e.east >= t.west &&
      e.south <= t.north &&
      e.north >= t.south
    );
  }
  async function getStaticTerrainIndex(e) {
    if (staticTerrainIndexPromise) return staticTerrainIndexPromise;
    staticTerrainIndexPromise = fetch("terrain_tiles/tile_index.json", {
      cache: "force-cache",
      signal: e,
    })
      .then((t) => (t.ok ? t.json() : null))
      .catch(() => null);
    return staticTerrainIndexPromise;
  }
  function normaliseStaticWay(e, t) {
    let n = e.geometry || e.coordinates || [],
      i = [];
    for (let r of n) {
      let a = Array.isArray(r) ? R(r[1]) : R(r && r.lat),
        s = Array.isArray(r) ? R(r[0]) : R(r && r.lon);
      Number.isFinite(a) && Number.isFinite(s) && i.push({ lat: a, lon: s });
    }
    if (i.length < 2) return null;
    let r = e.tags || {
      highway: e.highway,
      surface: e.surface,
      tracktype: e.tracktype,
      smoothness: e.smoothness,
    };
    return {
      type: "way",
      id: String(e.id ?? e.osm_row_id ?? t),
      tags: r,
      geometry: i,
    };
  }
  async function fetchStaticTerrainTile(e, t) {
    let n = await fetch(e.url, { cache: "force-cache", signal: t });
    if (!n.ok) throw new Error(`HTTP ${n.status}`);
    if (e.compressed || String(e.url).endsWith(".gz")) {
      let i = await pakoModule,
        r = new Uint8Array(await n.arrayBuffer()),
        a = i.ungzip(r, { to: "string" });
      return JSON.parse(a);
    }
    return await n.json();
  }
  async function loadStaticTerrainWays(e, t, n) {
    let i = await getStaticTerrainIndex(t);
    if (!i || !Array.isArray(i.tiles)) return null;
    let r = staticRouteBbox(e);
    if (!r) return null;
    let a = i.tiles.filter((o) => staticBboxIntersects(o, r));
    if (!a.length) return null;
    if (a.length > 80)
      return {
        ways: [],
        warnings: [
          `Static terrain lookup skipped because this route intersects ${a.length} terrain tiles. Use fallback terrain or a smaller route.`,
        ],
        windowCount: a.length,
        cacheHits: 0,
        endpointsUsed: ["static terrain tiles"],
        source: "static",
        staticCandidateCount: a.length,
      };
    let s = new Map(),
      c = [],
      l = 0;
    for (let o = 0; o < a.length; o += 1) {
      if (t.aborted)
        throw new DOMException("Analysis cancelled.", "AbortError");
      let d = a[o];
      try {
        let u = await fetchStaticTerrainTile(d, t),
          m = u.ways || u.features || [];
        for (let g = 0; g < m.length; g += 1) {
          let f = normaliseStaticWay(m[g], `${d.id}_${g}`);
          f && s.set(f.id, f);
        }
        l += 1;
      } catch (u) {
        c.push(`Static terrain tile ${d.id || o + 1} failed (${u.message})`);
      }
      n(o + 1, a.length, c), o < a.length - 1 && (await se(25, t));
    }
    if (s.size === 0 && c.length)
      c.unshift(
        "Static terrain tiles were found for this route, but no usable path geometry could be loaded.",
      );
    return {
      ways: [...s.values()],
      warnings: c,
      windowCount: a.length,
      cacheHits: 0,
      endpointsUsed: ["static terrain tiles"],
      source: "static",
      staticCandidateCount: a.length,
      staticTilesLoaded: l,
      staticCoverage: i.coverage || [],
    };
  }
  async function Le(e, t, n, i) {
    let staticResult = await loadStaticTerrainWays(e, n, i);
    if (staticResult && staticResult.staticCandidateCount > 0)
      return staticResult;
    let r = ve(e),
      a = new Map(),
      s = [],
      c = new Set(),
      l = 0;
    for (let o = 0; o < r.length; o += 1) {
      if (n.aborted)
        throw new DOMException("Analysis cancelled.", "AbortError");
      let d = xe(r[o]),
        u = `v5.1:${Pe(d)}`,
        m = await Te(u);
      if (m) l += 1;
      else {
        let g = [];
        for (let f of Ee(t))
          try {
            (m = await Fe(f, d, n)), c.add(f), await Ce(u, m);
            break;
          } catch (y) {
            if (y.name === "AbortError") throw y;
            g.push(`${new URL(f).host}: ${y.message}`), await se(1200, n);
          }
        if (!m) {
          s.push(`Overpass window ${o + 1} failed (${g.join("; ")})`),
            i(o + 1, r.length, s);
          continue;
        }
      }
      for (let g of m.elements || [])
        g.type === "way" &&
          Array.isArray(g.geometry) &&
          g.geometry.length > 1 &&
          a.set(g.id, g);
      i(o + 1, r.length, s), o < r.length - 1 && (await se(900, n));
    }
    return {
      ways: [...a.values()],
      warnings: s,
      windowCount: r.length,
      cacheHits: l,
      endpointsUsed: [...c],
      source: "overpass",
    };
  }
  function Ae(e) {
    let t = e.reduce((r, a) => r + a.latitude, 0) / e.length,
      n = e.reduce((r, a) => r + a.longitude, 0) / e.length,
      i = Math.cos((t * Math.PI) / 180);
    return {
      forward(r, a) {
        return { x: (a - n) * 111320 * i, y: (r - t) * 111320 };
      },
    };
  }
  function ke(e, t) {
    let n = Math.abs(e - t) % Math.PI;
    return n > Math.PI / 2 && (n = Math.PI - n), n;
  }
  function _e(e, t) {
    let n = t.x2 - t.x1,
      i = t.y2 - t.y1,
      r = n * n + i * i,
      a = r === 0 ? 0 : B(((e.x - t.x1) * n + (e.y - t.y1) * i) / r, 0, 1),
      s = t.x1 + a * n,
      c = t.y1 + a * i;
    return Math.hypot(e.x - s, e.y - c);
  }
  function Ne(e, t, n = 100) {
    let i = new Map(),
      r = [],
      a = (s, c, l) => {
        let o = `${s},${c}`;
        i.has(o) || i.set(o, []), i.get(o).push(l);
      };
    for (let s of e)
      for (let c = 1; c < s.geometry.length; c += 1) {
        let l = t.forward(s.geometry[c - 1].lat, s.geometry[c - 1].lon),
          o = t.forward(s.geometry[c].lat, s.geometry[c].lon),
          d = {
            wayId: s.id,
            tags: s.tags || {},
            x1: l.x,
            y1: l.y,
            x2: o.x,
            y2: o.y,
            heading: Math.atan2(o.y - l.y, o.x - l.x),
          },
          u = r.push(d) - 1,
          m = Math.floor(Math.min(l.x, o.x) / n),
          g = Math.floor(Math.max(l.x, o.x) / n),
          f = Math.floor(Math.min(l.y, o.y) / n),
          y = Math.floor(Math.max(l.y, o.y) / n);
        if (!((g - m + 1) * (y - f + 1) > 100))
          for (let v = m; v <= g; v += 1)
            for (let C = f; C <= y; C += 1) a(v, C, u);
      }
    return { grid: i, segments: r, cellSize: n };
  }
  function Ke(e, t, n) {
    let i = e[Math.max(0, t - 1)],
      r = e[Math.min(e.length - 1, t + 1)],
      a = n.forward(i.latitude, i.longitude),
      s = n.forward(r.latitude, r.longitude);
    return Math.atan2(s.y - a.y, s.x - a.x);
  }
  function Oe(e, t) {
    let n = Math.floor(e.x / t.cellSize),
      i = Math.floor(e.y / t.cellSize),
      r = new Set();
    for (let a = n - 1; a <= n + 1; a += 1)
      for (let s = i - 1; s <= i + 1; s += 1)
        for (let c of t.grid.get(`${a},${s}`) || []) r.add(c);
    return [...r].map((a) => t.segments[a]);
  }
  function je(e) {
    let t = String(e.surface || "").toLowerCase(),
      n = String(e.highway || "").toLowerCase(),
      i = String(e.tracktype || "").toLowerCase();
    return ["asphalt", "concrete", "paved", "paving_stones"].includes(t)
      ? "tarmac"
      : ["gravel", "fine_gravel", "pebblestone", "compacted"].includes(t)
        ? "gravel"
        : ["ground", "dirt", "earth", "clay", "woodchips"].includes(t)
          ? "hard_trail"
          : t === "grass"
            ? "wet_grass"
            : ["mud", "muddy"].includes(t)
              ? "mud"
              : t === "sand"
                ? "sand"
                : i === "grade1"
                  ? "gravel"
                  : ["grade2", "grade3"].includes(i)
                    ? "hard_trail"
                    : i === "grade4"
                      ? "wet_grass"
                      : i === "grade5"
                        ? "mud"
                        : [
                              "residential",
                              "service",
                              "unclassified",
                              "tertiary",
                              "secondary",
                              "primary",
                            ].includes(n)
                          ? "tarmac"
                          : "hard_trail";
  }
  function Ie(e) {
    let t = String(e.highway || "").toLowerCase(),
      n = String(e.smoothness || "").toLowerCase(),
      i = String(e.tracktype || "").toLowerCase(),
      r = {
        excellent: 0,
        good: 0.2,
        intermediate: 0.5,
        bad: 1,
        very_bad: 1.3,
        horrible: 1.7,
        very_horrible: 2,
        impassable: 2,
      };
    if (r[n] !== void 0) return r[n];
    let a = { grade1: 0.2, grade2: 0.5, grade3: 1, grade4: 1.5, grade5: 2 };
    return a[i] !== void 0
      ? a[i]
      : ["residential", "service", "cycleway"].includes(t)
        ? 0
        : t === "footway"
          ? 0.4
          : ["track", "path", "bridleway"].includes(t)
            ? 0.9
            : 0.3;
  }
  function Re(e, t, n, i) {
    if (!n.length)
      return e.map((o) => ({
        ...o,
        dominantSurface: i,
        technicality: i === "tarmac" ? 0 : 0.6,
        surfaceMix: Object.fromEntries(q.map((d) => [d, d === i ? 1 : 0])),
        osmConfidence: 0,
        osmSource: "fallback",
      }));
    let r = Ae(t),
      a = Ne(n, r),
      s = null,
      c = e.map((o) => {
        let d = [];
        for (let f of o.samples) {
          let y = t.indexOf(f),
            v = r.forward(f.latitude, f.longitude),
            C = Ke(t, y, r),
            w = null;
          for (let M of Oe(v, a)) {
            let A = _e(v, M);
            if (A > 60) continue;
            let h = ke(C, M.heading) * 12,
              x = s && s !== M.wayId ? 4 : 0,
              $ = A + h + x;
            (!w || $ < w.score) && (w = { segment: M, distanceM: A, score: $ });
          }
          if (w) {
            s = w.segment.wayId;
            let M = !!w.segment.tags.surface;
            d.push({
              surface: je(w.segment.tags),
              technicality: Ie(w.segment.tags),
              confidence: B((1 - w.distanceM / 60) * (M ? 1 : 0.72), 0, 1),
            });
          }
        }
        if (!d.length)
          return {
            ...o,
            dominantSurface: null,
            technicality: null,
            osmConfidence: 0,
          };
        let u = Object.fromEntries(q.map((f) => [f, 0]));
        for (let f of d) u[f.surface] += 1;
        let m = q.reduce((f, y) => (u[y] > u[f] ? y : f), q[0]),
          g = d.length / o.samples.length;
        return {
          ...o,
          dominantSurface: m,
          technicality: d.reduce((f, y) => f + y.technicality, 0) / d.length,
          surfaceMix: Object.fromEntries(q.map((f) => [f, u[f] / d.length])),
          osmConfidence:
            (g * d.reduce((f, y) => f + y.confidence, 0)) / d.length,
          osmSource: "matched",
        };
      }),
      l = c
        .map((o, d) => (o.dominantSurface ? d : null))
        .filter(Number.isInteger);
    return c.map((o, d) => {
      if (o.dominantSurface) return o;
      if (!l.length)
        return {
          ...o,
          dominantSurface: i,
          technicality: i === "tarmac" ? 0 : 0.6,
          surfaceMix: Object.fromEntries(q.map((g) => [g, g === i ? 1 : 0])),
          osmSource: "fallback",
        };
      let u = l.reduce(
          (g, f) => (Math.abs(f - d) < Math.abs(g - d) ? f : g),
          l[0],
        ),
        m = c[u];
      return {
        ...o,
        dominantSurface: m.dominantSurface,
        technicality: m.technicality,
        surfaceMix: m.surfaceMix,
        osmConfidence: m.osmConfidence * 0.4,
        osmSource: "adjacent",
      };
    });
  }
  function G(e, t) {
    let n = (t - e.start) / e.step,
      i = B(Math.floor(n), 0, e.values.length - 1),
      r = B(i + 1, 0, e.values.length - 1),
      a = B(n - i, 0, 1);
    return e.values[i] * (1 - a) + e.values[r] * a;
  }
  function qe(e) {
    const mode = "Typical";
    return V3.annotateClimbContext(e).map((chunk) => {
      const inversion = V3.invertCompletedRunFlatPace(
        chunk.observedPaceSecPerKm,
        chunk.gradePct,
        chunk,
        mode,
      );
      const flatPace = inversion.flatPaceSecPerKm;
      const prediction = inversion.prediction;
      const terrainPenalty = chunk.observedPaceSecPerKm - flatPace;
      return {
        ...chunk,
        relativePower: null,
        deltaVsFlat: -terrainPenalty,
        terrainPenaltySecPerKm: terrainPenalty,
        completedRunPenaltySecPerKm: terrainPenalty,
        flatEquivalentPaceSecPerKm: flatPace,
        gradeCostSecPerKm: prediction.gradeCostSecPerKm,
        surfaceCostSecPerKm: prediction.surfaceCostSecPerKm,
        technicalityCostSecPerKm: 0,
        descentMode: mode,
        modelGradePct: prediction.gradePct,
        gradeWasClamped: prediction.gradeClamped,
        flatPaceBoundary: inversion.boundary,
        longClimbExtrapolation: prediction.longClimb,
        shoeEffectApplied: false,
        technicalityEffectApplied: false,
      };
    });
  }
  function Be(e, t) {
    return e
      .map((n) => {
        let i = [];
        for (let u of t) {
          let m =
            Math.min(n.endM, u.endDistanceM) -
            Math.max(n.startM, u.startDistanceM);
          m > 0 && i.push({ chunk: u, overlapM: m });
        }
        let r = i.reduce((u, m) => u + m.overlapM, 0);
        if (!i.length || r <= 0) return null;
        let a = (u) => i.reduce((m, g) => m + g.chunk[u] * g.overlapM, 0) / r,
          s = a("completedRunPenaltySecPerKm"),
          c =
            n.observedTimeS ||
            i.reduce(
              (u, m) => u + (m.chunk.observedPaceSecPerKm * m.overlapM) / 1e3,
              0,
            ),
          l = Math.max(0, c - (s * r) / 1e3),
          o = Object.fromEntries(q.map((u) => [u, 0]));
        for (let u of i) o[u.chunk.dominantSurface] += u.overlapM;
        let d = q.reduce((u, m) => (o[m] > o[u] ? m : u), q[0]);
        return {
          ...n,
          matchedDistanceM: r,
          distanceMatchPct: (100 * r) / n.distanceM,
          observedTimeS: c,
          observedPaceSecPerKm: c / (r / 1e3),
          equivalentFlatTimeS: l,
          equivalentFlatPaceSecPerKm: l / (r / 1e3),
          terrainCostS: c - l,
          meanGradePct: a("gradePct"),
          meanTechnicality: a("technicality"),
          meanPenaltySecPerKm: s,
          dominantSurface: d,
        };
      })
      .filter(Boolean);
  }
  function He(e, t) {
    let n = e.at(-1).distanceM,
      i = e.filter((o) => o.timestamp),
      r = i.length > 1 ? (i.at(-1).timestamp - i[0].timestamp) / 1e3 : null,
      s = t.reduce((o, d) => o + d.distanceM, 0),
      l = Object.fromEntries(q.map((o) => [o, 0]));
    for (let o of t) l[o.dominantSurface] += o.distanceM;
    let o =
        s > 0
          ? (100 *
              t
                .filter((d) => d.osmConfidence < 0.35)
                .reduce((d, u) => d + u.distanceM, 0)) /
            s
          : 0,
      d =
        s > 0
          ? (100 *
              t
                .filter((u) => Math.abs(u.gradePct) > 12)
                .reduce((u, m) => u + m.distanceM, 0)) /
            s
          : 0,
      u =
        s > 0
          ? (100 *
              t
                .filter((m) =>
                  ["mud", "sand", "wet_grass"].includes(m.dominantSurface),
                )
                .reduce((m, g) => m + g.distanceM, 0)) /
            s
          : 0,
      m = t.reduce(
        (g, f) =>
          g + ((f.terrainPenaltySecPerKm || 0) * f.distanceM) / 1000,
        0,
      ),
      modelObservedTimeS = t.reduce(
        (total, chunk) =>
          total +
          (Number.isFinite(chunk.observedPaceSecPerKm)
            ? (chunk.observedPaceSecPerKm * chunk.distanceM) / 1000
            : 0),
        0,
      ),
      summaryTimeS = Number.isFinite(r) && r > 0 ? r : modelObservedTimeS,
      summaryDistanceM = Number.isFinite(n) && n > 0 ? n : s,
      a =
        summaryTimeS > 0 && summaryDistanceM > 0
          ? summaryTimeS / (summaryDistanceM / 1000)
          : null,
      flatEquivalentTimeS = Math.max(0, summaryTimeS - m),
      c =
        flatEquivalentTimeS > 0 && summaryDistanceM > 0
          ? flatEquivalentTimeS / (summaryDistanceM / 1000)
          : null,
      g = t.reduce(
        (f, y) =>
          f +
          (y.endAltitudeM > y.startAltitudeM
            ? y.endAltitudeM - y.startAltitudeM
            : 0),
        0,
      ),
      F = t.reduce(
        (f, y) =>
          f +
          (y.endAltitudeM < y.startAltitudeM
            ? y.startAltitudeM - y.endAltitudeM
            : 0),
        0,
      );
    return {
      mode: "fit",
      totalDistanceM: n,
      elapsedTimeS: r,
      observedPaceSecPerKm: a,
      modelDistanceM: s,
      flatEquivalentPaceSecPerKm: c,
      flatEquivalentTimeS,
      meanGradePct: J(t, "gradePct"),
      meanTechnicality: J(t, "technicality"),
      meanOsmConfidence: J(t, "osmConfidence"),
      surfaceDistance: l,
      pctLowConfidence: o,
      pctSteep: d,
      pctSparseSurface: u,
      totalTerrainCostS: m,
      totalAscentM: g,
      totalDescentM: F,
    };
  }
  function Ue(e) {
    N.terrainMap && (N.terrainMap.remove(), (N.terrainMap = null));
    let t = X.map("terrainMap", { preferCanvas: !0, zoomControl: !0 });
    (N.terrainMap = t),
      X.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(t);
    let n = [];
    for (let a of e.chunks) {
      let s = [
          H(e.track, a.startDistanceM, "latitude"),
          H(e.track, a.startDistanceM, "longitude"),
        ],
        c = [
          H(e.track, a.endDistanceM, "latitude"),
          H(e.track, a.endDistanceM, "longitude"),
        ],
        l = [s, ...a.points.map((d) => [d.latitude, d.longitude]), c].filter(
          ([d, u]) => Number.isFinite(d) && Number.isFinite(u),
        );
      if (l.length < 2) continue;
      n.push(...l),
        X.polyline(l, {
          color: "#ffffff",
          weight: 13,
          opacity: 0.9,
          lineCap: "round",
          interactive: !1,
        }).addTo(t);
      let o = `
      <div class="map-popup">
        <strong>${I(j[a.dominantSurface])}</strong>
        <span>${S(a.startDistanceM / 1e3, 2)}\u2013${S(a.endDistanceM / 1e3, 2)} km</span>
        <span>Grade ${S(a.gradePct, 1)}% \xB7 technicality ${S(a.technicality, 2)}</span>
        ${e.summary?.mode === "route" ? `<span>Reference flat pace ${K(a.referenceFlatPaceSecPerKm)}</span><span>Predicted pace ${K(a.predictedPaceSecPerKm)}</span>` : `<span>Actual pace ${K(a.observedPaceSecPerKm)}</span><span>Terrain-adjusted pace ${K(a.flatEquivalentPaceSecPerKm)}</span>`}
        <span>Terrain confidence ${Math.round(a.osmConfidence * 100)}%</span>
      </div>`;
      X.polyline(l, {
        color: Q[a.dominantSurface] || Q.unknown,
        weight: 8,
        opacity: 0.98,
        lineCap: "round",
      })
        .bindPopup(o)
        .bindTooltip(`${j[a.dominantSurface]} \xB7 ${S(a.gradePct, 1)}%`, {
          sticky: !0,
        })
        .addTo(t);
    }
    let i = e.track[0],
      r = e.track.at(-1);
    X.circleMarker([i.latitude, i.longitude], {
      radius: 7,
      color: "#0f172a",
      weight: 3,
      fillColor: "#ffffff",
      fillOpacity: 1,
    })
      .bindTooltip("Start")
      .addTo(t),
      X.circleMarker([r.latitude, r.longitude], {
        radius: 7,
        color: "#ffffff",
        weight: 3,
        fillColor: "#0f172a",
        fillOpacity: 1,
      })
        .bindTooltip("Finish")
        .addTo(t),
      n.length && t.fitBounds(n, { padding: [28, 28] }),
      setTimeout(() => t.invalidateSize(), 0);
  }
  function elevationProfileHtml(track) {
    let metric = currentUnit() !== "mile",
      points = track
        .map((point) => ({
          distance: Number(point.distanceM),
          altitude: Number(point.altitudeM),
        }))
        .filter(
          (point) =>
            Number.isFinite(point.distance) &&
            Number.isFinite(point.altitude),
        );
    if (points.length < 2)
      return '<p class="empty">Not enough elevation data to draw the profile.</p>';
    let width = 1100,
      height = 270,
      margin = { top: 20, right: 24, bottom: 46, left: 68 },
      plotWidth = width - margin.left - margin.right,
      plotHeight = height - margin.top - margin.bottom,
      distanceDivisor = metric ? 1000 : 1609.344,
      altitudeFactor = metric ? 1 : 3.28084,
      xMax = Math.max(...points.map((point) => point.distance / distanceDivisor)),
      altitudes = points.map((point) => point.altitude * altitudeFactor),
      rawMin = Math.min(...altitudes),
      rawMax = Math.max(...altitudes),
      padding = Math.max(5, (rawMax - rawMin) * 0.08),
      yMin = rawMin - padding,
      yMax = rawMax + padding,
      yRange = Math.max(1, yMax - yMin),
      x = (value) => margin.left + (value / Math.max(xMax, 0.001)) * plotWidth,
      y = (value) =>
        margin.top + ((yMax - value) / yRange) * plotHeight,
      coords = points.map((point) => ({
        x: x(point.distance / distanceDivisor),
        y: y(point.altitude * altitudeFactor),
      })),
      line = coords
        .map(
          (point, index) =>
            `${index ? "L" : "M"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`,
        )
        .join(" "),
      baseline = margin.top + plotHeight,
      area = `${line} L ${coords.at(-1).x.toFixed(2)} ${baseline} L ${coords[0].x.toFixed(2)} ${baseline} Z`,
      xTicks = Array.from({ length: 6 }, (_, index) => (xMax * index) / 5),
      yTicks = Array.from(
        { length: 5 },
        (_, index) => yMin + (yRange * index) / 4,
      );
    let hoverPoints = points.filter(
      (_, index) =>
        index === 0 ||
        index === points.length - 1 ||
        index % Math.max(1, Math.ceil(points.length / 180)) === 0,
    );
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Interactive elevation profile along the route">
      ${yTicks
        .map(
          (value) =>
            `<line class="chart-grid-line" x1="${margin.left}" x2="${width - margin.right}" y1="${y(value)}" y2="${y(value)}"></line><text class="chart-axis-label" x="${margin.left - 10}" y="${y(value) + 4}" text-anchor="end">${Math.round(value)}</text>`,
        )
        .join("")}
      ${xTicks
        .map(
          (value) =>
            `<line class="chart-grid-line" x1="${x(value)}" x2="${x(value)}" y1="${margin.top}" y2="${baseline}"></line><text class="chart-axis-label" x="${x(value)}" y="${height - 17}" text-anchor="middle">${S(value, xMax < 10 ? 1 : 0)}</text>`,
        )
        .join("")}
      <path class="elevation-fill" d="${area}"></path>
      <path class="elevation-line" d="${line}"></path>
      ${hoverPoints
        .map((point, index) => {
          let distance = point.distance / distanceDivisor,
            altitude = point.altitude * altitudeFactor,
            left =
              index === 0
                ? margin.left
                : (x(
                    hoverPoints[index - 1].distance / distanceDivisor,
                  ) +
                    x(distance)) /
                  2,
            right =
              index === hoverPoints.length - 1
                ? width - margin.right
                : (x(distance) +
                    x(
                      hoverPoints[index + 1].distance / distanceDivisor,
                    )) /
                  2;
          return `<rect class="elevation-hover-zone" x="${left.toFixed(2)}" y="${margin.top}" width="${Math.max(2, right - left).toFixed(2)}" height="${plotHeight}" data-distance="${distance}" data-altitude="${altitude}" tabindex="0" role="button" aria-label="${S(distance, 2)} ${metric ? "kilometres" : "miles"}, elevation ${Math.round(altitude)} ${metric ? "metres" : "feet"}"></rect>`;
        })
        .join("")}
      <line class="elevation-crosshair" x1="0" x2="0" y1="${margin.top}" y2="${baseline}" hidden></line>
      <circle class="elevation-marker" cx="0" cy="0" r="5" hidden></circle>
      <text class="chart-axis-label" x="${margin.left - 12}" y="${margin.top - 5}" text-anchor="start">Elevation (${metric ? "m" : "ft"})</text>
      <text class="chart-axis-label" x="${width - margin.right}" y="${height - 17}" text-anchor="end">Distance (${metric ? "km" : "mi"})</text>
    </svg><div class="elevation-tooltip" hidden></div>`;
  }
  function bindElevationProfile() {
    let chart = b("#elevationChart"),
      tooltip = chart?.querySelector(".elevation-tooltip"),
      crosshair = chart?.querySelector(".elevation-crosshair"),
      marker = chart?.querySelector(".elevation-marker");
    if (!chart || !tooltip || !crosshair || !marker) return;
    let metric = currentUnit() !== "mile";
    const show = (zone, clientX, clientY) => {
      let distance = Number(zone.dataset.distance),
      altitude = Number(zone.dataset.altitude),
        box = chart.getBoundingClientRect(),
        zoneX = Number(zone.getAttribute("x")) + Number(zone.getAttribute("width")) / 2,
        altitudeValues = [...chart.querySelectorAll(".elevation-hover-zone")].map(
          (item) => Number(item.dataset.altitude),
        ),
        minAltitude = Math.min(...altitudeValues),
        maxAltitude = Math.max(...altitudeValues),
        yPadding = Math.max(5, (maxAltitude - minAltitude) * 0.08),
        yMin = minAltitude - yPadding,
        yMax = maxAltitude + yPadding,
        plotTop = 20,
        plotHeight = 204,
        markerY =
          plotTop +
          ((yMax - altitude) / Math.max(1, yMax - yMin)) * plotHeight;
      crosshair.setAttribute("x1", zoneX);
      crosshair.setAttribute("x2", zoneX);
      marker.setAttribute("cx", zoneX);
      marker.setAttribute("cy", markerY);
      crosshair.hidden = false;
      marker.hidden = false;
      tooltip.innerHTML = `<strong>${S(distance, 2)} ${metric ? "km" : "mi"}</strong><span>Elevation <b>${Math.round(altitude)} ${metric ? "m" : "ft"}</b></span>`;
      tooltip.hidden = false;
      let tipBox = tooltip.getBoundingClientRect(),
        left = clientX - box.left + 14,
        top = clientY - box.top - tipBox.height - 12;
      tooltip.style.left = `${B(left, 8, box.width - tipBox.width - 8)}px`;
      tooltip.style.top = `${B(top, 8, box.height - tipBox.height - 8)}px`;
    };
    const hide = () => {
      tooltip.hidden = true;
      crosshair.hidden = true;
      marker.hidden = true;
    };
    chart.querySelectorAll(".elevation-hover-zone").forEach((zone) => {
      zone.addEventListener("mouseenter", (event) =>
        show(zone, event.clientX, event.clientY),
      );
      zone.addEventListener("mousemove", (event) =>
        show(zone, event.clientX, event.clientY),
      );
      zone.addEventListener("mouseleave", hide);
      zone.addEventListener("focus", () => {
        let rect = zone.getBoundingClientRect();
        show(zone, rect.left + rect.width / 2, rect.top + rect.height / 2);
      });
      zone.addEventListener("blur", hide);
    });
  }
  function Xe(e) {
    let t = e
      .map((h) => ({
        ...h,
        distanceKm: (h.startDistanceM + h.endDistanceM) / 2e3,
        actualPaceSecPerKm: h.observedPaceSecPerKm,
        adjustedPaceSecPerKm: h.flatEquivalentPaceSecPerKm,
      }))
      .filter(
        (h) =>
          Number.isFinite(h.actualPaceSecPerKm) &&
          Number.isFinite(h.adjustedPaceSecPerKm),
      );
    if (t.length < 2)
      return '<p class="empty">Not enough pace data to draw the chart.</p>';
    let n = 1100,
      i = 410,
      r = { top: 28, right: 28, bottom: 52, left: 62 },
      a = n - r.left - r.right,
      s = i - r.top - r.bottom,
      c = Math.max(...t.map((h) => h.endDistanceM)) / 1e3,
      l = t.flatMap((h) => [h.actualPaceSecPerKm, h.adjustedPaceSecPerKm]),
      o = Math.max(0, Math.floor((Math.min(...l) - 10) / 10) * 10),
      d = Math.ceil((Math.max(...l) + 10) / 10) * 10,
      u = Math.max(10, d - o),
      m = (h) => r.left + (h / c) * a,
      g = (h) => r.top + ((h - o) / u) * s,
      f = (h) => {
        let x = t.map((P, E) => {
            let F = P[h],
              D = t[Math.max(0, E - 1)][h],
              p = t[Math.min(t.length - 1, E + 1)][h];
            return E === 0
              ? F * 0.85 + p * 0.15
              : E === t.length - 1
                ? D * 0.15 + F * 0.85
                : D * 0.15 + F * 0.7 + p * 0.15;
          }),
          $ = t.map((P, E) => ({ x: m(P.distanceKm), y: g(x[E]) })),
          k = `M ${$[0].x.toFixed(2)} ${$[0].y.toFixed(2)}`;
        for (let P = 0; P < $.length - 1; P += 1) {
          let E = $[Math.max(0, P - 1)],
            F = $[P],
            D = $[P + 1],
            p = $[Math.min($.length - 1, P + 2)],
            _ = F.x + (D.x - E.x) / 6,
            V = F.y + (D.y - E.y) / 6,
            Z = D.x - (p.x - F.x) / 6,
            z = D.y - (p.y - F.y) / 6;
          k += ` C ${_.toFixed(2)} ${V.toFixed(2)}, ${Z.toFixed(2)} ${z.toFixed(2)}, ${D.x.toFixed(2)} ${D.y.toFixed(2)}`;
        }
        return k;
      },
      y = t
        .map((h) => {
          let x = m(h.startDistanceM / 1e3),
            $ = m(h.endDistanceM / 1e3),
            k = `${j[h.dominantSurface]} \xB7 ${S(h.startDistanceM / 1e3, 2)}\u2013${S(h.endDistanceM / 1e3, 2)} km`;
          return `<rect x="${x}" y="${r.top}" width="${Math.max(1, $ - x)}" height="${s}" fill="${W[h.dominantSurface]}" opacity="0.12"><title>${I(k)}</title></rect>`;
        })
        .join(""),
      C = Array.from({ length: 6 }, (h, x) => o + (u * x) / 5)
        .map(
          (h) => `<g>
    <line x1="${r.left}" y1="${g(h)}" x2="${n - r.right}" y2="${g(h)}" stroke="#dbe3ec"/>
    <text x="${r.left - 10}" y="${g(h) + 4}" text-anchor="end" fill="#64748b" font-size="12">${K(h).replace(" /km", "")}</text>
  </g>`,
        )
        .join(""),
      w = c <= 10 ? 1 : Math.ceil(c / 10),
      M = [];
    for (let h = 0; h <= c; h += w)
      M.push(`<g>
      <line x1="${m(h)}" y1="${r.top}" x2="${m(h)}" y2="${i - r.bottom}" stroke="#e8edf3"/>
      <text x="${m(h)}" y="${i - 22}" text-anchor="middle" fill="#64748b" font-size="12">${h}</text>
    </g>`);
    let A = t
      .map((h) => {
        let x = m(h.startDistanceM / 1e3),
          $ = m(h.endDistanceM / 1e3),
          k = `${S(h.startDistanceM / 1e3, 2)} to ${S(h.endDistanceM / 1e3, 2)} km, ${j[h.dominantSurface]}, actual ${K(h.actualPaceSecPerKm)}, terrain-adjusted ${K(h.adjustedPaceSecPerKm)}`;
        return `<rect class="pace-hover-zone" data-chunk-id="${h.chunkId}" x="${x}" y="${r.top}" width="${Math.max(2, $ - x)}" height="${s}" tabindex="0" role="button" aria-label="${I(k)}"></rect>`;
      })
      .join("");
    return `<svg viewBox="0 0 ${n} ${i}" role="img" aria-label="Actual and terrain-adjusted pace by distance">
    <rect width="${n}" height="${i}" rx="16" fill="#fbfdff"/>
    ${y}
    ${C}
    ${M.join("")}
    <path class="pace-line" d="${f("actualPaceSecPerKm")}" fill="none" stroke="#2563eb" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
    <path class="pace-line" d="${f("adjustedPaceSecPerKm")}" fill="none" stroke="#f97316" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${A}
    <text x="${r.left + a / 2}" y="${i - 3}" text-anchor="middle" fill="#475569" font-size="13" font-weight="700">Distance (km)</text>
    <text x="17" y="${r.top + s / 2}" transform="rotate(-90 17 ${r.top + s / 2})" text-anchor="middle" fill="#475569" font-size="13" font-weight="700">Pace (min/km)</text>
  </svg>
  <div class="pace-tooltip" hidden></div>`;
  }
  function Ge(e) {
    let t = b("#paceChart"),
      n = t.querySelector(".pace-tooltip"),
      i = new Map(e.map((s) => [String(s.chunkId), s])),
      routeMode = e.some((s) => s.predictionMode === "route"),
      labelA = routeMode ? "Reference flat pace" : "Actual pace",
      labelB = routeMode ? "Predicted route pace" : "Terrain-adjusted pace",
      r = (s, c, l) => {
        let o = i.get(s.dataset.chunkId);
        if (!o) return;
        t
          .querySelectorAll(".pace-hover-zone.is-active")
          .forEach((f) => f.classList.remove("is-active")),
          s.classList.add("is-active"),
          (n.innerHTML = `
      <strong>${S(o.startDistanceM / 1e3, 2)}–${S(o.endDistanceM / 1e3, 2)} km</strong>
      <span>${labelA} <b>${K(routeMode ? o.referenceFlatPaceSecPerKm : o.observedPaceSecPerKm)}</b></span>
      <span>${labelB} <b>${K(routeMode ? o.predictedPaceSecPerKm : o.flatEquivalentPaceSecPerKm)}</b></span>
      <span><i style="background:${W[o.dominantSurface]}"></i>${I(j[o.dominantSurface])}</span>`),
          (n.hidden = !1);
        let d = t.getBoundingClientRect(),
          u = n.getBoundingClientRect(),
          m = c - d.left + 14,
          g = l - d.top + 14;
        (n.style.left = `${B(m, 8, d.width - u.width - 8)}px`),
          (n.style.top = `${B(g, 8, d.height - u.height - 8)}px`);
      },
      a = (s) => {
        s.classList.remove("is-active"), (n.hidden = !0);
      };
    t.querySelectorAll(".pace-hover-zone").forEach((s) => {
      s.addEventListener("mouseenter", (c) => r(s, c.clientX, c.clientY)),
        s.addEventListener("mousemove", (c) => r(s, c.clientX, c.clientY)),
        s.addEventListener("mouseleave", () => a(s)),
        s.addEventListener("focus", () => {
          let c = s.getBoundingClientRect();
          r(s, c.left + c.width / 2, c.top + c.height / 2);
        }),
        s.addEventListener("blur", () => a(s));
    });
  }
  function confidenceInfo(e) {
    let t = e.meanOsmConfidence ?? 0,
      n = e.pctLowConfidence ?? 0,
      i = e.pctSteep ?? 0,
      r = e.pctSparseSurface ?? 0,
      a = "High",
      s = "confidence-high",
      c = [];
    if (t < 0.55 || n > 30 || i > 25 || r > 15) {
      a = "Low";
      s = "confidence-low";
    } else if (t < 0.78 || n > 12 || i > 10 || r > 5) {
      a = "Medium";
      s = "confidence-medium";
    }
    t < 0.7 && c.push("lower map-matching confidence");
    n > 10 && c.push("some low-confidence terrain sections");
    i > 10 && c.push("steep gradients");
    r > 5 && c.push("limited-data surfaces");
    return { label: a, css: s, reasons: c };
  }
  function difficultyScore(e) {
    let t = e.routeModifier ?? 1,
      i = e.pctSteep ?? 0,
      r = e.pctSparseSurface ?? 0;
    return B(
      Math.round(45 + (t - 1) * 210 + i * 0.35 + r * 0.25),
      1,
      100,
    );
  }
  function Ve(e) {
    let c = confidenceInfo(e),
      score = e.difficultyScore ?? difficultyScore(e),
      t =
        e.mode === "route"
          ? [
              ["Distance", Dl(e.totalDistanceM)],
              ["Predicted time", ae(e.predictedTimeS)],
              ["Predicted pace", K(e.predictedPaceSecPerKm)],
              ["Route modifier", `${S(e.routeModifier, 3)}×`],
              ["Difficulty", `${score}/100`],
              ["Confidence", c.label],
            ]
          : [
              ["Distance", Dl(e.totalDistanceM)],
              ["Actual pace", K(e.observedPaceSecPerKm)],
              ["Terrain-adjusted pace", K(e.flatEquivalentPaceSecPerKm)],
              ["Terrain cost", durationCostLabel(e.totalTerrainCostS || 0)],
              ["Difficulty", `${score}/100`],
              ["Confidence", c.label],
            ];
    return t
      .map(
        ([n, i]) =>
          `<article class="metric"><span>${I(n)}</span><strong>${I(i)}</strong></article>`,
      )
      .join("");
  }
  function We(e) {
    let t = Object.values(e.surfaceDistance).reduce((n, i) => n + i, 0);
    return q
      .filter((n) => e.surfaceDistance[n] > 0)
      .map((n) => {
        let i = t > 0 ? (100 * e.surfaceDistance[n]) / t : 0;
        return `<span class="legend-item"><i style="background:${Q[n]}"></i>${j[n]} ${i.toFixed(1)}%</span>`;
      })
      .join("");
  }
  function ee(gradePct, surface, mode) {
    const surfaceMix = Object.fromEntries(
      q.map((key) => [key, key === surface ? 1 : 0]),
    );
    return (
      V3.predict(
        300,
        gradePct,
        { dominantSurface: surface, surfaceMix },
        mode,
        gradePct > 0 ? 1200 : 0,
      ).predictedPaceSecPerKm - 300
    );
  }
  function Ye(e, t, n) {
    let a = { top: 24, right: 24, bottom: 62, left: 78 },
      s = 1050 - a.left - a.right,
      c = 540 - a.top - a.bottom,
      l = -15,
      o = 15,
      d = Array.from({ length: 121 }, (p, _) => l + _ * 0.25),
      u = [
        {
          key: "baseline",
          label: "Smooth tarmac",
          color: "#111827",
          dash: "9 7",
          surface: "tarmac",
          technicality: t,
        },
        {
          key: "selected",
          label: `${j[e]} \xB7 ${n}`,
          color: W[e],
          dash: null,
          surface: e,
          technicality: t,
        },
      ].map((p) => ({
        ...p,
        values: d.map((_) => ({
          grade: _,
          changeSecPerKm: ee(_, p.surface, p.technicality),
        })),
      })),
      m = u.flatMap((p) => p.values.map((_) => _.changeSecPerKm)),
      g = Math.min(...m),
      f = Math.max(...m),
      y = (f - g) / 7,
      v = 10 ** Math.floor(Math.log10(y)),
      C = y / v,
      w = (C <= 1.5 ? 1 : C <= 3 ? 2 : C <= 7.5 ? 5 : 10) * v,
      M = Math.floor(g / w) * w,
      A = Math.ceil(f / w) * w,
      h = A - M,
      x = (p) => a.left + ((p - l) / (o - l)) * s,
      $ = (p) => a.top + ((A - p) / h) * c,
      k = (p) =>
        p
          .map(
            (_, V) =>
              `${V ? "L" : "M"} ${x(_.grade).toFixed(2)} ${$(_.changeSecPerKm).toFixed(2)}`,
          )
          .join(" "),
      P = [];
    for (let p = M; p <= A + w / 2; p += w)
      P.push(`<g>
      <line x1="${a.left}" y1="${$(p)}" x2="${1050 - a.right}" y2="${$(p)}" stroke="${p === 0 ? "#64748b" : "#e2e8f0"}" stroke-width="${p === 0 ? 1.5 : 1}"/>
      <text x="${a.left - 12}" y="${$(p) + 4}" text-anchor="end" fill="#64748b" font-size="13">${p > 0 ? "+" : ""}${Math.round(p)}</text>
    </g>`);
    let E = [];
    for (let p = l; p <= o; p += 5)
      E.push(`<g>
      <line x1="${x(p)}" y1="${a.top}" x2="${x(p)}" y2="${540 - a.bottom}" stroke="${p === 0 ? "#94a3b8" : "#edf1f5"}"/>
      <text x="${x(p)}" y="510" text-anchor="middle" fill="#64748b" font-size="13">${p > 0 ? "+" : ""}${p}%</text>
    </g>`);
    let F = [...u]
        .reverse()
        .map(
          (p) =>
            `<path d="${k(p.values)}" fill="none" stroke="${p.color}" stroke-width="${p.key === "baseline" ? 3 : 4}" ${p.dash ? `stroke-dasharray="${p.dash}"` : ""} stroke-linecap="round" stroke-linejoin="round"><title>${I(p.label)}</title></path>`,
        )
        .join(""),
      D = u
        .map(
          (p) =>
            `<span><i style="background:${p.color}" class="${p.key === "baseline" ? "baseline-line" : ""}"></i>${I(p.label)}</span>`,
        )
        .join("");
    return `<svg viewBox="0 0 1050 540" role="img" aria-label="Modelled pace change by gradient and terrain" data-min-change="${M}" data-max-change="${A}">
    <rect width="1050" height="540" rx="16" fill="#fbfdff"/>
    ${P.join("")}
    ${E.join("")}
    ${F}
    <line class="model-hover-line" x1="0" y1="${a.top}" x2="0" y2="${540 - a.bottom}" visibility="hidden"/>
    <circle class="model-hover-dot model-hover-baseline" cx="0" cy="0" r="8" fill="#111827" stroke="#fff" stroke-width="3" visibility="hidden"/>
    <circle class="model-hover-dot model-hover-selected" cx="0" cy="0" r="6" fill="${W[e]}" stroke="#fff" stroke-width="3" visibility="hidden"/>
    <rect class="model-hover-target" x="${a.left}" y="${a.top}" width="${s}" height="${c}" fill="transparent"/>
    <text x="${a.left + s / 2}" y="535" text-anchor="middle" fill="#334155" font-size="14" font-weight="700">Gradient</text>
    <text x="19" y="${a.top + c / 2}" transform="rotate(-90 19 ${a.top + c / 2})" text-anchor="middle" fill="#334155" font-size="14" font-weight="700">Pace change vs baseline (s/km)</text>
  </svg>
  <div class="model-legend">${D}</div>
  <div class="model-tooltip" hidden></div>`;
  }
  function Je(e, t, n) {
    let i = b("#modelChart"),
      r = i.querySelector("svg"),
      a = r.querySelector(".model-hover-target"),
      s = r.querySelector(".model-hover-line"),
      c = r.querySelector(".model-hover-baseline"),
      l = r.querySelector(".model-hover-selected"),
      o = i.querySelector(".model-tooltip"),
      d = 1050,
      u = 540,
      m = { top: 24, right: 24, bottom: 62, left: 78 },
      g = d - m.left - m.right,
      f = u - m.top - m.bottom,
      y = Number(r.dataset.minChange),
      v = Number(r.dataset.maxChange),
      C = v - y,
      w = (h) => m.top + ((v - h) / C) * f,
      M = (h) => {
        let x = r.getBoundingClientRect(),
          $ = i.getBoundingClientRect(),
          k = B(((h.clientX - x.left) / x.width) * d, m.left, d - m.right),
          P = -15 + ((k - m.left) / g) * 30,
          E = ee(P, "tarmac", t),
          F = ee(P, e, t),
          D = F - E,
          p =
            Math.abs(D) < 0.05
              ? "No difference"
              : `${D > 0 ? "+" : ""}${D.toFixed(1)} s/km ${D > 0 ? "slower" : "faster"}`;
        s.setAttribute("x1", k),
          s.setAttribute("x2", k),
          c.setAttribute("cx", k),
          c.setAttribute("cy", w(E)),
          l.setAttribute("cx", k),
          l.setAttribute("cy", w(F)),
          [s, c, l].forEach((z) => z.setAttribute("visibility", "visible")),
          (o.innerHTML = `
      <strong>${P >= 0 ? "+" : ""}${P.toFixed(1)}% gradient</strong>
      <span><i style="background:#111827"></i>Smooth tarmac <b>${E >= 0 ? "+" : ""}${E.toFixed(1)} s/km</b></span>
      <span><i style="background:${W[e]}"></i>${I(j[e])} \xB7 ${I(n)} <b>${F >= 0 ? "+" : ""}${F.toFixed(1)} s/km</b></span>
      <span class="model-difference">Difference from tarmac <b>${p}</b></span>`),
          (o.hidden = !1);
        let _ = o.getBoundingClientRect(),
          V = h.clientX - $.left + 16,
          Z = h.clientY - $.top + 16;
        (o.style.left = `${B(V, 8, $.width - _.width - 8)}px`),
          (o.style.top = `${B(Z, 8, $.height - _.height - 8)}px`);
      },
      A = () => {
        [s, c, l].forEach((h) => h.setAttribute("visibility", "hidden")),
          (o.hidden = !0);
      };
    a.addEventListener("pointerenter", M),
      a.addEventListener("pointermove", M),
      a.addEventListener("pointerleave", A);
  }
  function Ze(e) {
    let t = e.some((n) => n.predictionMode === "route"),
      n = t
        ? [
            "Chunk",
            "Distance",
            "Grade",
            "Surface",
            "Tech.",
            "Reference flat pace",
            "Terrain effect",
            "Predicted pace",
            "Map confidence",
          ]
        : [
            "Chunk",
            "Distance",
            "Grade",
            "Surface",
            "Tech.",
            "Actual pace",
            "Terrain effect",
            "Adjusted pace",
            "Map confidence",
          ];
    return `<table><thead><tr>${n.map((i) => `<th>${I(i)}</th>`).join("")}</tr></thead><tbody>${e.map((i) => `<tr><td>${i.chunkId}</td><td>${Dr(i.startDistanceM, i.endDistanceM)}</td><td>${S(i.gradePct, 1)}%</td><td>${I(j[i.dominantSurface])}</td><td>${S(i.technicality, 2)}</td><td>${K(t ? i.referenceFlatPaceSecPerKm : i.observedPaceSecPerKm)}</td><td>${Peff(i.terrainPenaltySecPerKm)}</td><td>${K(t ? i.predictedPaceSecPerKm : i.flatEquivalentPaceSecPerKm)}</td><td>${Math.round(i.osmConfidence * 100)}%</td></tr>`).join("")}</tbody></table>`;
  }
  function ze(e) {
    return e.length
      ? `<table><thead><tr><th>Lap</th><th>FIT distance</th><th>Model coverage</th><th>Observed time</th><th>Observed pace</th><th>Flat time</th><th>Flat pace</th><th>Terrain cost</th><th>Surface</th><th>Grade</th><th>Tech.</th></tr></thead><tbody>${e.map((n) => `<tr><td>${n.lapNumber}</td><td>${Dl(n.distanceM)}</td><td>${S(n.distanceMatchPct, 1)}%</td><td>${ae(n.observedTimeS)}</td><td>${K(n.observedPaceSecPerKm)}</td><td>${ae(n.equivalentFlatTimeS)}</td><td>${K(n.equivalentFlatPaceSecPerKm)}</td><td>${n.terrainCostS >= 0 ? "+" : ""}${Math.round(n.terrainCostS)} s</td><td>${j[n.dominantSurface]}</td><td>${S(n.meanGradePct, 1)}%</td><td>${S(n.meanTechnicality, 2)}</td></tr>`).join("")}</tbody></table>`
      : '<p class="empty">No FIT lap or interval messages were found.</p>';
  }
  function routeSplitRows(chunks) {
    let total = Math.max(...chunks.map((e) => e.endDistanceM)),
      step = 1000,
      rows = [];
    for (let s = 0; s < total; s += step) {
      let e = Math.min(s + step, total),
        parts = [];
      for (let c of chunks) {
        let o = Math.min(e, c.endDistanceM) - Math.max(s, c.startDistanceM);
        o > 0 && parts.push({ chunk: c, overlapM: o });
      }
      let d = parts.reduce((a, p) => a + p.overlapM, 0);
      if (d <= 0) continue;
      let w = (f) =>
          parts.reduce((a, p) => a + (p.chunk[f] || 0) * p.overlapM, 0) / d,
        time = parts.reduce(
          (a, p) =>
            a +
            ((p.chunk.predictedPaceSecPerKm ||
              p.chunk.flatEquivalentPaceSecPerKm ||
              0) *
              p.overlapM) /
              1000,
          0,
        ),
        surf = Object.fromEntries(q.map((k) => [k, 0]));
      for (let p of parts) surf[p.chunk.dominantSurface] += p.overlapM;
      let dom = q.reduce((a, p) => (surf[p] > surf[a] ? p : a), q[0]);
      rows.push({
        split: rows.length + 1,
        startM: s,
        endM: e,
        distanceM: d,
        predictedTimeS: time,
        predictedPaceSecPerKm: time / (d / 1000),
        gradePct: w("gradePct"),
        technicality: w("technicality"),
        terrainPenaltySecPerKm: w("terrainPenaltySecPerKm"),
        gradeCostSecPerKm: w("gradeCostSecPerKm"),
        surfaceCostSecPerKm: w("surfaceCostSecPerKm"),
        technicalityCostSecPerKm: w("technicalityCostSecPerKm"),
        dominantSurface: dom,
        osmConfidence: w("osmConfidence"),
      });
    }
    return rows;
  }
  function routeSplitTable(chunks) {
    let rows = routeSplitRows(chunks);
    return rows.length
      ? `<table><thead><tr><th>Split</th><th>Distance</th><th>Predicted time</th><th>Predicted pace</th><th>Terrain effect</th><th>Grade</th><th>Surface</th><th>Tech.</th><th>Map confidence</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.split}</td><td>${Dr(r.startM, r.endM)}</td><td>${ae(r.predictedTimeS)}</td><td>${K(r.predictedPaceSecPerKm)}</td><td>${Peff(r.terrainPenaltySecPerKm)}</td><td>${S(r.gradePct, 1)}%</td><td>${I(j[r.dominantSurface])}</td><td>${S(r.technicality, 2)}</td><td>${Math.round(r.osmConfidence * 100)}%</td></tr>`).join("")}</tbody></table>`
      : '<p class="empty">No split data available.</p>';
  }
  function routePredictionHtml(e) {
    let s = e.summary,
      c = confidenceInfo(s),
      surfTotal = Object.values(s.surfaceDistance || {}).reduce(
        (a, b) => a + b,
        0,
      ),
      dom = q.reduce(
        (a, p) =>
          (s.surfaceDistance?.[p] || 0) > (s.surfaceDistance?.[a] || 0) ? p : a,
        q[0],
      );
    return `<div class="route-prediction-grid"><div><span>Predicted time</span><strong>${ae(s.predictedTimeS)}</strong></div><div><span>Predicted average pace</span><strong>${K(s.predictedPaceSecPerKm)}</strong></div><div><span>Downhill mode</span><strong>${I(e.descentMode || V3.defaultMode)}</strong></div><div><span>Estimated slowdown vs flat</span><strong>${s.estimatedSlowdownS >= 0 ? "+" : "−"}${ae(Math.abs(s.estimatedSlowdownS || 0))}</strong></div><div><span>Total ascent/descent</span><strong>${Math.round(s.totalAscentM || 0)} m / ${Math.round(s.totalDescentM || 0)} m</strong></div><div><span>Dominant surface</span><strong>${I(j[dom])} ${surfTotal ? `(${S((100 * (s.surfaceDistance[dom] || 0)) / surfTotal, 1)}%)` : ""}</strong></div><div><span>Difficulty score</span><strong>${s.difficultyScore ?? difficultyScore(s)}/100</strong></div><div><span>Route modifier</span><strong>${S(s.routeModifier, 3)}×</strong></div><div><span>Confidence</span><strong><span class="confidence-badge ${c.css}">${c.label}</span></strong></div></div>`;
  }
  function Qe(e) {
    let routeMode = e.summary?.mode === "route";
    b("#results").hidden = !1;
    b("#metrics").innerHTML = Ve(e.summary);
    b("#surfaceLegend").innerHTML = We(e.summary);
    let costBox = b("#terrainCostBreakdown");
    costBox && (costBox.innerHTML = terrainCostBreakdownHtml(e));
    let title = b("#paceSectionTitle"),
      l1 = b("#paceLegendPrimary"),
      l2 = b("#paceLegendSecondary"),
      note = b("#paceNote"),
      lapSec = b("#lapSection"),
      splitSec = b("#routeSplitSection"),
      predPanel = b("#routePredictionPanel");
    if (title)
      title.textContent = routeMode
        ? "Reference flat pace vs predicted route pace"
        : "Actual vs terrain-adjusted pace";
    if (l1) l1.textContent = routeMode ? "Reference flat pace" : "Actual pace";
    if (l2)
      l2.textContent = routeMode
        ? "Predicted route pace"
        : "Terrain-adjusted pace";
    if (note)
      note.textContent = routeMode
        ? "Predicted pace is estimated from the GPX route, target flat-road pace, gradient, supported surface and the selected downhill mode. Shoes and technicality are recorded but do not alter v5.1."
        : "Pace is shown in your selected units. Terrain-adjusted pace estimates the equivalent effort on flat ground.";
    if (lapSec) lapSec.hidden = routeMode;
    if (splitSec) {
      splitSec.hidden = !routeMode;
      b("#routeSplitTable").innerHTML = routeMode
        ? routeSplitTable(e.chunks)
        : "";
    }
    if (predPanel) {
      predPanel.hidden = !routeMode;
      b("#routePredictionDetails").innerHTML = routeMode
        ? routePredictionHtml(e)
        : "";
    }
    b("#paceChart").innerHTML = Xe(e.chunks);
    b("#elevationChart").innerHTML = elevationProfileHtml(e.track);
    bindElevationProfile();
    Ge(e.chunks);
    b("#chunkTable").innerHTML = Ze(e.chunks);
    b("#lapTable").innerHTML = ze(e.laps);
    let ci = confidenceInfo(e.summary);
    b("#details").innerHTML = routeMode
      ? `<dl><div><dt>Analysed distance</dt><dd>${Dl(e.summary.modelDistanceM)}</dd></div><div><dt>Target flat pace</dt><dd>${K(e.summary.referenceFlatPaceSecPerKm)}</dd></div><div><dt>Downhill mode</dt><dd>${I(e.descentMode || V3.defaultMode)}</dd></div><div><dt>Route modifier</dt><dd>${S(e.summary.routeModifier, 3)}×</dd></div><div><dt>Terrain confidence</dt><dd><span class="confidence-badge ${ci.css}">${ci.label}</span> ${Math.round(e.summary.meanOsmConfidence * 100)}%</dd></div><div><dt>Terrain cost</dt><dd>${durationCostLabel(e.summary.totalTerrainCostS || 0)}</dd></div></dl>`
      : `<dl><div><dt>Analysed distance</dt><dd>${Dl(e.summary.modelDistanceM)}</dd></div><div><dt>Average gradient</dt><dd>${S(e.summary.meanGradePct, 2)}%</dd></div><div><dt>Ascent / descent</dt><dd>${Math.round(e.summary.totalAscentM || 0)} m / ${Math.round(e.summary.totalDescentM || 0)} m</dd></div><div><dt>Terrain confidence</dt><dd><span class="confidence-badge ${ci.css}">${ci.label}</span> ${Math.round(e.summary.meanOsmConfidence * 100)}%</dd></div></dl>`;
    let t = [...e.warnings];
    ci.reasons.length &&
      t.push(
        `Confidence is ${ci.label.toLowerCase()} because of ${ci.reasons.join(", ")}.`,
      );
    let n = t.length
      ? t.map((i) => `<li>${I(i)}</li>`).join("")
      : "<li>No data quality issues found.</li>";
    b("#warnings").innerHTML = n;
    ["#downloadButton", "#downloadCsvButton", "#downloadReportButton"].forEach(
      (i) => {
        let r = b(i);
        r && (r.disabled = !1);
      },
    );
    requestAnimationFrame(() => Ue(e));
    window.dispatchEvent(
      new CustomEvent("tpl:analysis-complete", {
        detail: { mode: e.summary?.mode || null },
      }),
    );
  }
  function et(e) {
    return {
      generatedAt: new Date().toISOString(),
      fileName: e.fileName,
      modelVersion: V3.modelVersion,
      modelStatus: V3.status,
      packageVersion: APP_VERSION,
      shoeType: e.shoeType,
      shoeEffectApplied: false,
      technicalityEffectApplied: false,
      descentMode: e.descentMode || "Typical",
      displayUnit: currentUnit(),
      summary: e.summary,
      osm: e.osm,
      warnings: e.warnings,
      chunks: e.chunks.map((t) => ({
        chunkId: t.chunkId,
        startDistanceM: t.startDistanceM,
        endDistanceM: t.endDistanceM,
        distanceM: t.distanceM,
        gradePct: t.gradePct,
        dominantSurface: t.dominantSurface,
        surfaceMix: t.surfaceMix,
        technicality: t.technicality,
        osmConfidence: t.osmConfidence,
        observedPaceSecPerKm: t.observedPaceSecPerKm,
        terrainPenaltySecPerKm: t.terrainPenaltySecPerKm,
        gradeCostSecPerKm: t.gradeCostSecPerKm,
        surfaceCostSecPerKm: t.surfaceCostSecPerKm,
        technicalityCostSecPerKm: t.technicalityCostSecPerKm,
        flatEquivalentPaceSecPerKm: t.flatEquivalentPaceSecPerKm,
        predictedPaceSecPerKm: t.predictedPaceSecPerKm,
        referenceFlatPaceSecPerKm: t.referenceFlatPaceSecPerKm,
        predictionWasFloorLimited: t.predictionWasFloorLimited || false,
        positiveClimbDistanceM: t.positiveClimbDistanceM,
        modelGradePct: t.modelGradePct,
        gradeWasClamped: t.gradeWasClamped || false,
        longClimbExtrapolation: t.longClimbExtrapolation || false,
        surfaceFactor: t.surfaceFactor,
        descentMode: t.descentMode,
      })),
      routeSplits: e.summary?.mode === "route" ? routeSplitRows(e.chunks) : [],
      laps: e.laps,
    };
  }
  async function tt() {
    let e = b("#fitFile").files[0];
    if (!e) {
      O("Select a FIT file first.", null, "error");
      return;
    }
    if (!X) {
      O(
        "The mapping library could not load. Check your internet connection and try again.",
        null,
        "error",
      );
      return;
    }
    let t = b("#shoeType").value,
      n = fe,
      i = he;
    (N.abortController = new AbortController()),
      oe(!0),
      (b("#results").hidden = !0),
      [
        "#downloadButton",
        "#downloadCsvButton",
        "#downloadReportButton",
      ].forEach((x) => {
        let y = b(x);
        y && (y.disabled = !0);
      });
    try {
      O("Reading and decoding FIT file\u2026", 5);
      const fitBytes = await SharedProcessor.fileToBytes(e);
      const r = await SharedProcessor.parseFitActivityBytes(fitBytes);
      await ie(), O("Normalising route records\u2026", 15);
      const normalised = SharedProcessor.normaliseRouteRecordsWithReport(r.records);
      let a = normalised.route,
        s = SharedProcessor.buildDistanceChunks(a, T.chunkDistanceM);
      if (!s.length)
        throw new Error(
          "No valid 100 m chunks remained after grade and pace filtering.",
        );
      N.spatialWarnings = [];
      if (normalised.report.invalidCoordinateCount) {
        const count = normalised.report.invalidCoordinateCount;
        N.spatialWarnings.push(
          `Removed ${count} record${count === 1 ? "" : "s"} with invalid coordinates.`,
        );
      }
      if (normalised.report.nullIslandCount) {
        const count = normalised.report.nullIslandCount;
        N.spatialWarnings.push(
          `Removed ${count} impossible 0° latitude/0° longitude record${count === 1 ? "" : "s"}.`,
        );
      }
      if (normalised.report.isolatedCoordinateCount) {
        const count = normalised.report.isolatedCoordinateCount;
        N.spatialWarnings.push(
          `Removed ${count} isolated GPS point${count === 1 ? "" : "s"} that jumped several kilometres away from the surrounding route.`,
        );
      }
      let c = [...N.spatialWarnings];
      r.records.filter((f) => Number.isFinite(f.altitudeM)).length < 2 &&
        c.push("The FIT file contains insufficient elevation data.");
      let o = { ways: [], warnings: [], windowCount: 0, cacheHits: 0 };
      location.protocol === "file:"
        ? c.push(
            `Automatic terrain lookup is unavailable when this page is opened directly from a file. ${j[n]} terrain was used instead.`,
          )
        : (O("Looking up the route terrain\u2026", 25),
          await (async () => {
            try {
              const terrain = await SharedProcessor.loadStaticTerrainWays(
                a,
                SharedProcessor.createBrowserTerrainSource(new URL("./", location.href)),
              );
              o = {
                ways: terrain.ways,
                warnings: [],
                windowCount: terrain.selectedTiles.length,
                cacheHits: 0,
                endpointsUsed: ["static terrain tiles"],
                source: "shared_static",
              };
              O("Matching terrain to your route\u2026", 70);
              s = SharedProcessor.matchTerrainToChunks(s, a, terrain.ways, n);
            } catch (error) {
              if (!["terrain_unavailable", "terrain_tile_load_failed", "terrain_inference_empty"].includes(error?.code)) {
                throw error;
              }
              o = await Le(a, i, N.abortController.signal, (f, y) => {
                let C = 25 + (40 * f) / y;
                O(`Looking up terrain ${f} of ${y}\u2026`, C);
              });
              c.push(...o.warnings);
              if (!o.ways.length) {
                c.push(
                  `Map terrain data was unavailable, so ${j[n].toLowerCase()} terrain was used.`,
                );
              }
              O("Matching terrain to your route\u2026", 70);
              s = Re(s, a, o.ways, n);
            }
          })()),
        location.protocol === "file:" && (s = Re(s, a, o.ways, n)),
        await ie(),
        O("Calculating terrain-adjusted pace\u2026", 82),
        (s = qe(s));
      let d = Be(r.laps, s),
        u = He(a, s),
        m = s
          .filter((f) => f.osmConfidence < 0.35)
          .reduce((f, y) => f + y.distanceM, 0);
      m > 0 &&
        c.push(
          `Terrain could not be identified confidently for ${S(m / 1e3, 2)} km.`,
        ),
        s
          .filter((f) => ["mud", "sand"].includes(f.dominantSurface))
          .reduce((f, y) => f + y.distanceM, 0) > 0 &&
          c.push(
            "Mud and sand have very limited representation in the model training data.",
          ),
        s.some((f) => f.osmSource === "adjacent") &&
          c.push(
            "Some chunks inherited terrain from an adjacent matched chunk.",
          ),
        s.some((chunk) => chunk.gradeWasClamped) &&
          c.push(
            "Some gradients were outside the validated −15% to +15% range and were evaluated at the nearest supported boundary.",
          ),
        s.some((chunk) => chunk.longClimbExtrapolation) &&
          c.push(
            "At least one continuous climb exceeded 2.4 km. The uphill adjustment is extrapolated beyond the strongest validation support.",
          ),
        s.some((chunk) => chunk.flatPaceBoundary) &&
          c.push(
            "Some chunk-level flat-equivalent paces reached the validated 3:00–10:00/km ability boundary.",
          ),
        (N.result = {
          fileName: e.name,
          shoeType: t,
          descentMode: "Typical",
          track: a,
          chunks: s,
          laps: d,
          summary: u,
          warnings: [...new Set(c)],
          osm: {
            endpoint: i,
            wayCount: o.ways.length,
            windowCount: o.windowCount,
            cacheHits: o.cacheHits,
            endpointsUsed: o.endpointsUsed || [],
          },
        }),
        O("Analysis complete.", 100, "success"),
        Qe(N.result);
    } catch (r) {
      r.name === "AbortError"
        ? O("Analysis cancelled.", null, "error")
        : (console.error(r), O(r.message || "Analysis failed.", null, "error"));
    } finally {
      oe(!1), (N.abortController = null);
    }
  }
  function rt(e) {
    let t = new DOMParser().parseFromString(e, "application/xml");
    if (t.querySelector("parsererror"))
      throw new Error("The GPX file could not be parsed.");
    let n = [...t.querySelectorAll("trkpt,rtept")];
    if (!n.length)
      throw new Error("The GPX file contains no track or route points.");
    return n.map((i, r) => {
      let a = i.querySelector("ele"),
        s = i.querySelector("time");
      return {
        sourceIndex: r,
        latitude: R(i.getAttribute("lat")),
        longitude: R(i.getAttribute("lon")),
        altitudeM: a ? R(a.textContent) : null,
        timestamp: s ? ge(s.textContent) : null,
        rawDistanceM: null,
        heartRate: null,
        powerW: null,
        cadence: null,
        temperatureC: null,
        rawSpeedMS: null,
      };
    });
  }
  async function st(e) {
    let t = await e.text();
    return rt(t);
  }
  function lt(e, t = 100) {
    let n = e.at(-1).distanceM,
      i = [],
      r = Math.ceil(n / t);
    for (let a = 0; a < r; a += 1) {
      let s = a * t,
        c = Math.min((a + 1) * t, n),
        l = c - s;
      if (l < t * 0.5) continue;
      let o = e.filter((M) => M.distanceM >= s && M.distanceM <= c);
      if (!o.length) continue;
      let d = H(e, s, "timestamp"),
        u = H(e, c, "timestamp"),
        m = o.map((M) => M.altitudeM).filter(Number.isFinite),
        g = H(e, s, "altitudeM"),
        f = H(e, c, "altitudeM"),
        y =
          Number.isFinite(g) && Number.isFinite(f) ? (100 * (f - g)) / l : null,
        v = Math.max(1, Math.floor(o.length / 5)),
        C = o.filter((M, A) => A % v === 0);
      C.at(-1) !== o.at(-1) && C.push(o.at(-1));
      i.push({
        chunkId: a,
        points: o,
        samples: C,
        startDistanceM: s,
        endDistanceM: c,
        distanceM: l,
        startTime: d,
        endTime: u,
        durationS: null,
        meanSpeedMS: null,
        observedPaceSecPerKm: null,
        meanHeartRate: null,
        meanPowerW: null,
        meanCadence: null,
        meanTemperatureC: null,
        meanAltitudeM: U(m),
        startAltitudeM: g,
        endAltitudeM: f,
        gradePct: y,
      });
    }
    return i.filter((a) => Number.isFinite(a.gradePct));
  }
  function ot(e, t, mode) {
    return V3.annotateClimbContext(e).map((chunk) => {
      const prediction = V3.predict(
        t,
        chunk.gradePct,
        chunk,
        mode,
        chunk.positiveClimbDistanceM,
      );
      const terrainPenalty = prediction.predictedPaceSecPerKm - t;
      return {
        ...chunk,
        relativePower: null,
        deltaVsFlat: -terrainPenalty,
        terrainPenaltySecPerKm: terrainPenalty,
        completedRunPenaltySecPerKm: terrainPenalty,
        referenceFlatPaceSecPerKm: t,
        predictedPaceSecPerKm: prediction.predictedPaceSecPerKm,
        predictedChunkTimeS:
          (prediction.predictedPaceSecPerKm * chunk.distanceM) / 1e3,
        routeModifier: prediction.totalMultiplier,
        observedPaceSecPerKm: t,
        flatEquivalentPaceSecPerKm: prediction.predictedPaceSecPerKm,
        predictionMode: "route",
        predictionWasFloorLimited: false,
        paceFloorSecPerKm: null,
        gradeCostSecPerKm: prediction.gradeCostSecPerKm,
        surfaceCostSecPerKm: prediction.surfaceCostSecPerKm,
        technicalityCostSecPerKm: 0,
        descentMode: mode,
        modelGradePct: prediction.gradePct,
        gradeWasClamped: prediction.gradeClamped,
        flatPaceWasClamped: prediction.paceClamped,
        downhillControlBinding: prediction.downhillControlBinding,
        longClimbExtrapolation: prediction.longClimb,
        surfaceFactor: prediction.surfaceFactor,
        shoeEffectApplied: false,
        technicalityEffectApplied: false,
      };
    });
  }
  function it(e, t, n) {
    let i = t.reduce((o, d) => o + d.distanceM, 0),
      r = t.reduce((o, d) => o + d.predictedChunkTimeS, 0),
      a = i > 0 ? r / (i / 1e3) : null,
      s = Object.fromEntries(q.map((o) => [o, 0]));
    for (let o of t) s[o.dominantSurface] += o.distanceM;
    let c =
        i > 0
          ? (100 *
              t
                .filter((o) => o.osmConfidence < 0.35)
                .reduce((o, d) => o + d.distanceM, 0)) /
            i
          : 0,
      l =
        i > 0
          ? (100 *
              t
                .filter((o) => Math.abs(o.gradePct) > 12)
                .reduce((o, d) => o + d.distanceM, 0)) /
            i
          : 0,
      d =
        i > 0
          ? (100 *
              t
                .filter((o) =>
                  ["mud", "sand", "wet_grass"].includes(o.dominantSurface),
                )
                .reduce((o, u) => o + u.distanceM, 0)) /
            i
          : 0,
      u = t.reduce(
        (o, m) =>
          o + ((m.terrainPenaltySecPerKm || 0) * m.distanceM) / 1000,
        0,
      ),
      g = t.reduce(
        (o, m) =>
          o +
          (m.endAltitudeM > m.startAltitudeM
            ? m.endAltitudeM - m.startAltitudeM
            : 0),
        0,
      ),
      f = t.reduce(
        (o, m) =>
          o +
          (m.endAltitudeM < m.startAltitudeM
            ? m.startAltitudeM - m.endAltitudeM
            : 0),
        0,
      ),
      y = t
        .filter((o) => o.predictionWasFloorLimited)
        .reduce((o, m) => o + m.distanceM, 0);
    return {
      mode: "route",
      descentMode: t[0]?.descentMode || V3.defaultMode,
      totalDistanceM: e.at(-1).distanceM,
      modelDistanceM: i,
      referenceFlatPaceSecPerKm: n,
      predictedTimeS: r,
      predictedPaceSecPerKm: a,
      routeModifier: a / n,
      estimatedSlowdownS: r - (n * i) / 1000,
      meanGradePct: J(t, "gradePct"),
      meanTechnicality: J(t, "technicality"),
      meanOsmConfidence: J(t, "osmConfidence"),
      surfaceDistance: s,
      pctLowConfidence: c,
      pctSteep: l,
      pctSparseSurface: d,
      totalTerrainCostS: u,
      totalAscentM: g,
      totalDescentM: f,
      floorLimitedDistanceM: y,
      difficultyScore: difficultyScore({
        routeModifier: a / n,
        meanTechnicality: J(t, "technicality"),
        pctSteep: l,
        pctSparseSurface: d,
      }),
    };
  }
  async function ut() {
    let e = b("#gpxFile").files[0];
    if (!e) {
      O("Select a GPX file first.", null, "error");
      return;
    }
    if (!X) {
      O(
        "The mapping library could not load. Check your internet connection and try again.",
        null,
        "error",
      );
      return;
    }
    let t = b("#shoeType").value,
      mode = currentDescentMode(),
      n = 60 * R(b("#targetPaceMin").value) + R(b("#targetPaceSec").value);
    if (!Number.isFinite(n) || n <= 0) {
      O("Enter a valid target flat-road pace.", null, "error");
      return;
    }
    let i = fe,
      r = he;
    (N.abortController = new AbortController()),
      oe(!0),
      (b("#results").hidden = !0),
      [
        "#downloadButton",
        "#downloadCsvButton",
        "#downloadReportButton",
      ].forEach((x) => {
        let y = b(x);
        y && (y.disabled = !0);
      });
    try {
      O("Reading GPX route…", 5);
      let a = await st(e);
      await ie();
      O("Normalising route points…", 15);
      let s = $e(a),
        c = lt(s, T.chunkDistanceM);
      if (!c.length)
        throw new Error(
          "No valid 100 m route chunks remained after grade filtering.",
        );
      let l = [...N.spatialWarnings];
      a.filter((y) => Number.isFinite(y.altitudeM)).length < 2 &&
        l.push("The GPX file contains insufficient elevation data.");
      let o = { ways: [], warnings: [], windowCount: 0, cacheHits: 0 };
      location.protocol === "file:"
        ? l.push(
            `Automatic terrain lookup is unavailable when this page is opened directly from a file. ${j[i]} terrain was used instead.`,
          )
        : (O("Looking up the route terrain…", 25),
          (o = await Le(s, r, N.abortController.signal, (y, v, C) => {
            let w = 25 + (40 * y) / v;
            O(`Looking up terrain ${y} of ${v}…`, w);
          })),
          l.push(...o.warnings),
          o.ways.length ||
            l.push(
              `Map terrain data was unavailable, so ${j[i].toLowerCase()} terrain was used.`,
            ));
      O("Matching terrain to your route…", 70);
      await ie();
      c = Re(c, s, o.ways, i);
      O("Predicting route pace…", 82);
      c = ot(c, n, mode);
      let d = it(s, c, n),
        u = c
          .filter((y) => y.osmConfidence < 0.35)
          .reduce((y, v) => y + v.distanceM, 0);
      u > 0 &&
        l.push(
          `Terrain could not be identified confidently for ${S(u / 1e3, 2)} km.`,
        ),
        c
          .filter((y) => ["mud", "sand"].includes(y.dominantSurface))
          .reduce((y, v) => y + v.distanceM, 0) > 0 &&
          l.push(
            "Mud and sand have very limited representation in the model training data.",
          );
      c.some((chunk) => chunk.gradeWasClamped) &&
        l.push(
          "Some gradients were outside the validated −15% to +15% range and were evaluated at the nearest supported boundary.",
        );
      c.some((chunk) => chunk.longClimbExtrapolation) &&
        l.push(
          "At least one continuous climb exceeded 2.4 km. The uphill adjustment is extrapolated beyond the strongest validation support.",
        );
      (n < V3.paceDomainSecPerKm[0] || n > V3.paceDomainSecPerKm[1]) &&
        l.push(
          "The entered flat pace is outside the validated 3:00–10:00/km range; downhill control uses the nearest supported ability boundary.",
        );
      (N.result = {
        fileName: e.name,
        mode: "route",
        shoeType: t,
        descentMode: mode,
        track: s,
        chunks: c,
        laps: [],
        summary: d,
        warnings: [...new Set(l)],
        osm: {
          endpoint: r,
          wayCount: o.ways.length,
          windowCount: o.windowCount,
          cacheHits: o.cacheHits,
          endpointsUsed: o.endpointsUsed || [],
        },
      }),
        O("Prediction complete.", 100, "success"),
        Qe(N.result);
    } catch (a) {
      a.name === "AbortError"
        ? O("Analysis cancelled.", null, "error")
        : (console.error(a),
          O(a.message || "Prediction failed.", null, "error"));
    } finally {
      oe(!1), (N.abortController = null);
    }
  }
  function safeBaseName(e) {
    return (
      String(e || "terrain-pace")
        .replace(/\.(fit|fit\.gz|gz|gpx)$/i, "")
        .replace(/[^a-z0-9_-]+/gi, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "terrain-pace"
    );
  }
  function downloadBlob(e, t, n) {
    let i = new Blob([t], { type: n }),
      r = URL.createObjectURL(i),
      a = document.createElement("a");
    (a.href = r), (a.download = e), a.click(), URL.revokeObjectURL(r);
  }
  function csvEscape(e) {
    let t = String(e ?? "");
    return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  }
  function rowsToCsv(e) {
    if (!e.length) return "";
    let t = Object.keys(e[0]);
    return [
      t.join(","),
      ...e.map((n) => t.map((i) => csvEscape(n[i])).join(",")),
    ].join("\n");
  }
  function downloadCsvResult(e) {
    let rows =
      e.summary?.mode === "route"
        ? routeSplitRows(e.chunks).map((r) => ({
            split: r.split,
            start_m: r.startM,
            end_m: r.endM,
            distance_m: r.distanceM,
            predicted_time_s: r.predictedTimeS,
            predicted_pace_sec_per_km: r.predictedPaceSecPerKm,
            terrain_penalty_sec_per_km: r.terrainPenaltySecPerKm,
            grade_cost_sec_per_km: r.gradeCostSecPerKm,
            surface_cost_sec_per_km: r.surfaceCostSecPerKm,
            technicality_cost_sec_per_km: r.technicalityCostSecPerKm,
            grade_pct: r.gradePct,
            surface: r.dominantSurface,
            technicality: r.technicality,
            osm_confidence: r.osmConfidence,
          }))
        : e.chunks.map((r) => ({
            chunk: r.chunkId,
            start_m: r.startDistanceM,
            end_m: r.endDistanceM,
            distance_m: r.distanceM,
            observed_pace_sec_per_km: r.observedPaceSecPerKm,
            flat_equivalent_pace_sec_per_km: r.flatEquivalentPaceSecPerKm,
            terrain_penalty_sec_per_km: r.terrainPenaltySecPerKm,
            grade_cost_sec_per_km: r.gradeCostSecPerKm,
            surface_cost_sec_per_km: r.surfaceCostSecPerKm,
            technicality_cost_sec_per_km: r.technicalityCostSecPerKm,
            grade_pct: r.gradePct,
            surface: r.dominantSurface,
            technicality: r.technicality,
            osm_confidence: r.osmConfidence,
          }));
    downloadBlob(
      `${safeBaseName(e.fileName)}-terrain-pace-${e.summary?.mode === "route" ? "predicted-splits" : "chunks"}.csv`,
      rowsToCsv(rows),
      "text/csv;charset=utf-8",
    );
  }
  function downloadReport(e) {
    let data = et(e),
      ci = confidenceInfo(e.summary),
      surface = We(e.summary),
      html = `<!doctype html><html><head><meta charset="utf-8"><title>Terrain Pace Lab report</title><style>body{font-family:system-ui,Segoe UI,sans-serif;margin:32px;color:#172033}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #dbe3ec;padding:7px;text-align:left}th{background:#f1f5f9}.card{padding:14px;border:1px solid #dbe3ec;border-radius:12px;margin:12px 0}.muted{color:#64748b}</style></head><body><h1>Terrain Pace Lab report</h1><p class="muted">Generated ${data.generatedAt}. File: ${I(e.fileName)}. Model: ${I(V3.modelVersion)}. Package: ${I(APP_VERSION)}.</p><div class="card"><h2>Summary</h2><p>Mode: ${e.summary?.mode === "route" ? `Route prediction · ${I(e.descentMode || V3.defaultMode)} downhill` : "Completed FIT analysis"}</p><p>Distance: ${Dl(e.summary.totalDistanceM)}. Confidence: ${ci.label}. Mean terrain confidence: ${Math.round(e.summary.meanOsmConfidence * 100)}%.</p>${e.summary?.mode === "route" ? `<p>Predicted time: ${ae(e.summary.predictedTimeS)}. Predicted pace: ${K(e.summary.predictedPaceSecPerKm)}. Route modifier: ${S(e.summary.routeModifier, 3)}×. Difficulty: ${e.summary.difficultyScore ?? difficultyScore(e.summary)}/100.</p>` : `<p>Actual pace: ${K(e.summary.observedPaceSecPerKm)}. Flat-equivalent pace: ${K(e.summary.flatEquivalentPaceSecPerKm)}.</p>`}</div><div class="card"><h2>Surface mix</h2><p>${surface || "No surface data."}</p></div><div class="card"><h2>Terrain cost breakdown</h2>${terrainCostBreakdownHtml(e)}</div><div class="card"><h2>Warnings</h2><ul>${(e.warnings.length ? e.warnings : ["No data quality issues found."]).map((w) => `<li>${I(w)}</li>`).join("")}</ul></div><div class="card"><h2>${e.summary?.mode === "route" ? "Predicted splits" : "Chunk breakdown"}</h2>${e.summary?.mode === "route" ? routeSplitTable(e.chunks) : Ze(e.chunks)}</div></body></html>`;
    downloadBlob(
      `${safeBaseName(e.fileName)}-terrain-pace-report.html`,
      html,
      "text/html;charset=utf-8",
    );
  }
  function makeDemoTrack() {
    let total = 6000,
      pts = [];
    for (let d = 0; d <= total; d += 50) {
      let p = d / total,
        lat = 51.56 + p * 0.012,
        lon = -0.69 + Math.sin(p * 5) * 0.006,
        alt =
          90 + 35 * Math.sin(p * Math.PI * 1.4) + 8 * Math.sin(p * Math.PI * 7);
      pts.push({
        sourceIndex: pts.length,
        latitude: lat,
        longitude: lon,
        altitudeM: alt,
        timestamp: new Date(Date.now() + d * 300),
        rawDistanceM: d,
        distanceM: d,
        heartRate: null,
        powerW: null,
        cadence: null,
        temperatureC: null,
        rawSpeedMS: null,
        paceSecPerKm: null,
      });
    }
    return pts;
  }
  function runDemoRoute() {
    let t = b("#shoeType").value,
      mode = currentDescentMode(),
      n =
        60 * R(b("#targetPaceMin")?.value || 5) +
        R(b("#targetPaceSec")?.value || 0);
    if (!Number.isFinite(n) || n <= 0) n = 300;
    let track = makeDemoTrack(),
      chunks = lt(track, T.chunkDistanceM),
      surfaces = [
        "tarmac",
        "tarmac",
        "gravel",
        "hard_trail",
        "hard_trail",
        "gravel",
      ];
    chunks = chunks.map((c, i) => {
      let s = surfaces[Math.floor(i / 10) % surfaces.length],
        tech = s === "tarmac" ? 0.08 : s === "gravel" ? 0.35 : 0.75;
      return {
        ...c,
        dominantSurface: s,
        technicality: tech,
        surfaceMix: Object.fromEntries(q.map((k) => [k, k === s ? 1 : 0])),
        osmConfidence: 0.9,
        osmSource: "demo",
      };
    });
    chunks = ot(chunks, n, mode);
    let summary = it(track, chunks, n);
    N.result = {
      fileName: "demo-route.gpx",
      mode: "route",
      shoeType: t,
      descentMode: mode,
      track,
      chunks,
      laps: [],
      summary,
      warnings: [
        "Demo route loaded. Results use synthetic terrain and are for demonstration only.",
      ],
      osm: {
        endpoint: "demo",
        wayCount: 0,
        windowCount: 0,
        cacheHits: 0,
        endpointsUsed: [],
      },
    };
    O("Demo route loaded.", 100, "success");
    Qe(N.result);
  }
  async function runComparison() {
    const files = [b("#compareFileA").files[0], b("#compareFileB").files[0]];
    if (files.some((file) => !file)) return O("Choose both FIT or FIT.GZ files first.", null, "error");
    if (files.some((file) => file.size > 25 * 1024 * 1024)) return O("Each comparison file must be 25 MB or smaller.", null, "error");
    const controller = new AbortController();
    N.abortController = controller;
    N.comparison?.dispose();
    N.comparison = null;
    b("#compareResults").hidden = true;
    oe(true);
    try {
      O("Reading the two FIT recordings locally…", 15);
      const { renderComparison, compareRuns } = await import("./run-comparison-ui.mjs?v=0.3.6");
      const recordings = [];
      for (const [index, file] of files.entries()) {
        controller.signal.throwIfAborted();
        try {
          const activity = await SharedProcessor.parseFitActivityBytes(await SharedProcessor.fileToBytes(file));
          recordings.push(activity.records);
        } catch {
          throw new Error(`Run ${index === 0 ? 'A' : 'B'} could not be read. Choose an outdoor activity FIT or FIT.GZ file.`);
        }
        await ie();
      }
      O("Matching GPS checkpoints in course order…", 70);
      await ie();
      controller.signal.throwIfAborted();
      const result = compareRuns(...recordings);
      controller.signal.throwIfAborted();
      N.comparison = renderComparison(b("#compareResults"), result, files.map((file) => file.name), currentUnit());
      O(result.comparable ? "Run comparison ready." : "Not enough shared route for a time-gap plot. Both tracks are shown.", null, "success");
    } catch (error) {
      O(controller.signal.aborted ? "Comparison cancelled." : error?.message || "The comparison could not be completed.", null, controller.signal.aborted ? "ready" : "error");
    } finally {
      N.abortController = null;
      oe(false);
    }
  }
  function vt() {
    let e = b("#analysisMode"),
      t = e ? e.value : "fit",
      n = b("#fitModeControls"),
      i = b("#routeModeControls"),
      r = document.querySelector("#analyseButton"),
      comparison = t === "compare",
      fromComparison = N.previousMode === "compare";
    N.previousMode = t;
    n && (n.hidden = t !== "fit");
    i && (i.hidden = t !== "route");
    b("#compareModeControls").hidden = !comparison;
    b("#shoeTypeControls").hidden = comparison;
    b("#analysisPrivacyNote").hidden = comparison;
    b("#aboutModelButton").hidden = comparison;
    if (comparison) {
      b("#results").hidden = true;
      b("#compareResults").hidden = !N.comparison;
      N.comparison?.refresh();
    } else {
      b("#compareResults").hidden = true;
      if (fromComparison && N.result?.mode === t) Qe(N.result);
    }
    r && (r.textContent = comparison ? "Compare runs" : t === "route" ? "Predict route" : "Analyse run");
    O(
      comparison
        ? (N.comparison ? "Choose another pair of files to rerun the comparison." : "Choose the reference run and the run to compare.")
        : t === "route"
        ? "Choose a GPX route to predict, or load the demo route."
        : "Choose a FIT or FIT.GZ file to get started.",
      null,
      "ready",
    );
  }
  b("#analyseButton").addEventListener("click", () => {
    let e = b("#analysisMode");
    if (e?.value === "compare") runComparison();
    else if (e?.value === "route") ut();
    else tt();
  });
  for (const id of ["#compareFileA", "#compareFileB"]) b(id).addEventListener("change", () => {
    if (!N.comparison) return;
    N.comparison.dispose();
    N.comparison = null;
    b("#compareResults").hidden = true;
    O("Ready to compare the selected runs.", null, "ready");
  });
  b("#cancelButton").addEventListener("click", () =>
    N.abortController?.abort(),
  );
  b("#demoRouteButton")?.addEventListener("click", () => {
    b("#analysisMode").value = "route";
    vt();
    runDemoRoute();
  });
  b("#displayUnit")?.addEventListener("change", () => {
    if (b("#analysisMode").value === "compare") N.comparison?.setUnit(currentUnit());
    else if (N.result && !b("#results").hidden) Qe(N.result);
  });
  b("#downloadButton").addEventListener("click", () => {
    if (!N.result) return;
    downloadBlob(
      `${safeBaseName(N.result.fileName)}-terrain-pace-analysis.json`,
      JSON.stringify(et(N.result), null, 2),
      "application/json",
    );
  });
  b("#downloadCsvButton")?.addEventListener("click", () => {
    N.result && downloadCsvResult(N.result);
  });
  b("#downloadReportButton")?.addEventListener("click", () => {
    N.result && downloadReport(N.result);
  });
  var Y = b("#modelOverlay"),
    nt = () => {
      (Y.hidden = !1),
        document.body.classList.add("modal-open"),
        b("#closeModelButton").focus();
    },
    te = () => {
      (Y.hidden = !0),
        document.body.classList.remove("modal-open"),
        b("#aboutModelButton").focus();
    },
    ne = () => {
      let e = b(".terrain-choice.is-active").dataset.surface,
        mode = currentDescentMode();
      (b("#modelChart").innerHTML = Ye(e, mode, mode)),
        Je(e, mode, mode);
    };
  ne();
  document.querySelectorAll(".terrain-choice").forEach((e) => {
    e.addEventListener("click", () => {
      document.querySelectorAll(".terrain-choice").forEach((t) => {
        let n = t === e;
        t.classList.toggle("is-active", n),
          t.setAttribute("aria-pressed", String(n));
      }),
        ne();
    });
  });
  document.querySelectorAll('input[name="descentMode"]').forEach((input) => {
    input.addEventListener("change", () => {
      ne();
      if (N.result?.summary?.mode === "route") {
        const mode = currentDescentMode();
        const flatPace = N.result.summary.referenceFlatPaceSecPerKm;
        N.result.chunks = ot(N.result.chunks, flatPace, mode);
        N.result.summary = it(N.result.track, N.result.chunks, flatPace);
        N.result.descentMode = mode;
        Qe(N.result);
      }
    });
  });
  b("#aboutModelButton").addEventListener("click", nt);
  b("#closeModelButton").addEventListener("click", te);
  Y.addEventListener("click", (e) => {
    e.target === Y && te();
  });
  document.addEventListener("keydown", (e) => {
    e.key === "Escape" && !Y.hidden && te();
  });
  b("#analysisMode")?.addEventListener("change", vt);
  vt();
})().catch((error) => {
  console.error(error);
  const status = document.querySelector("#status");
  const statusText = document.querySelector("#statusText");
  const analyseButton = document.querySelector("#analyseButton");
  if (status) status.dataset.kind = "error";
  if (statusText) {
    statusText.textContent =
      error?.message || "Terrain Pace Lab failed to initialise. Reload the page.";
  }
  if (analyseButton) analyseButton.disabled = true;
});
