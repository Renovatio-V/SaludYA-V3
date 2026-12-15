// ============================================
//   SaludYa! - Dashboard JS
// ============================================

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth();
  if (!user) return;

  // Display user name
  const nameEl = document.getElementById('userName');
  if (nameEl) nameEl.textContent = user.name || user.username;

  renderNextAppointment();

  // Logout button
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', logout);
  }

  // Animate cards staggered
  const cards = document.querySelectorAll('.menu-card');
  cards.forEach((card, i) => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(16px)';
    setTimeout(() => {
      card.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
      card.style.opacity = '1';
      card.style.transform = 'translateY(0)';
    }, 100 + i * 100);
  });

  function renderNextAppointment() {
    const appointments = Store.get('appointments') || [];
    const now = new Date();
    const upcoming = appointments
      .filter(apt => apt.status === 'pending' || apt.status === 'confirmed')
      .map(apt => {
        const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(apt.date);
        const timeParts = apt.time ? /^(\d{1,2}):(\d{1,2})$/.exec(apt.time) : null;
        if (!dateParts || (apt.time && (!timeParts || +timeParts[1] > 23 || +timeParts[2] > 59))) {
          console.warn('Se omitió una cita con fecha u hora inválida.');
          return null;
        }

        const date = new Date(+dateParts[1], +dateParts[2] - 1, +dateParts[3],
          timeParts ? +timeParts[1] : 23, timeParts ? +timeParts[2] : 59,
          timeParts ? 0 : 59, timeParts ? 0 : 999);
        if (date.getFullYear() !== +dateParts[1] || date.getMonth() !== +dateParts[2] - 1 || date.getDate() !== +dateParts[3]) {
          console.warn('Se omitió una cita con fecha u hora inválida.');
          return null;
        }
        return { appointment: apt, date };
      })
      .filter(item => item && item.date >= now)
      .sort((a, b) => a.date - b.date)[0];

    if (!upcoming) return;

    const apt = upcoming.appointment;
    document.getElementById('nextAppointmentEmpty').hidden = true;
    document.getElementById('nextAppointmentDetails').hidden = false;
    document.getElementById('nextAppointmentSpecialty').textContent = apt.specialty;
    document.getElementById('nextAppointmentDate').textContent =
      `${formatDate(apt.date)} · ${apt.time || 'Hora por confirmar'}`;
    const status = document.getElementById('nextAppointmentStatus');
    status.classList.add(apt.status === 'pending' ? 'badge-pending' : 'badge-confirmed');
    status.textContent = apt.status === 'pending' ? 'Pendiente' : 'Confirmada';
  }
});
