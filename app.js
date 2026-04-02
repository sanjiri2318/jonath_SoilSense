/* ═══════════════════════════════════════════════
   SOILSENSE — APP.JS
   Full Application Logic
═══════════════════════════════════════════════ */

// ────────────────────────────────────────────────
// GLOBAL STATE
// ────────────────────────────────────────────────
let currentData = null;
let npkChartInstance = null;
let radarChartInstance = null;
let historyChartInstance = null;

// ────────────────────────────────────────────────
// INITIALIZATION
// ────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  // Hide loader after short delay
  setTimeout(() => {
    document.getElementById('loader').classList.add('hidden');
  }, 1400);

  // Initialize sliders with their badge labels
  initSliders();

  // Theme: restore saved preference
  const savedTheme = localStorage.getItem('soilsense-theme') || 'dark';
  setTheme(savedTheme);

  // Navigation event delegation
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      navigateTo(link.dataset.page);
      closeSidebar();
    });
  });

  // Mobile hamburger
  document.getElementById('hamburger').addEventListener('click', toggleSidebar);
  document.getElementById('sidebarOverlay').addEventListener('click', closeSidebar);

  // Theme toggles
  document.getElementById('themeToggle').addEventListener('click', () => toggleTheme());
  document.getElementById('themeToggleMobile').addEventListener('click', () => toggleTheme());
});

// ────────────────────────────────────────────────
// NAVIGATION
// ────────────────────────────────────────────────
function navigateTo(pageId) {
  // Deactivate all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  // Deactivate nav links
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));

  // Activate selected page
  const page = document.getElementById('page-' + pageId);
  if (page) page.classList.add('active');

  // Activate nav link
  const link = document.querySelector(`[data-page="${pageId}"]`);
  if (link) link.classList.add('active');

  // On-page-open side effects
  if (pageId === 'dashboard') renderDashboard();
  if (pageId === 'recommendations') renderRecommendations();
  if (pageId === 'history') renderHistory();
}

// ────────────────────────────────────────────────
// THEME
// ────────────────────────────────────────────────
function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const icon = document.getElementById('themeIcon');
  const label = document.getElementById('themeLabel');
  const mobileBtn = document.getElementById('themeToggleMobile');
  if (theme === 'dark') {
    if (icon) icon.textContent = '☀️';
    if (label) label.textContent = 'Light Mode';
    if (mobileBtn) mobileBtn.textContent = '☀️';
  } else {
    if (icon) icon.textContent = '🌙';
    if (label) label.textContent = 'Dark Mode';
    if (mobileBtn) mobileBtn.textContent = '🌙';
  }
  // Refresh charts if they exist (to update colors)
  if (currentData) {
    setTimeout(() => { renderDashboard(); }, 100);
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  localStorage.setItem('soilsense-theme', next);
  setTheme(next);
}

// ────────────────────────────────────────────────
// MOBILE SIDEBAR
// ────────────────────────────────────────────────
function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('visible');
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('visible');
}

// ────────────────────────────────────────────────
// SLIDER SYNC
// ────────────────────────────────────────────────
const sliderConfig = {
  moisture:    { unit: '%' },
  ph:          { unit: '' },
  nitrogen:    { unit: ' kg/ha' },
  phosphorus:  { unit: ' kg/ha' },
  potassium:   { unit: ' kg/ha' },
  temperature: { unit: '°C' },
  humidity:    { unit: '%' }
};

function initSliders() {
  Object.keys(sliderConfig).forEach(id => {
    const slider = document.getElementById(id);
    const numInput = document.getElementById(id + '-num');
    if (slider && numInput) {
      const unit = sliderConfig[id].unit;
      updateBadge(id, slider.value, unit);
    }
  });
}

function updateBadge(id, value, unit) {
  const badge = document.getElementById('badge-' + id);
  if (badge) badge.textContent = parseFloat(value).toFixed(id === 'ph' ? 1 : 0) + unit;
  // Sync number input
  const numInput = document.getElementById(id + '-num');
  if (numInput && numInput !== document.activeElement) numInput.value = value;
}

function syncSlider(id, value) {
  const slider = document.getElementById(id);
  const unit = sliderConfig[id]?.unit || '';
  if (slider) slider.value = value;
  updateBadge(id, value, unit);
}

