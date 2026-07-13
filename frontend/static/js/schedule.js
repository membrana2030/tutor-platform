// Schedule page logic

let currentUser = null;
let allLessons = [];

// Initialize page
async function initSchedule() {
    protectPage();
    currentUser = getCurrentUser();

    await loadLessons();
    setupEventListeners();
}

// Load lessons from API
async function loadLessons() {
    try {
        const response = await apiRequest('/api/lessons');
        const data = await response.json();

        allLessons = data.lessons || [];
        renderLessons(allLessons);
    } catch (error) {
        console.error('Failed to load lessons:', error);
        showError('Не удалось загрузить уроки');
    }
}

// Render lessons list
function renderLessons(lessons) {
    const container = document.getElementById('lessons-list');

    if (lessons.length === 0) {
        container.innerHTML = '<p class="empty-state">Пока нет запланированных уроков</p>';
        return;
    }

    container.innerHTML = lessons.map(lesson => {
        const date = new Date(lesson.scheduled_at);
        const dateStr = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
        const timeStr = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const endTime = new Date(date.getTime() + lesson.duration_minutes * 60000);
        const endTimeStr = endTime.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

        const statusClass = lesson.status === 'scheduled' ? 'upcoming' : lesson.status;
        const statusText = {
            completed: 'Проведён',
            cancelled: 'Отменён',
            missed: lesson.charged ? 'Пропущен (списан)' : 'Пропущен',
            scheduled: 'Предстоит'
        }[lesson.status] || lesson.status;

        return `
            <div class="lesson-card ${statusClass}">
                <div class="lesson-time">
                    <span class="date">${dateStr}</span>
                    <span class="time">${timeStr} - ${endTimeStr}</span>
                    ${lesson.is_recurring ? '<span style="background: #10b981; color: white; padding: 0.25rem 0.5rem; border-radius: 0.25rem; font-size: 0.75rem; margin-left: 0.5rem;">🔁 Повтор</span>' : ''}
                </div>
                <div class="lesson-info">
                    <h3>${lesson.title}</h3>
                    <p>${lesson.description || ''}</p>
                    ${currentUser.role === 'tutor' ?
                        `<p class="student-name">Ученик: ${lesson.student?.full_name || 'N/A'}</p>` :
                        `<p class="student-name">Репетитор: ${lesson.tutor?.full_name || 'N/A'}</p>`
                    }
                    <span class="lesson-status status-${lesson.status}">${statusText}</span>
                </div>
                <div class="lesson-actions">
                    ${currentUser.role === 'tutor' ? `
                        ${lesson.status === 'scheduled' ? `
                            <button class="btn btn-sm btn-primary" onclick="completeLesson(${lesson.id})">✓ Проведён</button>
                            <button class="btn btn-sm btn-secondary" onclick="missLesson(${lesson.id})">Пропущен</button>
                            <button class="btn btn-sm btn-danger" onclick="cancelLesson(${lesson.id})">Отменить</button>
                            ${lesson.is_recurring ? `
                                <button class="btn btn-sm btn-danger" onclick="cancelRecurringLessons('${lesson.recurring_group_id}')">Отменить всю серию</button>
                            ` : ''}
                        ` : `
                            <button class="btn btn-sm btn-danger" onclick="deleteLesson(${lesson.id})" title="Удалить запись насовсем">🗑 Удалить</button>
                        `}
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// Setup event listeners
function setupEventListeners() {
    // Add lesson button (only for tutors)
    const addBtn = document.getElementById('add-lesson-btn');
    if (currentUser.role === 'tutor' && addBtn) {
        addBtn.addEventListener('click', showCreateLessonModal);
    } else if (addBtn) {
        addBtn.style.display = 'none';
    }

    const exportBtn = document.getElementById('export-ical-btn');
    if (exportBtn) {
        exportBtn.addEventListener('click', exportIcal);
    }

    // Filter buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            filterLessons(e.target.textContent);
        });
    });
}

