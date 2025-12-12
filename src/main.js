import './style.css';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import 'leaflet.heat';
import incidentsUrl from '../data/sample/incidents.geojson?url';

const API_ENDPOINT = import.meta.env?.VITE_INCIDENTS_API || null;
const SSE_URL = import.meta.env?.VITE_SSE_URL || null;
const WS_URL = import.meta.env?.VITE_WS_URL || null;

const app = document.querySelector('#app');

const icons = {
  flood: L.divIcon({
    html: '<div class="bg-blue-600 text-white text-xs font-bold px-2 py-1 rounded">Banjir</div>',
    className: 'marker-icon',
    iconSize: [60, 24],
    iconAnchor: [30, 12],
  }),
  eruption: L.divIcon({
    html: '<div class="bg-red-600 text-white text-xs font-bold px-2 py-1 rounded">Erupsi</div>',
    className: 'marker-icon',
    iconSize: [60, 24],
    iconAnchor: [30, 12],
  }),
  fire: L.divIcon({
    html: '<div class="bg-amber-500 text-white text-xs font-bold px-2 py-1 rounded">Kebakaran</div>',
    className: 'marker-icon',
    iconSize: [80, 24],
    iconAnchor: [40, 12],
  }),
};

const state = {
  map: null,
  cluster: null,
  heat: null,
  features: [],
  filtered: [],
  realtimeTimer: null,
};

const formatDate = (iso) => new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta',
}).format(new Date(iso));

function renderLayout() {
  app.innerHTML = `
    <div class="max-w-7xl mx-auto px-4 py-6 lg:py-10">
      <header class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between mb-6">
        <div class="space-y-2">
          <p class="text-sm font-semibold text-primary">SIG Kebencanaan · Indonesia</p>
          <h1 class="text-3xl lg:text-4xl font-display font-bold text-dark">Situasi Bencana Terkini</h1>
          <p class="text-slate-600 max-w-2xl">Pantau banjir, erupsi, dan kebakaran dengan peta interaktif, filter, dan timeline. Data contoh diambil dari pemberitaan terkini.</p>
        </div>
        <div class="flex flex-wrap gap-3">
          <button id="realtime-toggle" class="button-primary">Demo Real-time</button>
        </div>
      </header>

      <div class="grid gap-6 lg:grid-cols-[2fr,1fr]">
        <section class="space-y-4">
          <div class="glow-card rounded-3xl bg-white p-4 lg:p-5 border border-slate-100">
            <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div class="flex flex-wrap gap-3">
                <select id="filter-type" class="button-secondary bg-white">
                  <option value="all">Semua Jenis</option>
                  <option value="flood">Banjir</option>
                  <option value="eruption">Erupsi</option>
                  <option value="fire">Kebakaran</option>
                </select>
                <select id="filter-province" class="button-secondary bg-white">
                  <option value="all">Semua Provinsi</option>
                </select>
                <input id="filter-date-start" type="date" class="button-secondary bg-white" />
                <input id="filter-date-end" type="date" class="button-secondary bg-white" />
              </div>
              <div class="text-sm text-slate-500">Toggle heatmap di layer control peta.</div>
            </div>
          </div>

          <div class="relative">
            <div id="map" class="w-full"></div>
            <div class="fab" id="locate-btn">Fokus ke Indonesia</div>
          </div>
        </section>

        <aside class="space-y-4">
          <div class="glow-card rounded-3xl bg-white p-5 border border-slate-100">
            <div class="flex items-center justify-between mb-3">
              <h2 class="text-lg font-semibold text-dark">Timeline</h2>
              <span class="text-xs text-slate-500" id="total-count"></span>
            </div>
            <div id="timeline" class="space-y-3 overflow-y-auto max-h-[760px] pr-1"></div>
          </div>
          <div class="glow-card rounded-3xl bg-dark text-white p-5 border border-slate-900">
            <p class="text-sm uppercase tracking-[0.08em] text-slate-300 mb-2">Sumber Data</p>
            <p class="text-base text-slate-100">Contoh data bersumber dari media nasional kredibel (CNN Indonesia, Antara, Kompas, Detik, Tempo, Tribun). Set VITE_INCIDENTS_API untuk memakai feed terkini.</p>
            <p class="text-xs text-slate-400 mt-3">SSE/WebSocket demo: tombol Demo Real-time menambahkan kejadian sintetis setiap 25 detik.</p>
          </div>
        </aside>
      </div>
    </div>
  `;
}

