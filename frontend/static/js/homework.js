// Homework page logic

let currentUser = null;
let allHomework = [];

// Initialize page
async function initHomework() {
    protectPage();
    currentUser = getCurrentUser();

    if (currentUser.role === 'tutor') {
        await loadTutorHomework();
    } else {
        await loadStudentHomework();
    }

    setupEventListeners();
}

// Load homework for tutor
async function loadTutorHomework() {
    try {
        const response = await apiRequest('/api/homework');
        const data = await response.json();

        allHomework = data.homework || [];
        renderHomework(allHomework);
    } catch (error) {
        console.error('Failed to load homework:', error);
        showError('Не удалось загрузить домашние задания');
    }
}

// Load homework for student
async function loadStudentHomework() {
    try {
        const response = await apiRequest('/api/homework');
        const data = await response.json();

        allHomework = data.homework || [];
        renderHomework(allHomework);
    } catch (error) {
        console.error('Failed to load homework:', error);
        showError('Не удалось загрузить домашние задания');
    }
}

// Render homework list
function renderHomework(homework) {
    const container = document.getElementById('homework-list');

    if (homework.length === 0) {
        container.innerHTML = '<p class="empty-state">Пока нет домашних заданий</p>';
        return;
    }

    container.innerHTML = homework.map(hw => {
        const dueDate = new Date(hw.due_date);
        const dueDateStr = dueDate.toLocaleDateString('ru-RU', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });

        const isOverdue = dueDate < new Date();
        const statusClass = isOverdue ? 'overdue' : 'active';
        const statusText = isOverdue ? 'Просрочено' : 'Активное';

        return `
            <div class="homework-card ${statusClass}">
                <div class="homework-header">
                    <h3>${hw.title}</h3>
                    <span class="homework-badge badge-${statusClass}">${statusText}</span>
                </div>
                <div class="homework-meta">
                    <p><strong>Описание:</strong> ${hw.description || 'Нет описания'}</p>
                    <p><strong>Срок:</strong> ${dueDateStr}</p>
                    <p><strong>Создано:</strong> ${new Date(hw.created_at).toLocaleDateString('ru-RU')}</p>
                </div>
                <div class="homework-actions">
                    ${currentUser.role === 'tutor' ? `
                        <button class="btn btn-sm btn-secondary" onclick="viewHomework(${hw.id})">Посмотреть</button>
                        <button class="btn btn-sm btn-danger" onclick="deleteHomework(${hw.id})">Удалить</button>
                    ` : `
                        <button class="btn btn-sm btn-primary" onclick="submitHomework(${hw.id})">Сдать работу</button>
                        <button class="btn btn-sm btn-secondary" onclick="viewHomework(${hw.id})">Подробнее</button>
                    `}
                </div>
            </div>
        `;
    }).join('');
}

// Setup event listeners
function setupEventListeners() {
    // Create homework button (only for tutors)
    const createBtn = document.getElementById('create-homework-btn');
    if (currentUser.role === 'tutor' && createBtn) {
        createBtn.addEventListener('click', showCreateHomeworkModal);
    } else if (createBtn) {
        createBtn.style.display = 'none';
    }

    // Tab buttons (for future filtering)
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            // TODO: Filter homework by status
        });
    });
}

// Show create homework modal
async function showCreateHomeworkModal() {
    // Load students first
    let students = [];
    try {
        const response = await apiRequest('/api/my-students');
        const data = await response.json();
        students = data.students || [];
    } catch (error) {
        console.error('Failed to load students:', error);
    }

    if (students.length === 0) {
        alert('У вас пока нет учеников. Поделитесь своим invite-кодом с учениками.');
        return;
    }

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content">
            <h2>Создать домашнее задание</h2>
            <form id="create-homework-form">
                <div class="form-group">
                    <label>Название</label>
                    <input type="text" name="title" required placeholder="Квадратные уравнения">
                </div>
                <div class="form-group">
                    <label>Описание</label>
                    <textarea name="description" rows="5" required placeholder="Решить задачи 1-10 из учебника"></textarea>
                </div>
                <div class="form-group">
                    <label>Назначить ученикам</label>
                    <div style="max-height: 200px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 0.375rem; padding: 0.5rem;">
                        ${students.map(s => `
                            <label style="display: block; padding: 0.5rem; cursor: pointer;">
                                <input type="checkbox" name="student_ids" value="${s.id}" checked>
                                ${s.full_name} (@${s.username})
                            </label>
                        `).join('')}
                    </div>
                </div>
                <div class="form-group">
                    <label>Срок сдачи</label>
                    <input type="datetime-local" name="due_date" required>
                </div>
                <div class="form-actions">
                    <button type="submit" class="btn btn-primary">Создать</button>
                    <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);

    // Form submission
    document.getElementById('create-homework-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await createHomework(new FormData(e.target));
    });
}

// Create homework
async function createHomework(formData) {
    // Get selected student IDs
    const studentIds = [];
    const checkboxes = document.querySelectorAll('input[name="student_ids"]:checked');
    checkboxes.forEach(cb => studentIds.push(parseInt(cb.value)));

    if (studentIds.length === 0) {
        showError('Выберите хотя бы одного ученика');
        return;
    }

    const data = {
        title: formData.get('title'),
        description: formData.get('description'),
        due_date: new Date(formData.get('due_date')).toISOString(),
        student_ids: studentIds
    };

    try {
        const response = await apiRequest('/api/homework', {
            method: 'POST',
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal();
            await loadTutorHomework();
            showSuccess('Домашнее задание создано');
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка создания задания');
        }
    } catch (error) {
        console.error('Failed to create homework:', error);
        showError('Ошибка соединения');
    }
}

// View homework details
async function viewHomework(id) {
    await showInfo('Функция просмотра в разработке');
    // TODO: Show homework details modal with submissions
}

// Submit homework (for students)
async function submitHomework(id) {
    await showInfo('Функция сдачи работы в разработке');
    // TODO: Show submission form modal
}

// Delete homework
async function deleteHomework(id) {
    const confirmed = await showConfirm(
        'Вы уверены, что хотите удалить это домашнее задание?',
        'Удаление задания'
    );
    if (!confirmed) return;

    showLoading('Удаление...');

    try {
        const response = await apiRequest(`/api/homework/${id}`, {
            method: 'DELETE'
        });

        hideLoading();

        if (response.ok) {
            await loadTutorHomework();
            showSuccess('Домашнее задание удалено');
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка удаления');
        }
    } catch (error) {
        hideLoading();
        console.error('Failed to delete homework:', error);
        showError('Ошибка соединения');
    }
}

// Close modal
function closeModal() {
    const modal = document.querySelector('.modal:not(.notification-modal)');
    if (modal) {
        modal.remove();
    }
}

// Initialize on load
document.addEventListener('DOMContentLoaded', initHomework);