// Filter lessons
function filterLessons(filter) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekEnd = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());

    let filtered = allLessons;

    if (filter === 'Сегодня') {
        filtered = allLessons.filter(l => {
            const lessonDate = new Date(l.scheduled_at);
            return lessonDate >= today && lessonDate < new Date(today.getTime() + 24 * 60 * 60 * 1000);
        });
        renderLessons(filtered);
    } else if (filter === 'Неделя') {
        // Show calendar week view
        renderCalendarView(allLessons, 'week');
    } else if (filter === 'Месяц') {
        // Show calendar month view
        renderCalendarView(allLessons, 'month');
    } else {
        // "Все" - show list view
        renderLessons(filtered);
    }
}

// Create lesson modal (simplified inline version)
function showCreateLessonModal() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content">
            <h2>Создать урок</h2>
            <form id="create-lesson-form">
                <div class="form-group">
                    <label>Название</label>
                    <input type="text" name="title" required>
                </div>
                <div class="form-group">
                    <label>Описание</label>
                    <textarea name="description"></textarea>
                </div>
                <div class="form-group">
                    <label>Ученик</label>
                    <select name="student_id" required id="student-select">
                        <option value="">Загрузка...</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Дата и время</label>
                    <input type="datetime-local" name="scheduled_at" required>
                </div>
                <div class="form-group">
                    <label>Длительность (минут)</label>
                    <input type="number" name="duration_minutes" value="60" required>
                </div>
                <div class="form-group">
                    <label style="display: flex; align-items: center; gap: 0.5rem;">
                        <input type="checkbox" name="is_recurring" id="is-recurring-checkbox">
                        Повторяющееся расписание (каждую неделю)
                    </label>
                </div>
                <div class="form-group" id="recurring-options" style="display: none;">
                    <label>Создать на сколько недель вперёд?</label>
                    <input type="number" name="weeks_ahead" value="12" min="1" max="52">
                    <small style="color: #6b7280;">Будут созданы уроки на выбранное количество недель</small>
                </div>
                <div class="form-actions">
                    <button type="submit" class="btn btn-primary">Создать</button>
                    <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);

    // Load students
    loadStudentsForSelect();

    // Toggle recurring options
    document.getElementById('is-recurring-checkbox').addEventListener('change', (e) => {
        document.getElementById('recurring-options').style.display = e.target.checked ? 'block' : 'none';
    });

    // Form submission
    document.getElementById('create-lesson-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await createLesson(new FormData(e.target));
    });
}

// Load students for select dropdown
async function loadStudentsForSelect() {
    try {
        const response = await apiRequest('/api/my-students');
        const data = await response.json();

        const select = document.getElementById('student-select');
        select.innerHTML = data.students.map(s =>
            `<option value="${s.id}">${s.full_name} (@${s.username})</option>`
        ).join('');

        if (data.students.length === 0) {
            select.innerHTML = '<option value="">Нет учеников</option>';
        }
    } catch (error) {
        console.error('Failed to load students:', error);
    }
}

