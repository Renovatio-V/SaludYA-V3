// ============================================
//   SaludYa! - Citas (Appointments) JS
// ============================================

'use strict';

const SPECIALTIES = [
  'Medicina General', 'Pediatría', 'Cardiología',
  'Dermatología', 'Ginecología', 'Neurología',
  'Ortopedia', 'Oftalmología', 'Otorrinolaringología',
  'Psiquiatría', 'Endocrinología', 'Urología'
];

let appointments = [];
let currentFilter = 'all';
let showingForm = false;
let pendingCancelAptId = null;
let calendarView = false;
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = null;

document.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth();
  if (!user) return;

  // Load data
  appointments = Store.get('appointments') || getSampleAppointments();
  Store.set('appointments', appointments);

  // Populate specialty select
  const specialtySelect = document.getElementById('specialty');
  SPECIALTIES.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s; opt.textContent = s;
    specialtySelect.appendChild(opt);
  });

  // Set default date to today
  const dateInput = document.getElementById('aptDate');
  const today = new Date().toISOString().split('T')[0];
  dateInput.min = today;
  dateInput.value = today;

  // UI refs
  const newBtn    = document.getElementById('newAptBtn');
  const cancelBtn = document.getElementById('cancelFormBtn');
  const form      = document.getElementById('citaForm');
  const layout    = document.getElementById('citasLayout');
  const cancelAptDialog = document.getElementById('cancelAptDialog');
  const keepAptBtn = document.getElementById('keepAptBtn');
  const confirmCancelAptBtn = document.getElementById('confirmCancelAptBtn');

  keepAptBtn.addEventListener('click', () => cancelAptDialog.close());
  cancelAptDialog.addEventListener('close', () => { pendingCancelAptId = null; });
  confirmCancelAptBtn.addEventListener('click', () => {
    const apt = appointments.find(a => a.id === pendingCancelAptId);
    cancelAptDialog.close();
    if (!apt) return;
    apt.status = 'cancelled';
    save();
  });

  // Filter pills
  document.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentFilter = pill.dataset.filter;
      renderAppointments();
      if (calendarView) renderCalendar();
    });
  });

  const listViewBtn = document.getElementById('listViewBtn');
  const calendarViewBtn = document.getElementById('calendarViewBtn');
  function setCalendarView(enabled) {
    calendarView = enabled;
    document.getElementById('appointmentCalendar').hidden = !enabled;
    listViewBtn.classList.toggle('active', !enabled);
    calendarViewBtn.classList.toggle('active', enabled);
    listViewBtn.setAttribute('aria-pressed', String(!enabled));
    calendarViewBtn.setAttribute('aria-pressed', String(enabled));
    if (enabled) renderCalendar();
    renderAppointments();
  }
  listViewBtn.addEventListener('click', () => setCalendarView(false));
  calendarViewBtn.addEventListener('click', () => setCalendarView(true));
  document.getElementById('previousMonth').addEventListener('click', () => changeCalendarMonth(-1));
  document.getElementById('nextMonth').addEventListener('click', () => changeCalendarMonth(1));

  // Show / hide form
  newBtn.addEventListener('click', () => {
    showingForm = true;
    layout.classList.remove('form-hidden');
    newBtn.style.display = 'none';
    document.getElementById('citaForm').reset();
    document.getElementById('aptDate').value = today;
    document.getElementById('patientName').value = user.name || user.username;
  });

  cancelBtn.addEventListener('click', hideForm);

  function hideForm() {
    showingForm = false;
    layout.classList.add('form-hidden');
    newBtn.style.display = '';
  }

  // Submit form
  form.addEventListener('submit', (e) => {
    e.preventDefault();

    const name      = document.getElementById('patientName').value.trim();
    const date      = document.getElementById('aptDate').value;
    const hourH     = document.getElementById('aptHour').value;
    const hourM     = document.getElementById('aptMin').value;
    const specialty = document.getElementById('specialty').value;
    const reason    = document.getElementById('reason').value.trim();

    if (!name || !date || !specialty) {
      showToast('Complete los campos obligatorios', 'error'); return;
    }

    const time = hourH && hourM ? `${hourH}:${hourM}` : '';

    const apt = {
      id: generateId(),
      patientName: name,
      date, time, specialty, reason,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    appointments.unshift(apt);
    Store.set('appointments', appointments);
    if (calendarView) {
      const [year, month] = date.split('-').map(Number);
      calendarMonth = new Date(year, month - 1, 1);
      selectedCalendarDate = date;
      renderCalendar();
    }
    updateFilterCounts();
    renderAppointments();
    hideForm();
    showToast('Cita creada exitosamente', 'success');
  });

  updateFilterCounts();
  renderAppointments();
});

function updateFilterCounts() {
  const counts = {
    all:       appointments.length,
    pending:   appointments.filter(a => a.status === 'pending').length,
    confirmed: appointments.filter(a => a.status === 'confirmed').length,
    completed: appointments.filter(a => a.status === 'completed').length,
  };
  document.getElementById('countAll').textContent       = counts.all;
  document.getElementById('countPending').textContent   = counts.pending;
  document.getElementById('countConfirmed').textContent = counts.confirmed;
  document.getElementById('countCompleted').textContent = counts.completed;
}