// ────────────────────────────────────────────────
// READ FORM VALUES
// ────────────────────────────────────────────────
function readFormValues() {
  return {
    moisture:    parseFloat(document.getElementById('moisture').value),
    ph:          parseFloat(document.getElementById('ph').value),
    nitrogen:    parseFloat(document.getElementById('nitrogen').value),
    phosphorus:  parseFloat(document.getElementById('phosphorus').value),
    potassium:   parseFloat(document.getElementById('potassium').value),
    temperature: parseFloat(document.getElementById('temperature').value),
    humidity:    parseFloat(document.getElementById('humidity').value),
  };
}

// ────────────────────────────────────────────────
// RESET FORM
// ────────────────────────────────────────────────
function resetForm() {
  const defaults = { moisture:50, ph:6.5, nitrogen:60, phosphorus:50, potassium:80, temperature:25, humidity:70 };
  Object.entries(defaults).forEach(([id, val]) => {
    document.getElementById(id).value = val;
    document.getElementById(id + '-num').value = val;
    const unit = sliderConfig[id]?.unit || '';
    updateBadge(id, val, unit);
  });
  document.getElementById('alertZone').innerHTML = '';
  currentData = null;
}

// ────────────────────────────────────────────────
// ANALYZE DATA — MAIN ENGINE
// ────────────────────────────────────────────────
function analyzeData() {
  const btn = document.getElementById('analyzeBtn');
  btn.textContent = '⏳ Analyzing...';
  btn.disabled = true;

  setTimeout(() => {
    const vals = readFormValues();
    const alerts = generateAlerts(vals);
    showAlerts(alerts);

    // Build result object
    currentData = {
      ...vals,
      timestamp: new Date().toISOString(),
      plants: recommendPlants(vals),
      watering: wateringAdvice(vals),
      fertilizers: fertilizerAdvice(vals),
      healthScore: calcHealthScore(vals)
    };

    // Save to history
    saveToHistory(currentData);

    btn.textContent = '✅ Analysis Complete!';
    setTimeout(() => {
      btn.textContent = '🔍 Analyze Soil';
      btn.disabled = false;
    }, 2000);

    // Flash nav badges
    flashNavBadge('dashboard');
    flashNavBadge('recommendations');
  }, 800);
}

function flashNavBadge(page) {
  const link = document.querySelector(`[data-page="${page}"]`);
  if (link) {
    link.style.background = 'rgba(125,197,76,0.3)';
    setTimeout(() => { link.style.background = ''; }, 1000);
  }
}

// ────────────────────────────────────────────────
// ALERT GENERATION — Rule-based warnings
// ────────────────────────────────────────────────
function generateAlerts(v) {
  const alerts = [];

  // pH alerts
  if (v.ph < 5.5)       alerts.push({ type: 'danger',  msg: '⚠️ Soil is too acidic (pH < 5.5). Most crops struggle below this level. Consider liming.' });
  else if (v.ph > 8.5)  alerts.push({ type: 'danger',  msg: '⚠️ Soil is too alkaline (pH > 8.5). Nutrient uptake is severely limited.' });
  else if (v.ph < 6.0)  alerts.push({ type: 'warn',    msg: '🔶 Slightly acidic soil (pH 5.5–6.0). Suitable for acid-loving crops like blueberries.' });
  else if (v.ph > 7.5)  alerts.push({ type: 'warn',    msg: '🔶 Soil is mildly alkaline (pH 7.5–8.5). Some crops may show iron deficiency.' });
  else                   alerts.push({ type: 'success', msg: '✅ Soil pH is in the optimal range (6.0–7.5) for most crops.' });

  // Moisture alerts
  if (v.moisture < 20)      alerts.push({ type: 'danger', msg: '💧 Critically low moisture! Irrigate immediately to prevent wilting.' });
  else if (v.moisture > 85) alerts.push({ type: 'warn',   msg: '🌊 Soil is waterlogged (>85%). Risk of root rot — improve drainage.' });
  else if (v.moisture < 35) alerts.push({ type: 'warn',   msg: '💧 Low moisture detected. Consider watering soon.' });

  // Nitrogen
  if (v.nitrogen < 20)      alerts.push({ type: 'warn', msg: '🟦 Nitrogen is critically low (<20 kg/ha). Apply urea or compost urgently.' });
  else if (v.nitrogen > 120) alerts.push({ type: 'info', msg: 'ℹ️ High nitrogen (>120 kg/ha). Avoid excess — may cause leafy overgrowth with less fruiting.' });

  // Temperature
  if (v.temperature > 42)   alerts.push({ type: 'danger', msg: '🌡️ Extreme heat (>42°C). Very few crops survive without shade or irrigation.' });
  else if (v.temperature < 5) alerts.push({ type: 'warn', msg: '❄️ Near-frost temperature. Most crops will require protection.' });

  return alerts;
}

