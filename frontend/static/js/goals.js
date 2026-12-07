// Goals page logic

let currentUser = null;
let allStudents = [];
let selectedStudentId = null;

// Initialize page
async function initGoals() {
    protectPage();
    currentUser = getCurrentUser();

    if (currentUser.role === 'tutor') {
        await loadStudents();
        setupStudentSelector();
    } else {
        await loadStudentGoals(currentUser.id);
    }

    setupEventListeners();
}

// Load students for tutor
async function loadStudents() {
    try {
        const response = await apiRequest('/api/my-students');
        const data = await response.json();

        allStudents = data.students || [];

        if (allStudents.length > 0) {
            selectedStudentId = allStudents[0].id;
            await loadStudentGoals(selectedStudentId);
        } else {
            document.getElementById('goals-container').innerHTML =
                '<p class="empty-state">You have no students yet. Share your invite code with your students.</p>';
        }
    } catch (error) {
        console.error('Failed to load students:', error);
        showError('Could not load students');
    }
}

// Setup student selector dropdown
function setupStudentSelector() {
    if (allStudents.length === 0) return;

    const header = document.querySelector('.page-header');
    const selector = document.createElement('select');
    selector.id = 'student-selector';
    selector.className = 'student-selector';

    selector.innerHTML = allStudents.map(s =>
        `<option value="${s.id}">${s.full_name}</option>`
    ).join('');

    selector.value = selectedStudentId;

    selector.addEventListener('change', async (e) => {
        selectedStudentId = parseInt(e.target.value);
        await loadStudentGoals(selectedStudentId);
    });

    header.insertBefore(selector, header.querySelector('.btn'));
}

// Load goals for specific student
async function loadStudentGoals(studentId) {
    try {
        const response = await apiRequest(`/api/goals?student_id=${studentId}`);
        const data = await response.json();

        const goals = data.goals || [];
        renderGoals(goals, studentId);
    } catch (error) {
        console.error('Failed to load goals:', error);
        showError('Could not load goals');
    }
}

// Render goals list
function renderGoals(goals, studentId) {
    const container = document.getElementById('goals-container');

    const student = allStudents.find(s => s.id === studentId) ||
                   { full_name: 'My goals' };

    if (goals.length === 0) {
        container.innerHTML = `
            <div class="student-section">
                <h2>${student.full_name}</h2>
                <p class="empty-state">No goals yet</p>
            </div>
        `;
        return;
    }

    const goalsHtml = goals.map(goal => {
        const targetDate = goal.target_date ? new Date(goal.target_date) : null;
        const targetDateStr = targetDate ? targetDate.toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }) : 'No deadline';

        const statusClass = goal.completed ? 'completed' : 'active';
        const statusText = goal.completed ? 'Completed' : 'In progress';

        return `
            <div class="goal-card ${statusClass}">
                <div class="goal-header">
                    <h3>${goal.title}</h3>
                    <span class="goal-status status-${statusClass}">${statusText}</span>
                </div>
                <p class="goal-description">${goal.description || ''}</p>
                ${targetDate ? `<p class="goal-deadline">Due: ${targetDateStr}</p>` : ''}
                ${currentUser.role === 'tutor' ? `
                    <div class="goal-actions">
                        ${!goal.completed ? `
                            <button class="btn btn-sm btn-success" onclick="markGoalComplete(${goal.id})">✓ Completed</button>
                        ` : ''}
                        <button class="btn btn-sm btn-secondary" onclick="editGoal(${goal.id})">Edit</button>
                        <button class="btn btn-sm btn-danger" onclick="deleteGoal(${goal.id})">Delete</button>
                    </div>
                ` : ''}
            </div>
        `;
    }).join('');

    container.innerHTML = `
        <div class="student-section">
            <h2>${student.full_name}</h2>
            <div class="goals-list">
                ${goalsHtml}
            </div>
        </div>
    `;
}

// Setup event listeners
function setupEventListeners() {
    // Add goal button (only for tutors)
    const addBtn = document.getElementById('add-goal-btn');
    if (currentUser.role === 'tutor' && addBtn) {
        addBtn.addEventListener('click', showCreateGoalModal);
    } else if (addBtn) {
        addBtn.style.display = 'none';
    }
}

// Show create goal modal
function showCreateGoalModal() {
    if (!selectedStudentId) {
        showError('Select a student');
        return;
    }

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content">
            <h2>Create goal</h2>
            <form id="create-goal-form">
                <div class="form-group">
                    <label>Goal title</label>
                    <input type="text" name="title" required placeholder="Master derivatives">
                </div>
                <div class="form-group">
                    <label>Description</label>
                    <textarea name="description" rows="4" placeholder="Detailed goal description"></textarea>
                </div>
                <div class="form-group">
                    <label>Target date (optional)</label>
                    <input type="date" name="target_date">
                </div>
                <input type="hidden" name="student_id" value="${selectedStudentId}">
                <div class="form-actions">
                    <button type="submit" class="btn btn-primary">Create</button>
                    <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);

    // Form submission
    document.getElementById('create-goal-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await createGoal(new FormData(e.target));
    });
}

// Create goal
async function createGoal(formData) {
    const targetDateValue = formData.get('target_date');
    const data = {
        title: formData.get('title'),
        description: formData.get('description'),
        student_id: parseInt(formData.get('student_id')),
        target_date: targetDateValue ? new Date(targetDateValue).toISOString() : null
    };

    try {
        const response = await apiRequest('/api/goals', {
            method: 'POST',
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal();
            await loadStudentGoals(selectedStudentId);
            showSuccess('Goal created');
        } else {
            const error = await response.json();
            showError(error.detail || 'Could not create the goal');
        }
    } catch (error) {
        console.error('Failed to create goal:', error);
        showError('Connection error');
    }
}

// Mark goal as complete
async function markGoalComplete(id) {
    const confirmed = await showConfirm(
        'Mark this goal as completed?',
        'Complete goal'
    );
    if (!confirmed) return;

    showLoading('Updating...');

    try {
        const response = await apiRequest(`/api/goals/${id}/complete`, {
            method: 'PATCH'
        });

        hideLoading();

        if (response.ok) {
            await loadStudentGoals(selectedStudentId);
            showSuccess('Goal marked as completed');
        } else {
            const error = await response.json();
            showError(error.detail || 'Could not update the goal');
        }
    } catch (error) {
        hideLoading();
        console.error('Failed to mark goal complete:', error);
        showError('Connection error');
    }
}

// Edit goal
async function editGoal(id) {
    await showInfo('Editing is not available yet');
    // TODO: Similar to create modal but with existing data
}

// Delete goal
async function deleteGoal(id) {
    const confirmed = await showConfirm(
        'Delete this goal?',
        'Delete goal'
    );
    if (!confirmed) return;

    showLoading('Deleting...');

    try {
        const response = await apiRequest(`/api/goals/${id}`, {
            method: 'DELETE'
        });

        hideLoading();

        if (response.ok) {
            await loadStudentGoals(selectedStudentId);
            showSuccess('Goal deleted');
        } else {
            const error = await response.json();
            showError(error.detail || 'Could not delete the goal');
        }
    } catch (error) {
        hideLoading();
        console.error('Failed to delete goal:', error);
        showError('Connection error');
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
document.addEventListener('DOMContentLoaded', initGoals);