function renderAppointments() {
  const list = document.getElementById('citasList');
  let filtered = currentFilter === 'all'
    ? appointments
    : appointments.filter(a => a.status === currentFilter);

  if (calendarView) {
    const monthKey = localDateKey(calendarMonth).slice(0, 7);
    const today = localDateKey(new Date());
    filtered = filtered.filter(a =>
      (a.status === 'pending' || a.status === 'confirmed') &&
      a.date >= today && a.date.startsWith(monthKey) &&
      (!selectedCalendarDate || a.date === selectedCalendarDate)
    ).slice().sort((a, b) => a.date.localeCompare(b.date) ||
      (a.time || '99:99').localeCompare(b.time || '99:99', undefined, { numeric: true }));
  }

  if (filtered.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
            <line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/>
            <line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
        </div>
        <p class="empty-state__title">${calendarView ? 'No hay próximas citas para esta selección' : 'No hay citas programadas'}</p>
        <p class="empty-state__text">${calendarView ? 'Prueba otro día, mes o filtro de estado.' : 'Comienza creando tu primera cita'}</p>
      </div>`;
    return;
  }

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function changeCalendarMonth(offset) {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + offset, 1);
    selectedCalendarDate = null;
    renderCalendar();
    renderAppointments();
  }

  function renderCalendar() {
    const grid = document.getElementById('calendarGrid');
    const today = localDateKey(new Date());
    const monthKey = localDateKey(calendarMonth).slice(0, 7);
    const counts = new Map();
    appointments.forEach(apt => {
      if ((apt.status === 'pending' || apt.status === 'confirmed') &&
          (currentFilter === 'all' || apt.status === currentFilter) &&
          apt.date >= today && apt.date.startsWith(monthKey)) {
        counts.set(apt.date, (counts.get(apt.date) || 0) + 1);
      }
    });

    document.getElementById('calendarTitle').textContent =
      calendarMonth.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
    document.getElementById('calendarSelection').textContent = selectedCalendarDate
      ? `Citas del ${formatDate(selectedCalendarDate)}. Selecciona de nuevo para ver todo el mes.`
      : 'Mostrando las próximas citas de este mes.';
    grid.replaceChildren();

    const firstDay = (calendarMonth.getDay() + 6) % 7;
    for (let i = 0; i < firstDay; i++) {
      const blank = document.createElement('span');
      blank.setAttribute('aria-hidden', 'true');
      grid.appendChild(blank);
    }
    const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day);
      const dateKey = localDateKey(date);
      const count = counts.get(dateKey) || 0;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'calendar-day' + (count ? ' has-appointments' : '');
      button.textContent = day;
      button.setAttribute('aria-label', `${formatDate(dateKey)}: ${count} ${count === 1 ? 'cita' : 'citas'}`);
      button.setAttribute('aria-pressed', String(selectedCalendarDate === dateKey));
      button.addEventListener('click', () => {
        selectedCalendarDate = selectedCalendarDate === dateKey ? null : dateKey;
        renderCalendar();
        renderAppointments();
        const selectedButton = grid.querySelector(`[aria-label^="${formatDate(dateKey)}:"]`);
        if (selectedButton) selectedButton.focus();
      });
      grid.appendChild(button);
    }
  }

  list.innerHTML = filtered.map(apt => `
    <div class="cita-item" id="apt-${apt.id}">
      <div class="cita-item__header">
        <div>
          <div class="cita-item__title">${apt.specialty}</div>
          <div class="cita-item__meta">
            <span class="cita-item__meta-item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              ${formatDate(apt.date)}
            </span>
            ${apt.time ? `
            <span class="cita-item__meta-item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
              </svg>
              ${apt.time}
            </span>` : ''}
            <span class="cita-item__meta-item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
              </svg>
              ${apt.patientName}
            </span>
          </div>
        </div>
        <span class="badge ${getBadgeClass(apt.status)}">${getStatusLabel(apt.status)}</span>
      </div>
      ${apt.reason ? `<div class="cita-item__reason">${apt.reason}</div>` : ''}
      <div class="cita-item__actions">
        ${apt.status === 'pending' ? `
          <button class="btn btn-sm btn-accent" onclick="confirmApt('${apt.id}')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
            Confirmar
          </button>` : ''}
        ${apt.status !== 'completed' && apt.status !== 'cancelled' ? `
          <button class="btn btn-sm btn-destructive" onclick="cancelApt('${apt.id}')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
            Cancelar
          </button>` : ''}
      </div>
    </div>
  `).join('');
}

function confirmApt(id) {
  const apt = appointments.find(a => a.id === id);
  if (apt) { apt.status = 'confirmed'; save(); }
}

function cancelApt(id) {
  if (!appointments.some(a => a.id === id)) return;
  pendingCancelAptId = id;
  document.getElementById('cancelAptDialog').showModal();
}

function save() {
  Store.set('appointments', appointments);
  updateFilterCounts();
  renderAppointments();
  if (calendarView) renderCalendar();
  showToast('Estado actualizado', 'success');
}

function getBadgeClass(status) {
  const map = { pending: 'badge-pending', confirmed: 'badge-confirmed', completed: 'badge-completed', cancelled: 'badge-cancelled' };
  return map[status] || '';
}

function getStatusLabel(status) {
  const map = { pending: 'Pendiente', confirmed: 'Confirmada', completed: 'Completada', cancelled: 'Cancelada' };
  return map[status] || status;
}

function getSampleAppointments() {
  return [
    { id: generateId(), patientName: 'Juan Pérez Martínez', date: '2026-06-15', time: '10:30', specialty: 'Medicina General', reason: 'Consulta de rutina anual', status: 'confirmed', createdAt: new Date().toISOString() },
    { id: generateId(), patientName: 'Juan Pérez Martínez', date: '2026-06-22', time: '14:00', specialty: 'Cardiología', reason: 'Control de presión arterial', status: 'pending', createdAt: new Date().toISOString() }
  ];
}