function initMap() {
  state.map = L.map('map', {
    zoomControl: false,
  }).setView([-2.2, 117], 5);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    minZoom: 4,
  }).addTo(state.map);

  L.control.zoom({ position: 'topright' }).addTo(state.map);

  state.cluster = L.markerClusterGroup({ chunkedLoading: true });
  state.heat = L.heatLayer([], { radius: 30, blur: 18, maxZoom: 12, minOpacity: 0.25 });

  const overlays = {
    'Cluster Marker': state.cluster,
    'Heatmap': state.heat,
  };
  L.control.layers(null, overlays, { collapsed: false, position: 'topleft' }).addTo(state.map);

  document.getElementById('locate-btn').addEventListener('click', () => {
    if (state.cluster.getBounds().isValid()) {
      state.map.flyToBounds(state.cluster.getBounds(), { padding: [40, 40] });
    } else {
      state.map.flyTo([-2.2, 117], 5);
    }
  });
}

function buildPopup(props) {
  const mediaBlock = props.media && props.media.length
    ? `<div class="mt-2 space-y-2">${props.media.map((m) => `<a href="${m.url}" target="_blank" class="text-primary underline">${m.type === 'video' ? 'Video' : 'Foto'}: ${m.caption || 'lihat'}</a>`).join('<br/>')}</div>`
    : '';
  return `
    <div class="space-y-2">
      <div class="flex items-center gap-2">
        <span class="badge ${props.type === 'flood' ? 'badge-flood' : props.type === 'eruption' ? 'badge-eruption' : 'badge-fire'}">${props.type}</span>
        <span class="text-xs text-slate-500">${formatDate(props.datetime)}</span>
      </div>
      <h3 class="text-lg font-semibold text-dark">${props.title}</h3>
      <p class="text-sm text-slate-600">${props.location}, ${props.province}</p>
      <p class="text-sm"><strong>Severity:</strong> ${props.severity} · <strong>Korban:</strong> ${props.casualties?.fatalities || 0} MD / ${props.casualties?.injured || 0} luka</p>
      <p class="text-sm">Sumber: <a class="text-primary underline" href="${props.source_url}" target="_blank" rel="noreferrer">${props.source}</a></p>
      ${mediaBlock}
    </div>
  `;
}

function updateMapLayers() {
  state.cluster.clearLayers();
  state.heat.setLatLngs([]);

  const heatPoints = [];

  state.filtered.forEach((feature) => {
    const [lng, lat] = feature.geometry.coordinates;
    const marker = L.marker([lat, lng], { icon: icons[feature.properties.type] || icons.flood });
    marker.bindPopup(buildPopup(feature.properties));
    marker.on('click', () => highlightTimeline(feature.properties.id));
    state.cluster.addLayer(marker);
    heatPoints.push([lat, lng, feature.properties.severity === 'high' ? 0.9 : feature.properties.severity === 'medium' ? 0.6 : 0.4]);
  });

  state.cluster.addTo(state.map);
  state.heat.setLatLngs(heatPoints);
  if (!state.map.hasLayer(state.heat)) {
    state.heat.addTo(state.map);
  }

  if (state.cluster.getBounds().isValid()) {
    state.map.fitBounds(state.cluster.getBounds(), { padding: [32, 32] });
  }
}