function showAlerts(alerts) {
  const zone = document.getElementById('alertZone');
  zone.innerHTML = '';
  alerts.forEach(a => {
    const div = document.createElement('div');
    div.className = `alert alert-${a.type}`;
    div.textContent = a.msg;
    zone.appendChild(div);
  });
}

// ────────────────────────────────────────────────
// PLANT RECOMMENDATION ENGINE
// Rule-based logic using soil parameters
// ────────────────────────────────────────────────
const PLANT_DATABASE = [
  {
    name: 'Rice', emoji: '🌾',
    condition: v => v.ph >= 5.5 && v.ph <= 7.0 && v.moisture >= 60 && v.temperature >= 20 && v.temperature <= 38 && v.humidity >= 60,
    reason: 'Thrives in high moisture, warm temperatures, and slightly acidic to neutral soil.',
    sunlight: 8, type: 'Cereal'
  },
  {
    name: 'Wheat', emoji: '🌿',
    condition: v => v.ph >= 6.0 && v.ph <= 7.5 && v.moisture >= 35 && v.moisture <= 65 && v.temperature >= 12 && v.temperature <= 28,
    reason: 'Prefers moderate moisture and neutral pH. Grows well in cooler temperatures.',
    sunlight: 7, type: 'Cereal'
  },
  {
    name: 'Maize', emoji: '🌽',
    condition: v => v.ph >= 5.8 && v.ph <= 7.0 && v.moisture >= 40 && v.temperature >= 18 && v.temperature <= 35 && v.nitrogen >= 40,
    reason: 'Nitrogen-hungry crop. Needs warm weather and adequate moisture.',
    sunlight: 8, type: 'Cereal'
  },
  {
    name: 'Tomato', emoji: '🍅',
    condition: v => v.ph >= 6.0 && v.ph <= 7.0 && v.moisture >= 45 && v.moisture <= 70 && v.temperature >= 18 && v.temperature <= 30 && v.potassium >= 40,
    reason: 'Requires good potassium, warm temperature, and slightly acidic soil.',
    sunlight: 7, type: 'Vegetable'
  },
  {
    name: 'Cotton', emoji: '🌸',
    condition: v => v.ph >= 5.8 && v.ph <= 8.0 && v.moisture >= 30 && v.temperature >= 21 && v.temperature <= 38 && v.humidity >= 40,
    reason: 'Drought-tolerant once established. Needs warm climate and well-drained soil.',
    sunlight: 9, type: 'Cash Crop'
  },
  {
    name: 'Sugarcane', emoji: '🎋',
    condition: v => v.ph >= 6.0 && v.ph <= 7.5 && v.moisture >= 65 && v.temperature >= 25 && v.temperature <= 38 && v.nitrogen >= 50,
    reason: 'High water demand. Thrives in hot, humid conditions with rich nitrogen.',
    sunlight: 10, type: 'Cash Crop'
  },
  {
    name: 'Soybean', emoji: '🫘',
    condition: v => v.ph >= 6.0 && v.ph <= 7.0 && v.moisture >= 40 && v.temperature >= 20 && v.temperature <= 30 && v.phosphorus >= 30,
    reason: 'Nitrogen-fixing legume. Needs good phosphorus and neutral pH.',
    sunlight: 7, type: 'Legume'
  },
  {
    name: 'Chickpea', emoji: '🌰',
    condition: v => v.ph >= 6.0 && v.ph <= 9.0 && v.moisture >= 20 && v.moisture <= 55 && v.temperature >= 15 && v.temperature <= 30,
    reason: 'Tolerates drier conditions and slightly alkaline soil. Low water requirement.',
    sunlight: 6, type: 'Legume'
  },
  {
    name: 'Potato', emoji: '🥔',
    condition: v => v.ph >= 5.0 && v.ph <= 6.5 && v.moisture >= 45 && v.moisture <= 70 && v.temperature >= 15 && v.temperature <= 25 && v.potassium >= 50,
    reason: 'Loves acidic soil, cool temperatures, and high potassium for tuber development.',
    sunlight: 6, type: 'Vegetable'
  },
  {
    name: 'Banana', emoji: '🍌',
    condition: v => v.ph >= 5.5 && v.ph <= 7.0 && v.moisture >= 65 && v.temperature >= 22 && v.temperature <= 38 && v.humidity >= 65 && v.potassium >= 50,
    reason: 'Tropical fruit. Needs high humidity, warmth, and potassium-rich soil.',
    sunlight: 8, type: 'Fruit'
  },
  {
    name: 'Sunflower', emoji: '🌻',
    condition: v => v.ph >= 6.0 && v.ph <= 7.5 && v.moisture >= 30 && v.moisture <= 60 && v.temperature >= 18 && v.temperature <= 35,
    reason: 'Drought-tolerant and sun-loving. Grows well in wide pH range.',
    sunlight: 8, type: 'Oilseed'
  },
  {
    name: 'Cactus / Succulents', emoji: '🌵',
    condition: v => v.moisture < 25 && v.ph >= 6.0 && v.ph <= 8.0 && v.temperature >= 15,
    reason: 'Ideal for very dry, low-moisture soils. Minimal water requirement.',
    sunlight: 10, type: 'Succulent'
  },
  {
    name: 'Blueberry', emoji: '🫐',
    condition: v => v.ph >= 4.5 && v.ph <= 5.5 && v.moisture >= 50 && v.temperature >= 15 && v.temperature <= 28,
    reason: 'Requires strongly acidic soil. Cannot tolerate neutral or alkaline pH.',
    sunlight: 6, type: 'Fruit'
  },
  {
    name: 'Coffee', emoji: '☕',
    condition: v => v.ph >= 5.0 && v.ph <= 6.5 && v.moisture >= 55 && v.temperature >= 18 && v.temperature <= 28 && v.humidity >= 60,
    reason: 'Tropical highland crop. Prefers acidic, moist, well-drained soil.',
    sunlight: 5, type: 'Beverage Crop'
  },
  {
    name: 'Groundnut', emoji: '🥜',
    condition: v => v.ph >= 5.5 && v.ph <= 7.0 && v.moisture >= 35 && v.moisture <= 60 && v.temperature >= 22 && v.temperature <= 35 && v.phosphorus >= 25,
    reason: 'Legume that fixes nitrogen. Needs sandy soil, warmth, and moderate moisture.',
    sunlight: 8, type: 'Oilseed'
  },
  {
    name: 'Spinach', emoji: '🥬',
    condition: v => v.ph >= 6.5 && v.ph <= 7.5 && v.moisture >= 45 && v.temperature >= 8 && v.temperature <= 22 && v.nitrogen >= 35,
    reason: 'Cool-weather crop. Needs rich nitrogen and neutral pH for leafy growth.',
    sunlight: 4, type: 'Vegetable'
  },
];

