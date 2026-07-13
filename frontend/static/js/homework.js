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
        let statusClass = isOverdue ? 'overdue' : 'active';
        let statusText = isOverdue ? 'Просрочено' : 'Активное';

        // Student sees their submission status instead
        if (currentUser.role === 'student' && hw.submission) {
            statusClass = 'active';
            statusText = hw.submission.grade
                ? `Оценка: ${hw.submission.grade}`
                : 'Сдано, ждёт проверки';
        }

        const tutorCounts = currentUser.role === 'tutor'
            ? `<p><strong>Сдали:</strong> ${hw.submitted_count} из ${hw.assigned_count}
               (проверено: ${hw.graded_count})</p>`
            : '';

        const attachmentsLine = (hw.attachments || []).length
            ? `<p><strong>Файлы:</strong> ${hw.attachments.map(a =>
                `<a href="#" onclick="downloadFile(${a.id}, '${escapeAttr(a.original_name)}'); return false;">📎 ${a.original_name}</a>`
              ).join(', ')}</p>`
            : '';

        return `
            <div class="homework-card ${statusClass}">
                <div class="homework-header">
                    <h3>${hw.title}</h3>
                    <span class="homework-badge badge-${statusClass}">${statusText}</span>
                </div>
                <div class="homework-meta">
                    <p><strong>Описание:</strong> ${hw.description || 'Нет описания'}</p>
                    <p><strong>Срок:</strong> ${dueDateStr}</p>
                    ${tutorCounts}
                    ${attachmentsLine}
                </div>
                <div class="homework-actions">
                    ${currentUser.role === 'tutor' ? `
                        <button class="btn btn-sm btn-primary" onclick="viewHomework(${hw.id})">Работы учеников</button>
                        <button class="btn btn-sm btn-danger" onclick="deleteHomework(${hw.id})">Удалить</button>
                    ` : `
                        <button class="btn btn-sm btn-primary" onclick="submitHomework(${hw.id})">
                            ${hw.submission ? (hw.submission.grade ? 'Посмотреть работу' : 'Изменить работу') : 'Сдать работу'}
                        </button>
                    `}
                </div>
            </div>
        `;
    }).join('');
}

// Escape a string for use inside a JS string in an HTML attribute
function escapeAttr(text) {
    return String(text).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

// Download attachment with auth header
async function downloadFile(id, name) {
    try {
        const response = await apiRequest(`/api/files/${id}`);
        if (!response.ok) {
            showError('Не удалось скачать файл');
            return;
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error('Download failed:', error);
        showError('Ошибка скачивания');
    }
}
window.downloadFile = downloadFile;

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
                <div class="form-group">
                    <label>Файлы задания (фото, PDF — можно несколько)</label>
                    <input type="file" id="create-hw-files" multiple
                           accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.txt,.zip">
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
            const created = await response.json();

            // Upload attached files (photos, PDFs) to the new homework
            const filesInput = document.getElementById('create-hw-files');
            let uploaded = 0;
            if (filesInput && filesInput.files.length) {
                for (const file of filesInput.files) {
                    if (await uploadFileTo(`/api/homework/${created.id}/files`, file)) {
                        uploaded++;
                    }
                }
            }

            closeModal();
            await loadTutorHomework();
            showSuccess(uploaded
                ? `Задание создано, файлов прикреплено: ${uploaded}`
                : 'Домашнее задание создано');
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка создания задания');
        }
    } catch (error) {
        console.error('Failed to create homework:', error);
        showError('Ошибка соединения');
    }
}

