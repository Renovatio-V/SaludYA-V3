const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function element() {
  return {
    value: '', hidden: false, textContent: '', innerHTML: '', children: [],
    classList: { contains: () => false, add() {}, remove() {}, toggle() {} },
    setAttribute(name, value) { this[name] = value; },
    addEventListener(name, callback) { this[name] = callback; },
    appendChild(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    querySelector() { return null; }
  };
}

function loadScript(filename, extra = {}) {
  const nodes = {};
  const document = {
    getElementById(id) { return nodes[id] || (nodes[id] = element()); },
    querySelectorAll() { return []; },
    createElement() { return element(); },
    addEventListener(name, callback) { this[name] = callback; }
  };
  const context = vm.createContext({ document, console, ...extra });
  const source = fs.readFileSync(path.join(__dirname, '..', 'js', filename), 'utf8');
  vm.runInContext(source, context);
  return { context, nodes, document };
}

test('calendar shows upcoming active appointments and respects status filters', () => {
  const { context, nodes } = loadScript('citas.js', { formatDate: date => date });
  vm.runInContext(`
    const now = new Date();
    calendarMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const today = localDateKey(now);
    const yesterday = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    appointments = [
      { date: today, status: 'pending', specialty: 'Upcoming', time: '' },
      { date: today, status: 'cancelled', specialty: 'Cancelled', time: '' },
      { date: yesterday, status: 'confirmed', specialty: 'Past', time: '' }
    ];
    calendarView = true;
    renderCalendar();
    renderAppointments();
  `, context);
  assert.equal(nodes.calendarGrid.children.filter(day => day.className === 'calendar-day has-appointments').length, 1);
  assert.match(nodes.citasList.innerHTML, /Upcoming/);
  assert.doesNotMatch(nodes.citasList.innerHTML, /Cancelled|Past/);
  vm.runInContext("currentFilter = 'confirmed'; renderCalendar(); renderAppointments();", context);
  assert.equal(nodes.calendarGrid.children.filter(day => day.className === 'calendar-day has-appointments').length, 0);
  assert.match(nodes.citasList.innerHTML, /No hay próximas citas/);
});

test('history search combines inclusive dates and preserves prescription search', () => {
  const records = [
    { name: 'Consulta', date: '2026-03-20', specialty: 'Cardiología' },
    { name: 'Otra', date: '2026-04-15', specialty: 'General' }
  ];
  const prescriptions = [{ medication: 'Vitamina', doctor: 'Doctor' }];
  const { context, nodes, document } = loadScript('historial.js', {
    Store: { get: key => key === 'medical_records' ? records : prescriptions }
  });
  document.getElementById('historySearch').value = 'cardiologia';
  document.getElementById('historyFrom').value = '2026-03-20';
  document.getElementById('historyTo').value = '2026-03-20';
  context.renderRecords = values => { context.filteredRecords = values; };
  context.renderPrescriptions = values => { context.filteredPrescriptions = values; };
  vm.runInContext('applyHistoryFilters()', context);
  assert.equal(context.filteredRecords.length, 1);
  document.getElementById('historyFrom').value = '2026-04-01';
  vm.runInContext('applyHistoryFilters()', context);
  assert.equal(nodes.historyDateMessage.hidden, false);
  assert.equal(context.filteredRecords.length, 0);
  nodes.prescriptionsTab.classList.contains = () => true;
  nodes.historySearch.value = 'vitamina';
  vm.runInContext('applyHistoryFilters()', context);
  assert.equal(nodes.historyDates.hidden, true);
  assert.equal(context.filteredPrescriptions.length, 1);
});

test('profile completion tracks valid current values without saving', () => {
  let saved = false;
  const { nodes, document } = loadScript('perfil.js', {
    requireAuth: () => ({ name: 'Test' }),
    Store: { set() { saved = true; } },
    isValidEmail: value => /^[^@]+@[^@]+\.[^@]+$/.test(value)
  });
  document.DOMContentLoaded();
  assert.equal(nodes.profileProgress.value, 17);
  nodes.email.value = 'invalid';
  nodes.email.input();
  assert.equal(nodes.profileProgress.value, 17);
  for (const [id, value] of Object.entries({
    email: 'test@example.invalid', phone: '123', birthdate: '2000-01-01', address: 'Test', bloodType: 'O+'
  })) {
    nodes[id].value = value;
    nodes[id].input();
  }
  assert.equal(nodes.profileProgress.value, 100);
  assert.equal(saved, false);
});