function recommendPlants(v) {
  // Filter matching plants, return top 6
  const matched = PLANT_DATABASE.filter(p => p.condition(v));
  if (matched.length === 0) {
    // Fallback: score all and return top 3
    return scorePlants(v).slice(0, 3);
  }
  return matched.slice(0, 6);
}

// Fallback scoring: count how many conditions are "close"
function scorePlants(v) {
  return PLANT_DATABASE.map(p => {
    let score = 0;
    // Rough closeness scoring
    if (Math.abs(v.ph - 6.5) < 1.5) score++;
    if (v.moisture > 30) score++;
    if (v.temperature > 15 && v.temperature < 40) score++;
    return { ...p, score };
  }).sort((a, b) => b.score - a.score);
}

// ────────────────────────────────────────────────
// WATERING ADVICE — Based on moisture level
// ────────────────────────────────────────────────
function wateringAdvice(v) {
  let frequency, amount, note;
  if (v.moisture < 20) {
    frequency = 'Twice Daily';
    amount = '2–3 liters/m²';
    note = 'Soil is critically dry. Water immediately and set up a regular schedule.';
  } else if (v.moisture < 35) {
    frequency = 'Daily';
    amount = '1.5–2 liters/m²';
    note = 'Soil moisture is low. Water every morning before 10 AM for best absorption.';
  } else if (v.moisture < 55) {
    frequency = 'Every 2 Days';
    amount = '1–1.5 liters/m²';
    note = 'Moderate moisture. Monitor and water when the top 2cm of soil feels dry.';
  } else if (v.moisture < 75) {
    frequency = 'Twice Weekly';
    amount = '0.5–1 liter/m²';
    note = 'Soil has adequate moisture. Reduce watering to prevent overhydration.';
  } else {
    frequency = 'Weekly / None';
    amount = 'Skip or drain';
    note = 'Soil is near saturation. Ensure proper drainage. Avoid further watering.';
  }

  // Humidity adjustment note
  let humNote = '';
  if (v.humidity > 80) humNote = ' High ambient humidity reduces water evaporation.';
  else if (v.humidity < 30) humNote = ' Low humidity increases evaporation — water slightly more frequently.';

  return { frequency, amount, note: note + humNote };
}

