/* ==========================================================================
   Vaishali's 2027 Planner — Utilities (Dates in Asia/Kolkata, Currency, UI)
   ========================================================================== */

export const TIMEZONE = 'Asia/Kolkata';

/** Generate a unique ID with optional prefix. */
export function uid(prefix = 'rec') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Escape HTML special characters to prevent XSS. */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Return today's YYYY-MM-DD string in Asia/Kolkata (or configured timezone). */
export function getTodayISO(tz = TIMEZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/** Return current time HH:MM in Asia/Kolkata. */
export function getNowTime(tz = TIMEZONE) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

/** Parse YYYY-MM-DD into a UTC Date at noon to avoid DST/offset shifts. */
export function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

/** Format Date (UTC noon) back to YYYY-MM-DD. */
export function toISODate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Add days to a YYYY-MM-DD string. */
export function addDaysISO(iso, days) {
  const dt = parseISODate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toISODate(dt);
}

/** Get weekday index (0 = Sunday .. 6 = Saturday) for YYYY-MM-DD. */
export function getWeekdayIndex(iso) {
  return parseISODate(iso).getUTCDay();
}

/** Get start of week (YYYY-MM-DD) given weekStart ('monday' | 'sunday'). */
export function getWeekStartISO(iso, weekStart = 'monday') {
  const day = getWeekdayIndex(iso);
  const startIdx = weekStart === 'sunday' ? 0 : 1;
  const diff = (day - startIdx + 7) % 7;
  return addDaysISO(iso, -diff);
}

/** Format YYYY-MM-DD for display. */
export function formatDateLong(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(parseISODate(iso));
}

export function formatDateShort(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parseISODate(iso));
}

export function formatMonthYear(year, monthIndex) {
  const dt = new Date(Date.UTC(year, monthIndex, 15, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Exact integer paise/cents arithmetic for currency safety. */
export function toMinorUnits(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromMinorUnits(minor) {
  return (minor / 100).toFixed(2);
}

export function formatCurrency(amountOrMinor, currency = 'INR', isMinor = false) {
  const value = isMinor ? amountOrMinor / 100 : Number(amountOrMinor || 0);
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: value % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `₹${value.toFixed(2)}`;
  }
}

/** Show a brief non-intrusive toast notification. */
export function showToast(message, type = 'info') {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.type = type;
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 180ms ease';
    setTimeout(() => el.remove(), 200);
  }, 2800);
}

/** Native <dialog> modal helpers with light-dismiss fallback and returnValue reset. */
let dialogInitialized = false;

function initDialogFallbacks() {
  if (dialogInitialized) return;
  dialogInitialized = true;

  const appDialog = document.getElementById('app-dialog');
  const closeBtn = document.getElementById('app-dialog-close');
  if (appDialog && closeBtn) {
    closeBtn.addEventListener('click', () => appDialog.close('cancel'));
    appDialog.addEventListener('close', () => {
      appDialog.returnValue = '';
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = appDialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      appDialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e); });
      appDialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e)) appDialog.close('cancel');
      });
    }
  }
}

export function openModal(title, bodyHtml, onMount) {
  initDialogFallbacks();
  const dialog = document.getElementById('app-dialog');
  const titleEl = document.getElementById('app-dialog-title');
  const bodyEl = document.getElementById('app-dialog-body');
  if (!dialog || !titleEl || !bodyEl) return;

  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  dialog.returnValue = '';
  dialog.showModal();
  if (typeof onMount === 'function') {
    onMount(bodyEl, dialog);
  }
}

export function closeModal() {
  const dialog = document.getElementById('app-dialog');
  if (dialog && dialog.open) {
    dialog.close();
  }
}

