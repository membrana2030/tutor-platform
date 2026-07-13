// Calendar view for schedule

let calendarLessons = [];
let currentCalendarDate = new Date();
let calendarViewMode = 'week'; // 'week' or 'month'

// Render calendar view
function renderCalendarView(lessons, viewMode = 'week') {
    calendarLessons = lessons;
    calendarViewMode = viewMode;
    currentCalendarDate = new Date();

    const container = document.getElementById('lessons-list');

    if (viewMode === 'week') {
        container.innerHTML = renderWeekCalendar();
    } else if (viewMode === 'month') {
        container.innerHTML = renderMonthCalendar();
    }

    attachCalendarEventListeners();
}

// Render week calendar
function renderWeekCalendar() {
    const startOfWeek = getStartOfWeek(currentCalendarDate);
    const days = [];

    for (let i = 0; i < 7; i++) {
        const day = new Date(startOfWeek);
        day.setDate(startOfWeek.getDate() + i);
        days.push(day);
    }

    const weekHtml = `
        <div class="calendar-header">
            <button class="btn btn-sm" onclick="previousWeek()">← Предыдущая</button>
            <h3>${formatWeekRange(days[0], days[6])}</h3>
            <button class="btn btn-sm" onclick="nextWeek()">Следующая →</button>
        </div>
        <div class="calendar-grid week-grid">
            ${days.map(day => renderDayCard(day)).join('')}
        </div>
    `;

    return weekHtml;
}

// Render month calendar
function renderMonthCalendar() {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    // Get first day of calendar (may be from previous month)
    const startDay = new Date(firstDay);
    startDay.setDate(1 - firstDay.getDay() + (firstDay.getDay() === 0 ? -6 : 1));

    const days = [];
    const currentDay = new Date(startDay);

    // Generate 6 weeks
    for (let i = 0; i < 42; i++) {
        days.push(new Date(currentDay));
        currentDay.setDate(currentDay.getDate() + 1);
    }

    const monthName = firstDay.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });

    const monthHtml = `
        <div class="calendar-header">
            <button class="btn btn-sm" onclick="previousMonth()">← Предыдущий</button>
            <h3>${monthName.charAt(0).toUpperCase() + monthName.slice(1)}</h3>
            <button class="btn btn-sm" onclick="nextMonth()">Следующий →</button>
        </div>
        <div class="calendar-weekdays">
            <div>Пн</div>
            <div>Вт</div>
            <div>Ср</div>
            <div>Чт</div>
            <div>Пт</div>
            <div>Сб</div>
            <div>Вс</div>
        </div>
        <div class="calendar-grid month-grid">
            ${days.map(day => renderMonthDayCard(day, month)).join('')}
        </div>
    `;

    return monthHtml;
}

// Render day card for week view
function renderDayCard(day) {
    const dayLessons = getLessonsForDay(day);
    const isToday = isSameDay(day, new Date());
    const dayName = day.toLocaleDateString('ru-RU', { weekday: 'short' });
    const dayNumber = day.getDate();
    const monthName = day.toLocaleDateString('ru-RU', { month: 'short' });

    return `
        <div class="calendar-day-card ${isToday ? 'today' : ''}" onclick="showDayDetails('${day.toISOString()}')">
            <div class="day-header">
                <div class="day-name">${dayName}</div>
                <div class="day-date">${dayNumber} ${monthName}</div>
            </div>
            <div class="day-lessons-count">
                ${dayLessons.length > 0 ? `
                    <span class="lessons-badge">${dayLessons.length} ${pluralizeLessons(dayLessons.length)}</span>
                ` : '<span class="no-lessons">Нет уроков</span>'}
            </div>
            <div class="day-lessons-preview">
                ${dayLessons.slice(0, 3).map(lesson => `
                    <div class="lesson-preview">
                        ${new Date(lesson.scheduled_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })} - ${lesson.title}
                    </div>
                `).join('')}
                ${dayLessons.length > 3 ? `<div class="more-lessons">+${dayLessons.length - 3} ещё</div>` : ''}
            </div>
        </div>
    `;
}