// ────────────────────────────────────────────────
// FERTILIZER ADVICE — Based on NPK values
// ────────────────────────────────────────────────
function fertilizerAdvice(v) {
  const recs = [];

  // Nitrogen
  if (v.nitrogen < 20) {
    recs.push({ icon: '🟦', name: 'Urea (46-0-0)', detail: 'Apply 50 kg/ha. Nitrogen is critically low — essential for leaf and stem growth.', level: 'low', pct: (v.nitrogen/140)*100 });
  } else if (v.nitrogen < 50) {
    recs.push({ icon: '🟦', name: 'Urea or DAP', detail: 'Moderate nitrogen deficiency. Apply 25 kg/ha to boost vegetative growth.', level: 'mid', pct: (v.nitrogen/140)*100 });
  } else {
    recs.push({ icon: '🟦', name: 'Nitrogen — OK', detail: 'Nitrogen levels are adequate. No immediate supplementation needed.', level: 'ok', pct: (v.nitrogen/140)*100 });
  }

  // Phosphorus
  if (v.phosphorus < 20) {
    recs.push({ icon: '🟧', name: 'Single Super Phosphate', detail: 'Apply 30 kg/ha. Critical for root development and flowering.', level: 'low', pct: (v.phosphorus/145)*100 });
  } else if (v.phosphorus < 50) {
    recs.push({ icon: '🟧', name: 'DAP (18-46-0)', detail: 'Moderate phosphorus. Apply 15 kg/ha for healthy root growth.', level: 'mid', pct: (v.phosphorus/145)*100 });
  } else {
    recs.push({ icon: '🟧', name: 'Phosphorus — OK', detail: 'Phosphorus is sufficient. Root growth and flowering should be healthy.', level: 'ok', pct: (v.phosphorus/145)*100 });
  }

  // Potassium
  if (v.potassium < 30) {
    recs.push({ icon: '🟩', name: 'Muriate of Potash (MOP)', detail: 'Apply 40 kg/ha. Low potassium weakens disease resistance and fruit quality.', level: 'low', pct: (v.potassium/205)*100 });
  } else if (v.potassium < 80) {
    recs.push({ icon: '🟩', name: 'Sulphate of Potash (SOP)', detail: 'Borderline potassium. Light top-dressing improves crop quality.', level: 'mid', pct: (v.potassium/205)*100 });
  } else {
    recs.push({ icon: '🟩', name: 'Potassium — OK', detail: 'Good potassium levels. Plants should show strong stems and good yield.', level: 'ok', pct: (v.potassium/205)*100 });
  }

  // pH-based lime/sulfur suggestion
  if (v.ph < 5.5) {
    recs.push({ icon: '⚪', name: 'Agricultural Lime', detail: 'Apply 2 tons/ha to raise pH. Acidic soil reduces nutrient availability.', level: 'low', pct: (v.ph/14)*100 });
  } else if (v.ph > 8.0) {
    recs.push({ icon: '🟡', name: 'Elemental Sulfur', detail: 'Apply 500 kg/ha to lower pH. Alkaline soils cause iron/zinc deficiency.', level: 'low', pct: (v.ph/14)*100 });
  }

  return recs;
}