export function confirmAction(message, title = 'Please Confirm', okLabel = 'Delete') {
  return new Promise((resolve) => {
    const dialog = document.getElementById('confirm-dialog');
    const titleEl = document.getElementById('confirm-dialog-title');
    const msgEl = document.getElementById('confirm-dialog-message');
    const okBtn = document.getElementById('confirm-dialog-ok');
    if (!dialog || !titleEl || !msgEl || !okBtn) {
      resolve(false);
      return;
    }
    titleEl.textContent = title;
    msgEl.textContent = message;
    okBtn.textContent = okLabel;
    dialog.returnValue = '';

    const onClose = () => {
      const confirmed = dialog.returnValue === 'confirm';
      dialog.returnValue = '';
      dialog.removeEventListener('close', onClose);
      resolve(confirmed);
    };
    dialog.addEventListener('close', onClose);
    dialog.showModal();
  });
}

/** Compress an uploaded image file to a manageable Blob (max 1200px, JPEG/WebP). */
export function compressImageFile(file, maxDim = 1200, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file.'));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error('Image is larger than 12 MB. Please choose a smaller file.'));
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Could not process image.'));
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image.'));
    };
    img.src = url;
  });
}

/** Generate and download a standard .ics calendar file with a 15-min alarm. */
export function downloadICS({ title, description = '', date, startTime = '', endTime = '' }) {
  if (!title || !date) {
    showToast('Please enter a title and date first.');
    return;
  }
  const cleanDate = date.replace(/-/g, '');
  const escICS = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  let dtStartLine = `DTSTART;VALUE=DATE:${cleanDate}`;
  let dtEndLine = `DTEND;VALUE=DATE:${addDaysISO(date, 1).replace(/-/g, '')}`;

  if (startTime) {
    const startClean = startTime.replace(/:/g, '').padEnd(6, '0').slice(0, 6);
    dtStartLine = `DTSTART;TZID=Asia/Kolkata:${cleanDate}T${startClean}`;
    if (endTime) {
      const endClean = endTime.replace(/:/g, '').padEnd(6, '0').slice(0, 6);
      dtEndLine = `DTEND;TZID=Asia/Kolkata:${cleanDate}T${endClean}`;
    } else {
      const [hh, mm] = startTime.split(':').map(Number);
      const endH = String((hh + 1) % 24).padStart(2, '0');
      const endM = String(mm || 0).padStart(2, '0');
      dtEndLine = `DTEND;TZID=Asia/Kolkata:${cleanDate}T${endH}${endM}00`;
    }
  }

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//2027 Planner//EN',
    'BEGIN:VEVENT',
    `UID:${uid('ics')}@2027planner.local`,
    `DTSTAMP:${stamp}`,
    dtStartLine,
    dtEndLine,
    `SUMMARY:${escICS(title)}`,
    `DESCRIPTION:${escICS(description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escICS(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'reminder'}-${date}.ics`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Calendar reminder (.ics) downloaded');
}

/** Open Google Calendar with event/task details pre-filled (1-tap save on phone). */
export function openGoogleCalendarLink({ title, description = '', date, startTime = '', endTime = '', recurrence = 'none' }) {
  if (!title || !date) {
    showToast('Please enter a title and date first.');
    return;
  }
  const cleanDate = date.replace(/-/g, '');
  let datesParam = `${cleanDate}/${addDaysISO(date, 1).replace(/-/g, '')}`;

  if (startTime) {
    const startClean = startTime.replace(/:/g, '').padEnd(6, '0').slice(0, 6);
    let endClean;
    if (endTime) {
      endClean = endTime.replace(/:/g, '').padEnd(6, '0').slice(0, 6);
    } else {
      const [hh, mm] = startTime.split(':').map(Number);
      const endH = String((hh + 1) % 24).padStart(2, '0');
      const endM = String(mm || 0).padStart(2, '0');
      endClean = `${endH}${endM}00`;
    }
    datesParam = `${cleanDate}T${startClean}/${cleanDate}T${endClean}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: datesParam,
    ctz: TIMEZONE,
  });
  if (description) params.set('details', description);
  if (recurrence && recurrence !== 'none') {
    params.set('recur', `RRULE:FREQ=${recurrence.toUpperCase()}`);
  }

  window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, '_blank', 'noopener');
}