// Create lesson
async function createLesson(formData) {
    const isRecurring = formData.get('is_recurring') === 'on';
    const weeksAhead = isRecurring ? parseInt(formData.get('weeks_ahead')) : 1;

    const data = {
        title: formData.get('title'),
        description: formData.get('description'),
        student_id: parseInt(formData.get('student_id')),
        scheduled_at: new Date(formData.get('scheduled_at')).toISOString(),
        duration_minutes: parseInt(formData.get('duration_minutes')),
        is_recurring: isRecurring,
        weeks_ahead: weeksAhead
    };

    try {
        const response = await apiRequest('/api/lessons', {
            method: 'POST',
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal();
            await loadLessons();
            if (isRecurring) {
                showSuccess(`Создано ${weeksAhead} уроков на ${weeksAhead} недель`);
            } else {
                showSuccess('Урок создан');
            }
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка создания урока');
        }
    } catch (error) {
        console.error('Failed to create lesson:', error);
        showError('Ошибка соединения');
    }
}

// Close modal
function closeModal() {
    const modal = document.querySelector('.modal');
    if (modal) {
        modal.remove();
    }
}

// Mark lesson as completed (uses up one prepaid lesson)
async function completeLesson(id) {
    const confirmed = await showConfirm('Отметить урок как проведённый? С баланса ученика спишется 1 оплаченный урок.', 'Завершение урока');
    if (!confirmed) return;

    try {
        const response = await apiRequest(`/api/lessons/${id}/complete`, { method: 'PATCH' });
        if (response.ok) {
            const data = await response.json();
            await loadLessons();
            showSuccess(`Урок завершён. Остаток оплаченных уроков: ${data.balance}`);
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка завершения урока');
        }
    } catch (error) {
        showError('Ошибка соединения');
    }
}
window.completeLesson = completeLesson;

// Mark lesson as missed by the student (optionally charge it)
async function missLesson(id) {
    const confirmed = await showConfirm('Отметить урок как пропущенный учеником?', 'Пропуск урока');
    if (!confirmed) return;
    const charge = await showConfirm(
        'Списать этот урок с баланса ученика? (обычно — да, если пропуск без предупреждения)',
        'Списание урока'
    );

    try {
        const response = await apiRequest(`/api/lessons/${id}/miss?charge=${charge}`, { method: 'PATCH' });
        if (response.ok) {
            const data = await response.json();
            await loadLessons();
            showSuccess(charge
                ? `Пропуск отмечен, урок списан. Остаток: ${data.balance}`
                : 'Пропуск отмечен, урок не списан');
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка');
        }
    } catch (error) {
        showError('Ошибка соединения');
    }
}
window.missLesson = missLesson;

// Permanently delete a lesson record
async function deleteLesson(id) {
    const confirmed = await showConfirm(
        'Удалить запись об уроке насовсем? Это действие нельзя отменить.',
        'Удаление урока'
    );
    if (!confirmed) return;

    try {
        const response = await apiRequest(`/api/lessons/${id}?hard=true`, { method: 'DELETE' });
        if (response.ok) {
            await loadLessons();
            showSuccess('Урок удалён');
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка удаления');
        }
    } catch (error) {
        showError('Ошибка соединения');
    }
}
window.deleteLesson = deleteLesson;

// Download schedule as .ics
async function exportIcal() {
    try {
        const response = await fetch(`/api/schedule.ics?token=${getToken()}`);
        if (!response.ok) {
            showError('Не удалось экспортировать расписание');
            return;
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'schedule.ics';
        a.click();
        URL.revokeObjectURL(url);
        showSuccess('Файл скачан — откройте его в Google/Apple календаре');
    } catch (error) {
        showError('Ошибка соединения');
    }
}

// Cancel lesson
async function cancelLesson(id) {
    const confirmed = await showConfirm('Вы уверены, что хотите отменить этот урок?', 'Отмена урока');
    if (!confirmed) return;

    showLoading('Отмена урока...');

    try {
        const response = await apiRequest(`/api/lessons/${id}`, {
            method: 'DELETE'
        });

        hideLoading();

        if (response.ok) {
            await loadLessons();
            showSuccess('Урок отменён');
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка отмены урока');
        }
    } catch (error) {
        hideLoading();
        console.error('Failed to cancel lesson:', error);
        showError('Ошибка соединения');
    }
}

// Cancel all recurring lessons
async function cancelRecurringLessons(recurringGroupId) {
    const confirmed = await showConfirm(
        'Вы уверены, что хотите отменить ВСЕ будущие уроки из этой серии?',
        'Отмена повторяющихся уроков'
    );
    if (!confirmed) return;

    showLoading('Отмена уроков...');

    try {
        const response = await apiRequest(`/api/lessons/recurring/${recurringGroupId}`, {
            method: 'DELETE'
        });

        hideLoading();

        if (response.ok) {
            await loadLessons();
            showSuccess('Все повторяющиеся уроки отменены');
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка отмены уроков');
        }
    } catch (error) {
        hideLoading();
        console.error('Failed to cancel recurring lessons:', error);
        showError('Ошибка соединения');
    }
}

// Make function available globally
window.cancelRecurringLessons = cancelRecurringLessons;

// Edit lesson
async function editLesson(id) {
    await showInfo('Функция редактирования в разработке');
    // TODO: Similar to create modal but with existing data
}

// Initialize on load
document.addEventListener('DOMContentLoaded', initSchedule);