// ────────────────────────────────────────────────
// SOIL HEALTH SCORE — 0 to 100
// ────────────────────────────────────────────────
function calcHealthScore(v) {
  let score = 0;
  // pH scoring (optimal 6.0–7.0 = full marks)
  if (v.ph >= 6.0 && v.ph <= 7.0) score += 20;
  else if (v.ph >= 5.5 && v.ph <= 7.5) score += 14;
  else if (v.ph >= 5.0 && v.ph <= 8.0) score += 8;
  else score += 2;

  // Moisture (optimal 40–70)
  if (v.moisture >= 40 && v.moisture <= 70) score += 20;
  else if (v.moisture >= 30 && v.moisture <= 80) score += 12;
  else score += 4;

  // Nitrogen (optimal 40–100)
  if (v.nitrogen >= 40 && v.nitrogen <= 100) score += 15;
  else if (v.nitrogen >= 20 && v.nitrogen <= 120) score += 9;
  else score += 3;

  // Phosphorus (optimal 30–100)
  if (v.phosphorus >= 30 && v.phosphorus <= 100) score += 15;
  else if (v.phosphorus >= 15) score += 9;
  else score += 3;

  // Potassium (optimal 50–150)
  if (v.potassium >= 50 && v.potassium <= 150) score += 15;
  else if (v.potassium >= 25) score += 9;
  else score += 3;

  // Temperature (optimal 20–32)
  if (v.temperature >= 20 && v.temperature <= 32) score += 8;
  else if (v.temperature >= 12 && v.temperature <= 40) score += 5;
  else score += 1;

  // Humidity (optimal 50–80)
  if (v.humidity >= 50 && v.humidity <= 80) score += 7;
  else if (v.humidity >= 35 && v.humidity <= 90) score += 4;
  else score += 1;

  return Math.min(100, score);
}

function scoreDescription(score) {
  if (score >= 85) return '🌟 Excellent soil health! Ideal conditions for high-yield crops. Minimal intervention needed.';
  if (score >= 70) return '✅ Good soil health. Most crops will thrive with standard care.';
  if (score >= 55) return '🔶 Fair soil health. Some parameters need attention to maximize yield.';
  if (score >= 35) return '⚠️ Poor soil health. Significant deficiencies detected — take corrective action.';
  return '🚨 Critical soil condition. Immediate remediation is required before planting.';
}

// ────────────────────────────────────────────────
// RENDER DASHBOARD
// ────────────────────────────────────────────────
function renderDashboard() {
  if (!currentData) {
    document.getElementById('dashNoData').style.display = 'flex';
    document.getElementById('dashContent').style.display = 'none';
    return;
  }
  document.getElementById('dashNoData').style.display = 'none';
  document.getElementById('dashContent').style.display = 'block';

  // Stat Cards
  const stats = [
    { label: 'Moisture', value: currentData.moisture, unit: '%' },
    { label: 'pH Value', value: currentData.ph.toFixed(1), unit: '' },
    { label: 'Temperature', value: currentData.temperature, unit: '°C' },
    { label: 'Humidity', value: currentData.humidity, unit: '%' },
    { label: 'Nitrogen (N)', value: currentData.nitrogen, unit: ' kg/ha' },
    { label: 'Phosphorus (P)', value: currentData.phosphorus, unit: ' kg/ha' },
    { label: 'Potassium (K)', value: currentData.potassium, unit: ' kg/ha' },
    { label: 'Health Score', value: currentData.healthScore, unit: '/100' },
  ];

  const grid = document.getElementById('statGrid');
  grid.innerHTML = stats.map(s => `
    <div class="stat-card">
      <div class="stat-label">${s.label}</div>
      <div class="stat-value">${s.value}</div>
      <div class="stat-unit">${s.unit}</div>
    </div>
  `).join('');

  // Charts
  renderNPKChart();
  renderRadarChart();

  // Health Score
  const score = currentData.healthScore;
  document.getElementById('scoreValue').textContent = score;
  document.getElementById('scoreDescription').textContent = scoreDescription(score);
  // Colorize score circle
  const circle = document.getElementById('scoreCircle');
  if (score >= 70) circle.style.borderColor = 'var(--accent)';
  else if (score >= 50) circle.style.borderColor = 'var(--warn)';
  else circle.style.borderColor = 'var(--danger)';
}