function highlightTimeline(id) {
  document.querySelectorAll('.timeline-item').forEach((el) => el.classList.remove('active'));
  const target = document.querySelector(`[data-id="${id}"]`);
  if (target) {
    target.classList.add('active');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function renderTimeline() {
  const container = document.getElementById('timeline');
  container.innerHTML = state.filtered
    .slice()
    .sort((a, b) => new Date(b.properties.datetime) - new Date(a.properties.datetime))
    .map((feature) => {
      const p = feature.properties;
      return `
        <article class="timeline-item" data-id="${p.id}">
          <div class="flex items-center justify-between mb-1">
            <span class="badge ${p.type === 'flood' ? 'badge-flood' : p.type === 'eruption' ? 'badge-eruption' : 'badge-fire'}">${p.type}</span>
            <span class="text-xs text-slate-500">${formatDate(p.datetime)}</span>
          </div>
          <h3 class="font-semibold text-dark leading-tight">${p.title}</h3>
          <p class="text-sm text-slate-600">${p.location}, ${p.province}</p>
          <p class="text-xs text-slate-500">Severity ${p.severity} · ${p.casualties?.fatalities || 0} MD / ${p.casualties?.injured || 0} luka</p>
          <a class="text-sm text-primary underline" href="${p.source_url}" target="_blank" rel="noreferrer">${p.source}</a>
        </article>
      `;
    }).join('');

  document.querySelectorAll('.timeline-item').forEach((item) => {
    item.addEventListener('click', () => {
      const id = item.getAttribute('data-id');
      const feature = state.filtered.find((f) => f.properties.id === id);
      if (!feature) return;
      const [lng, lat] = feature.geometry.coordinates;
      state.map.flyTo([lat, lng], 10, { duration: 0.8 });
      highlightTimeline(id);
    });
  });

  const countLabel = document.getElementById('total-count');
  countLabel.textContent = `${state.filtered.length} kejadian ditampilkan`;
}

function buildProvinceFilter() {
  const select = document.getElementById('filter-province');
  const provinces = Array.from(new Set(state.features.map((f) => f.properties.province))).sort();
  select.innerHTML = '<option value="all">Semua Provinsi</option>' + provinces.map((p) => `<option value="${p}">${p}</option>`).join('');
}

function applyFilters() {
  const type = document.getElementById('filter-type').value;
  const province = document.getElementById('filter-province').value;
  const start = document.getElementById('filter-date-start').value;
  const end = document.getElementById('filter-date-end').value;

  state.filtered = state.features.filter((f) => {
    const p = f.properties;
    const date = new Date(p.datetime);
    const matchType = type === 'all' || p.type === type;
    const matchProv = province === 'all' || p.province === province;
    const matchStart = !start || date >= new Date(start);
    const matchEnd = !end || date <= new Date(end + 'T23:59:59');
    return matchType && matchProv && matchStart && matchEnd;
  });

  updateMapLayers();
  renderTimeline();
}

function wireFilters() {
  ['filter-type', 'filter-province', 'filter-date-start', 'filter-date-end'].forEach((id) => {
    document.getElementById(id).addEventListener('change', applyFilters);
  });
}

function normalizeFeature(feature, fallbackId) {
  if (!feature || feature.type !== 'Feature' || !feature.geometry || !Array.isArray(feature.geometry.coordinates)) {
    return null;
  }
  const [lng, lat] = feature.geometry.coordinates;
  const p = feature.properties || {};
  return {
    type: 'Feature',
    properties: {
      id: p.id || fallbackId,
      title: p.title || 'Tanpa Judul',
      type: p.type || 'flood',
      datetime: p.datetime || new Date().toISOString(),
      severity: p.severity || 'medium',
      province: p.province || 'Tidak diketahui',
      location: p.location || 'Tidak diketahui',
      casualties: p.casualties || { fatalities: 0, injured: 0, displaced: 0 },
      source: p.source || 'Tidak diketahui',
      source_url: p.source_url || '#',
      media: Array.isArray(p.media) ? p.media : [],
      last_updated: p.last_updated || new Date().toISOString(),
    },
    geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
  };
}

async function fetchIncidentsFromApi() {
  if (!API_ENDPOINT) return null;
  try {
    const res = await fetch(API_ENDPOINT, { headers: { Accept: 'application/geo+json, application/json' } });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) return null;
    const features = data.features.map((f, idx) => normalizeFeature(f, `API-${idx}`)).filter(Boolean);
    return { type: 'FeatureCollection', features };
  } catch (e) {
    console.warn('Gagal fetch API incidents, fallback ke sample:', e);
    return null;
  }
}

async function loadData() {
  const apiData = await fetchIncidentsFromApi();
  if (apiData) {
    state.features = apiData.features;
  } else {
    const res = await fetch(incidentsUrl);
    const data = await res.json();
    state.features = (data.features || []).map((f, idx) => normalizeFeature(f, `LOCAL-${idx}`)).filter(Boolean);
  }
  state.filtered = state.features;
  buildProvinceFilter();
  applyFilters();
}

function startRealtime() {
  const toggle = document.getElementById('realtime-toggle');

  const stopRealtime = () => {
    if (state.realtimeTimer) {
      clearInterval(state.realtimeTimer);
      state.realtimeTimer = null;
    }
    if (state.realtimeSource) {
      if (state.realtimeSource.close) state.realtimeSource.close();
      if (state.realtimeSource instanceof WebSocket) state.realtimeSource.close();
      state.realtimeSource = null;
    }
    toggle.textContent = 'Real-time';
    toggle.classList.remove('bg-emerald-600');
  };

  if (state.realtimeTimer || state.realtimeSource) {
    stopRealtime();
    return;
  }

  toggle.textContent = 'Stop Real-time';
  toggle.classList.add('bg-emerald-600');

  const pushFeature = (raw) => {
    const feat = normalizeFeature(raw, `RT-${Date.now()}`);
    if (!feat) return;
    state.features = [...state.features, feat];
    applyFilters();
  };

  // Prioritas SSE, lalu WebSocket, fallback ke demo timer
  if (SSE_URL) {
    const es = new EventSource(SSE_URL);
    es.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data);
        if (payload?.features) {
          payload.features.forEach((f, idx) => pushFeature({ ...f, properties: { ...f.properties, id: f.properties?.id || `SSE-${Date.now()}-${idx}` } }));
        } else {
          pushFeature(payload);
        }
      } catch (err) {
        console.warn('Gagal parse SSE payload', err);
      }
    };
    es.onerror = () => {
      console.warn('SSE terputus, menghentikan realtime');
      stopRealtime();
    };
    state.realtimeSource = es;
    return;
  }

  if (WS_URL) {
    const ws = new WebSocket(WS_URL);
    ws.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data);
        if (payload?.features) {
          payload.features.forEach((f, idx) => pushFeature({ ...f, properties: { ...f.properties, id: f.properties?.id || `WS-${Date.now()}-${idx}` } }));
        } else {
          pushFeature(payload);
        }
      } catch (err) {
        console.warn('Gagal parse WS payload', err);
      }
    };
    ws.onerror = () => {
      console.warn('WS error, menghentikan realtime');
      stopRealtime();
    };
    ws.onclose = () => stopRealtime();
    state.realtimeSource = ws;
    return;
  }

  // Fallback demo interval jika tidak ada endpoint realtime
  const provinces = ['Jawa Tengah', 'Sumatera Utara', 'Bali'];
  state.realtimeTimer = setInterval(() => {
    const id = `RT-${Date.now()}`;
    const lat = -8 + Math.random() * 8;
    const lng = 105 + Math.random() * 15;
    const types = ['flood', 'fire'];
    const type = types[Math.floor(Math.random() * types.length)];
    const province = provinces[Math.floor(Math.random() * provinces.length)];
    pushFeature({
      type: 'Feature',
      properties: {
        id,
        title: `Kejadian ${type === 'flood' ? 'banjir' : 'kebakaran'} (demo)`,
        type,
        datetime: new Date().toISOString(),
        severity: 'medium',
        province,
        location: 'Sumber demo WebSocket/SSE',
        casualties: { fatalities: 0, injured: 0, displaced: 0 },
        source: 'Realtime Demo',
        source_url: '#',
        media: [],
      },
      geometry: { type: 'Point', coordinates: [lng, lat] },
    });
  }, 25000);

  state.realtimeSource = null;
}

function wireActions() {
  document.getElementById('realtime-toggle').addEventListener('click', startRealtime);
}

function init() {
  renderLayout();
  initMap();
  wireFilters();
  wireActions();
  loadData();
}

init();