// View submissions (tutor)
async function viewHomework(id) {
    let data;
    try {
        const response = await apiRequest(`/api/homework/${id}/submissions`);
        data = await response.json();
    } catch (error) {
        showError('Не удалось загрузить работы');
        return;
    }

    const submittedIds = new Set(data.submissions.map(s => s.student_id));
    const notSubmitted = data.assigned_students.filter(s => !submittedIds.has(s.id));

    const submissionCards = data.submissions.map(s => `
        <div class="homework-card" style="margin-bottom: 1rem;">
            <div class="homework-header">
                <h4>${s.student_name}</h4>
                <span class="homework-badge badge-${s.grade ? 'active' : 'overdue'}">
                    ${s.grade ? `Оценка: ${s.grade}` : 'Не проверено'}
                </span>
            </div>
            <p style="white-space: pre-wrap; margin: 0.5rem 0;">${escapeHtmlHw(s.content)}</p>
            ${s.attachments.length ? `<p>${s.attachments.map(a =>
                `<a href="#" onclick="downloadFile(${a.id}, '${escapeAttr(a.original_name)}'); return false;">📎 ${a.original_name}</a>`
            ).join(', ')}</p>` : ''}
            <p><small>Сдано: ${new Date(s.submitted_at).toLocaleString('ru-RU')}</small></p>
            ${s.feedback ? `<p><strong>Комментарий:</strong> ${escapeHtmlHw(s.feedback)}</p>` : ''}
            <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem;">
                <input type="text" id="grade-${s.id}" placeholder="Оценка (напр. 5)"
                       value="${s.grade || ''}" style="width: 130px;">
                <input type="text" id="feedback-${s.id}" placeholder="Комментарий"
                       value="${s.feedback ? escapeAttr(s.feedback) : ''}" style="flex: 1;">
                <button class="btn btn-sm btn-primary" onclick="gradeSubmission(${s.id}, ${id})">Оценить</button>
            </div>
        </div>
    `).join('');

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 700px; max-height: 85vh; overflow-y: auto;">
            <h2>Работы: ${data.homework.title}</h2>
            <div class="form-group">
                <label>Прикрепить файл к заданию (увидят все ученики)</label>
                <input type="file" id="hw-file-input">
                <button class="btn btn-sm btn-secondary" onclick="uploadHomeworkFile(${id})" style="margin-top: 0.5rem;">Загрузить</button>
            </div>
            <hr style="margin: 1rem 0;">
            ${submissionCards || '<p class="empty-state">Пока никто не сдал работу</p>'}
            ${notSubmitted.length ? `<p><strong>Не сдали:</strong> ${notSubmitted.map(s => s.full_name).join(', ')}</p>` : ''}
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Закрыть</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// Grade a submission (tutor)
async function gradeSubmission(submissionId, homeworkId) {
    const grade = document.getElementById(`grade-${submissionId}`).value.trim();
    const feedback = document.getElementById(`feedback-${submissionId}`).value.trim();
    if (!grade) {
        showError('Укажите оценку');
        return;
    }

    try {
        const response = await apiRequest(`/api/submissions/${submissionId}/grade`, {
            method: 'POST',
            body: JSON.stringify({ grade, feedback: feedback || null })
        });
        if (response.ok) {
            showSuccess('Оценка сохранена');
            closeModal();
            await viewHomework(homeworkId);
            await loadTutorHomework();
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка сохранения оценки');
        }
    } catch (error) {
        showError('Ошибка соединения');
    }
}
window.gradeSubmission = gradeSubmission;

// Upload a file to homework (tutor)
async function uploadHomeworkFile(homeworkId) {
    const input = document.getElementById('hw-file-input');
    if (!input.files.length) {
        showError('Выберите файл');
        return;
    }
    const ok = await uploadFileTo(`/api/homework/${homeworkId}/files`, input.files[0]);
    if (ok) {
        showSuccess('Файл прикреплён');
        input.value = '';
        await loadTutorHomework();
    }
}
window.uploadHomeworkFile = uploadHomeworkFile;

// Shared multipart upload helper
async function uploadFileTo(url, file) {
    const formData = new FormData();
    formData.append('file', file);
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${getToken()}` },
            body: formData
        });
        if (response.ok) return true;
        const error = await response.json();
        showError(error.detail || 'Ошибка загрузки файла');
        return false;
    } catch (error) {
        showError('Ошибка соединения');
        return false;
    }
}

// Submit homework (student)
async function submitHomework(id) {
    const hw = allHomework.find(h => h.id === id);
    if (!hw) return;
    const sub = hw.submission;
    const graded = sub && sub.grade;

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 600px; max-height: 85vh; overflow-y: auto;">
            <h2>${hw.title}</h2>
            <p style="white-space: pre-wrap;">${escapeHtmlHw(hw.description || '')}</p>
            ${(hw.attachments || []).length ? `<p><strong>Файлы задания:</strong> ${hw.attachments.map(a =>
                `<a href="#" onclick="downloadFile(${a.id}, '${escapeAttr(a.original_name)}'); return false;">📎 ${a.original_name}</a>`
            ).join(', ')}</p>` : ''}
            <hr style="margin: 1rem 0;">
            ${graded ? `
                <p><strong>Оценка:</strong> ${sub.grade}</p>
                ${sub.feedback ? `<p><strong>Комментарий репетитора:</strong> ${escapeHtmlHw(sub.feedback)}</p>` : ''}
                <p style="white-space: pre-wrap;"><strong>Ваш ответ:</strong><br>${escapeHtmlHw(sub.content)}</p>
            ` : `
                <div class="form-group">
                    <label>Ваш ответ</label>
                    <textarea id="submission-content" rows="6" placeholder="Решение, ответы, комментарии...">${sub ? escapeHtmlHw(sub.content) : ''}</textarea>
                </div>
                <button class="btn btn-primary" onclick="saveSubmission(${id})">${sub ? 'Обновить ответ' : 'Сдать работу'}</button>
            `}
            <div id="submission-files-section" style="margin-top: 1rem;">
                ${sub ? renderSubmissionFiles(sub, graded) : '<p><small>Файлы можно прикрепить после отправки ответа</small></p>'}
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Закрыть</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function renderSubmissionFiles(sub, graded) {
    const files = (sub.attachments || []).map(a =>
        `<a href="#" onclick="downloadFile(${a.id}, '${escapeAttr(a.original_name)}'); return false;">📎 ${a.original_name}</a>`
    ).join(', ');
    return `
        ${files ? `<p><strong>Мои файлы:</strong> ${files}</p>` : ''}
        ${graded ? '' : `
            <input type="file" id="sub-file-input">
            <button class="btn btn-sm btn-secondary" onclick="uploadSubmissionFile(${sub.id})" style="margin-top: 0.5rem;">Прикрепить файл</button>
        `}
    `;
}

// Save student's answer
async function saveSubmission(homeworkId) {
    const content = document.getElementById('submission-content').value.trim();
    if (!content) {
        showError('Напишите ответ');
        return;
    }

    try {
        const response = await apiRequest(`/api/homework/${homeworkId}/submit`, {
            method: 'POST',
            body: JSON.stringify({ content })
        });
        if (response.ok) {
            showSuccess('Работа отправлена');
            closeModal();
            await loadStudentHomework();
            submitHomework(homeworkId); // reopen with file upload available
        } else {
            const error = await response.json();
            showError(error.detail || 'Ошибка отправки');
        }
    } catch (error) {
        showError('Ошибка соединения');
    }
}
window.saveSubmission = saveSubmission;

// Upload a file to own submission (student)
async function uploadSubmissionFile(submissionId) {
    const input = document.getElementById('sub-file-input');
    if (!input.files.length) {
        showError('Выберите файл');
        return;
    }
    const ok = await uploadFileTo(`/api/submissions/${submissionId}/files`, input.files[0]);
    if (ok) {
        showSuccess('Файл прикреплён');
        const hwId = allHomework.find(h => h.submission && h.submission.id === submissionId)?.id;
        await loadStudentHomework();
        closeModal();
        if (hwId) submitHomework(hwId);
    }
}
window.uploadSubmissionFile = uploadSubmissionFile;

// Local HTML escape (homework page)
function escapeHtmlHw(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
}
window.viewHomework = viewHomework;
window.submitHomework = submitHomework;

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