function getChartColors() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    gridColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)',
    labelColor: isDark ? '#8a9a7a' : '#5a6e45',
    accent: '#7dc54c',
  };
}

function renderNPKChart() {
  const ctx = document.getElementById('npkChart');
  if (!ctx) return;
  const c = getChartColors();

  if (npkChartInstance) npkChartInstance.destroy();
  npkChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['Nitrogen (N)', 'Phosphorus (P)', 'Potassium (K)'],
      datasets: [{
        label: 'Value (kg/ha)',
        data: [currentData.nitrogen, currentData.phosphorus, currentData.potassium],
        backgroundColor: ['rgba(107,181,255,0.7)', 'rgba(255,160,100,0.7)', 'rgba(125,197,76,0.7)'],
        borderColor: ['#6bb5ff', '#ffa064', '#7dc54c'],
        borderWidth: 2,
        borderRadius: 8,
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, grid: { color: c.gridColor }, ticks: { color: c.labelColor } },
        x: { grid: { display: false }, ticks: { color: c.labelColor } }
      }
    }
  });
}

function renderRadarChart() {
  const ctx = document.getElementById('radarChart');
  if (!ctx) return;
  const c = getChartColors();

  // Normalize all values to 0–100 scale for radar
  const normalized = {
    Moisture: currentData.moisture,
    'pH (×7)': (currentData.ph / 14) * 100,
    Nitrogen: (currentData.nitrogen / 140) * 100,
    Phosphorus: (currentData.phosphorus / 145) * 100,
    Potassium: (currentData.potassium / 205) * 100,
    Temperature: (currentData.temperature / 50) * 100,
    Humidity: currentData.humidity,
  };

  if (radarChartInstance) radarChartInstance.destroy();
  radarChartInstance = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: Object.keys(normalized),
      datasets: [{
        label: 'Your Soil',
        data: Object.values(normalized),
        backgroundColor: 'rgba(125,197,76,0.15)',
        borderColor: '#7dc54c',
        pointBackgroundColor: '#7dc54c',
        borderWidth: 2,
      }]
    },
    options: {
      responsive: true,
      scales: {
        r: {
          min: 0, max: 100,
          grid: { color: c.gridColor },
          angleLines: { color: c.gridColor },
          pointLabels: { color: c.labelColor, font: { size: 11 } },
          ticks: { display: false }
        }
      },
      plugins: { legend: { display: false } }
    }
  });
}

// ────────────────────────────────────────────────
// RENDER RECOMMENDATIONS
// ────────────────────────────────────────────────
function renderRecommendations() {
  if (!currentData) {
    document.getElementById('recNoData').style.display = 'flex';
    document.getElementById('recContent').style.display = 'none';
    return;
  }
  document.getElementById('recNoData').style.display = 'none';
  document.getElementById('recContent').style.display = 'block';

  // Plants
  const plantGrid = document.getElementById('plantGrid');
  plantGrid.innerHTML = currentData.plants.map(p => `
    <div class="plant-card">
      <span class="plant-emoji">${p.emoji}</span>
      <div class="plant-name">${p.name}</div>
      <div class="plant-reason">${p.reason}</div>
      <span class="plant-badge">${p.type} • ${p.sunlight}h sun/day</span>
    </div>
  `).join('');

  // Watering
  const w = currentData.watering;
  document.getElementById('wateringCard').innerHTML = `
    <div class="water-item">
      <span class="label">Frequency</span>
      <span class="value">${w.frequency}</span>
    </div>
    <div class="water-item">
      <span class="label">Amount</span>
      <span class="value">${w.amount}</span>
    </div>
    <div class="water-item">
      <span class="label">Advisory</span>
      <span class="note">${w.note}</span>
    </div>
  `;

  // Fertilizers
  const fertGrid = document.getElementById('fertilizerGrid');
  fertGrid.innerHTML = currentData.fertilizers.map(f => `
    <div class="fert-card">
      <div class="fert-icon">${f.icon}</div>
      <div class="fert-name">${f.name}</div>
      <div class="fert-detail">${f.detail}</div>
      <div class="fert-level">
        <div class="fert-fill fill-${f.level}" style="width:${Math.max(4, f.pct)}%"></div>
      </div>
    </div>
  `).join('');

  // Sunlight
  const container = document.getElementById('sunlightContainer');
  container.innerHTML = currentData.plants.map(p => `
    <div class="sunlight-row">
      <span class="sunlight-plant-name">${p.emoji} ${p.name}</span>
      <div class="sunlight-track">
        <div class="sunlight-fill" style="width:${(p.sunlight/12)*100}%"></div>
      </div>
      <span class="sunlight-hours">${p.sunlight}h/day</span>
    </div>
  `).join('');
}

