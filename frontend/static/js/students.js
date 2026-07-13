// Students page (tutor only): notes, balance, quick stats

async function initStudents() {
    protectPage();
    const user = getCurrentUser();
    if (user.role !== 'tutor') {
        window.location.href = '/dashboard';
        return;
    }

    let stats;
    try {
        const response = await apiRequest('/api/stats');
        stats = await response.json();
    } catch (error) {
        showError('Не удалось загрузить учеников');
        return;
    }

    renderStudents(stats.students);
}

function renderStudents(students) {
    const list = document.getElementById('students-list');

    if (!students.length) {
        list.innerHTML = `
            <div class="dashboard-card">
                <p class="empty-state">Пока нет учеников.<br>
                Поделитесь invite-кодом с главной страницы — ученик введёт его при привязке.</p>
            </div>
        `;
        return;
    }

    list.innerHTML = students.map(s => `
        <div class="dashboard-card student-card">
            <div class="student-card-header">
                <h3>${s.full_name}</h3>
                <div class="balance-controls">
                    <span title="Оплаченные уроки">💳 <strong id="balance-${s.id}">${s.balance}</strong> ур.</span>
                    <button class="btn btn-sm btn-secondary" onclick="adjustBalance(${s.id}, 1)">+1</button>
                    <button class="btn btn-sm btn-secondary" onclick="adjustBalance(${s.id}, -1)">−1</button>
                    <button class="btn btn-sm btn-secondary" onclick="adjustBalancePrompt(${s.id})">±N</button>
                </div>
            </div>
            <p class="student-card-stats">
                📝 Домашки: ${s.homework_submitted}/${s.homework_assigned} сдано
                (${s.homework_graded} проверено) &nbsp;·&nbsp;
                🎯 Цели: ${s.goals_completed}/${s.goals_total}
            </p>
            <div class="rate-row">
                <label for="rate-${s.id}">💰 Ставка:</label>
                <input type="number" id="rate-${s.id}" min="0" step="50" value="${s.rate}">
                <span>₽/урок</span>
                <button class="btn btn-sm btn-secondary" onclick="saveRate(${s.id})">Сохранить</button>
                <span class="rate-earned">Заработано с этого ученика: <strong>${s.earned.toLocaleString('ru-RU')} ₽</strong></span>
            </div>
            <div class="note-block">
                <label>🔒 Приватная заметка <small>(видна только вам)</small></label>
                <textarea id="note-${s.id}" rows="3"
                          placeholder="Сильные и слабые стороны, что повторить, особенности..."></textarea>
                <div class="note-actions">
                    <span class="note-status" id="note-status-${s.id}"></span>
                    <button class="btn btn-sm btn-primary" onclick="saveNote(${s.id})">Сохранить</button>
                </div>
            </div>
        </div>
    `).join('');

    // Load existing notes
    students.forEach(async s => {
        const r = await apiRequest(`/api/students/${s.id}/note`);
        if (r.ok) {
            const d = await r.json();
            document.getElementById(`note-${s.id}`).value = d.content || '';
        }
    });
}

async function adjustBalance(studentId, delta) {
    const r = await apiRequest(`/api/students/${studentId}/balance/adjust`, {
        method: 'POST',
        body: JSON.stringify({ delta })
    });
    if (r.ok) {
        const d = await r.json();
        document.getElementById(`balance-${studentId}`).textContent = d.balance;
    } else {
        showError('Не удалось изменить баланс');
    }
}
window.adjustBalance = adjustBalance;

async function adjustBalancePrompt(studentId) {
    const value = prompt('На сколько уроков изменить баланс? (например 8 или -3)');
    const delta = parseInt(value);
    if (!delta) return;
    await adjustBalance(studentId, delta);
}
window.adjustBalancePrompt = adjustBalancePrompt;

async function saveRate(studentId) {
    const rate = parseInt(document.getElementById(`rate-${studentId}`).value);
    if (isNaN(rate) || rate < 0) {
        showError('Укажите корректную ставку');
        return;
    }
    const r = await apiRequest(`/api/students/${studentId}/rate`, {
        method: 'POST',
        body: JSON.stringify({ rate })
    });
    if (r.ok) {
        showSuccess(`Ставка сохранена: ${rate} ₽/урок`);
    } else {
        showError('Не удалось сохранить ставку');
    }
}
window.saveRate = saveRate;

async function saveNote(studentId) {
    const content = document.getElementById(`note-${studentId}`).value;
    const status = document.getElementById(`note-status-${studentId}`);
    const r = await apiRequest(`/api/students/${studentId}/note`, {
        method: 'PUT',
        body: JSON.stringify({ content })
    });
    if (r.ok) {
        status.textContent = 'Сохранено ✓';
        setTimeout(() => { status.textContent = ''; }, 2000);
    } else {
        showError('Не удалось сохранить заметку');
    }
}
window.saveNote = saveNote;

document.addEventListener('DOMContentLoaded', initStudents);