// Render day card for month view
function renderMonthDayCard(day, currentMonth) {
    const dayLessons = getLessonsForDay(day);
    const isToday = isSameDay(day, new Date());
    const isCurrentMonth = day.getMonth() === currentMonth;
    const dayNumber = day.getDate();

    return `
        <div class="calendar-month-day ${isToday ? 'today' : ''} ${!isCurrentMonth ? 'other-month' : ''}"
             onclick="showDayDetails('${day.toISOString()}')">
            <div class="month-day-number">${dayNumber}</div>
            ${dayLessons.length > 0 ? `
                <div class="month-day-indicator">${dayLessons.length}</div>
            ` : ''}
        </div>
    `;
}

// Show detailed view for a specific day
window.showDayDetails = function(dateStr) {
    const date = new Date(dateStr);
    const dayLessons = getLessonsForDay(date);

    if (dayLessons.length === 0) {
        showInfo('В этот день нет запланированных уроков');
        return;
    }

    const dateFormatted = date.toLocaleDateString('ru-RU', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

    const modal = document.createElement('div');
    modal.className = 'modal notification-modal';
    modal.innerHTML = `
        <div class="modal-overlay" onclick="closeModal()"></div>
        <div class="modal-content" style="max-width: 700px;">
            <div class="notification-header">
                <h3>Уроки на ${dateFormatted}</h3>
            </div>
            <div class="notification-body">
                <div class="day-lessons-full">
                    ${dayLessons.map(lesson => renderLessonCard(lesson)).join('')}
                </div>
            </div>
            <div class="notification-footer">
                <button class="btn btn-primary" onclick="closeModal()">Закрыть</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    window.closeModal = function() {
        modal.remove();
        delete window.closeModal;
    };
};

// Render lesson card for modal
function renderLessonCard(lesson) {
    const date = new Date(lesson.scheduled_at);
    const timeStr = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const endTime = new Date(date.getTime() + lesson.duration_minutes * 60000);
    const endTimeStr = endTime.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

    const statusClass = lesson.status === 'completed' ? 'completed' :
                        lesson.status === 'cancelled' ? 'cancelled' : 'upcoming';

    return `
        <div class="lesson-card-compact ${statusClass}">
            <div class="lesson-time-compact">${timeStr} - ${endTimeStr}</div>
            <div class="lesson-info-compact">
                <h4>${lesson.title}</h4>
                <p>${lesson.description || ''}</p>
                ${lesson.student ? `<small>Ученик: ${lesson.student.full_name}</small>` : ''}
            </div>
            ${lesson.status === 'scheduled' ? `
                <div class="lesson-actions-compact">
                    <button class="btn btn-sm" onclick="startLesson(${lesson.id}); closeModal();">Начать</button>
                </div>
            ` : ''}
        </div>
    `;
}

// Helper functions
function getLessonsForDay(day) {
    return calendarLessons.filter(lesson => {
        const lessonDate = new Date(lesson.scheduled_at);
        return isSameDay(lessonDate, day);
    });
}

function isSameDay(date1, date2) {
    return date1.getFullYear() === date2.getFullYear() &&
           date1.getMonth() === date2.getMonth() &&
           date1.getDate() === date2.getDate();
}

function getStartOfWeek(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is sunday
    return new Date(d.setDate(diff));
}

function formatWeekRange(start, end) {
    const startStr = start.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    const endStr = end.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${startStr} — ${endStr}`;
}

function pluralizeLessons(count) {
    if (count % 10 === 1 && count % 100 !== 11) return 'урок';
    if ([2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100)) return 'урока';
    return 'уроков';
}

// Navigation functions
window.previousWeek = function() {
    currentCalendarDate.setDate(currentCalendarDate.getDate() - 7);
    renderCalendarView(calendarLessons, 'week');
};

window.nextWeek = function() {
    currentCalendarDate.setDate(currentCalendarDate.getDate() + 7);
    renderCalendarView(calendarLessons, 'week');
};

window.previousMonth = function() {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() - 1);
    renderCalendarView(calendarLessons, 'month');
};

window.nextMonth = function() {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() + 1);
    renderCalendarView(calendarLessons, 'month');
};

function attachCalendarEventListeners() {
    // Event listeners are attached via onclick in HTML
}