// ────────────────────────────────────────────────
// HISTORY (LOCAL STORAGE)
// ────────────────────────────────────────────────
const HISTORY_KEY = 'soilsense-history';

function saveToHistory(data) {
  let history = getHistory();
  // Save with timestamp
  history.unshift({
    timestamp: data.timestamp,
    moisture: data.moisture,
    ph: data.ph,
    nitrogen: data.nitrogen,
    phosphorus: data.phosphorus,
    potassium: data.potassium,
    temperature: data.temperature,
    humidity: data.humidity,
    healthScore: data.healthScore,
    topPlant: data.plants[0]?.name || '—'
  });
  // Keep last 30 entries
  history = history.slice(0, 30);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function getHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; }
  catch { return []; }
}

function clearHistory() {
  if (confirm('Clear all history? This cannot be undone.')) {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  }
}

function renderHistory() {
  const history = getHistory();

  if (history.length === 0) {
    document.getElementById('histNoData').style.display = 'flex';
    document.getElementById('histContent').style.display = 'none';
    return;
  }
  document.getElementById('histNoData').style.display = 'none';
  document.getElementById('histContent').style.display = 'block';

  renderHistoryChart(history);

  // List
  const list = document.getElementById('historyList');
  list.innerHTML = history.map(h => {
    const d = new Date(h.timestamp);
    const dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `
      <div class="history-item">
        <span class="hist-date">📅 ${dateStr}</span>
        <div class="hist-params">
          <span class="hist-param">💧 <span>${h.moisture}%</span></span>
          <span class="hist-param">⚗️ pH <span>${parseFloat(h.ph).toFixed(1)}</span></span>
          <span class="hist-param">🌡️ <span>${h.temperature}°C</span></span>
          <span class="hist-param">N <span>${h.nitrogen}</span></span>
          <span class="hist-param">P <span>${h.phosphorus}</span></span>
          <span class="hist-param">K <span>${h.potassium}</span></span>
          <span class="hist-param">Score <span>${h.healthScore}/100</span></span>
        </div>
        <span class="hist-plant">🌾 ${h.topPlant}</span>
      </div>
    `;
  }).join('');
}

function renderHistoryChart(history) {
  const ctx = document.getElementById('historyChart');
  if (!ctx) return;
  const c = getChartColors();

  // Reverse to show oldest to newest
  const rev = [...history].reverse();
  const labels = rev.map(h => {
    const d = new Date(h.timestamp);
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' +
           d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  });

  if (historyChartInstance) historyChartInstance.destroy();
  historyChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Moisture (%)',
          data: rev.map(h => h.moisture),
          borderColor: '#6bb5ff',
          backgroundColor: 'rgba(107,181,255,0.08)',
          borderWidth: 2,
          tension: 0.4, fill: true, pointRadius: 4,
        },
        {
          label: 'pH × 10',
          data: rev.map(h => (parseFloat(h.ph) * 10).toFixed(1)),
          borderColor: '#ffa064',
          backgroundColor: 'rgba(255,160,100,0.06)',
          borderWidth: 2,
          tension: 0.4, fill: false, pointRadius: 4,
        },
        {
          label: 'Health Score',
          data: rev.map(h => h.healthScore),
          borderColor: '#7dc54c',
          backgroundColor: 'rgba(125,197,76,0.08)',
          borderWidth: 2,
          tension: 0.4, fill: false, pointRadius: 4,
        }
      ]
    },
    options: {
      responsive: true,
      interaction: { intersect: false, mode: 'index' },
      scales: {
        y: { beginAtZero: true, grid: { color: c.gridColor }, ticks: { color: c.labelColor } },
        x: { grid: { display: false }, ticks: { color: c.labelColor, maxRotation: 45 } }
      },
      plugins: {
        legend: {
          labels: { color: c.labelColor, boxWidth: 12, font: { size: 11 } }
        }
      }
    }
  });
}
