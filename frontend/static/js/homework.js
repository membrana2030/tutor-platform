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
        showError('Could not load homework');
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
        showError('Could not load homework');
    }
}

// Render homework list
function renderHomework(homework) {
    const container = document.getElementById('homework-list');

    if (homework.length === 0) {
        container.innerHTML = '<p class="empty-state">No homework yet</p>';
        return;
    }

    container.innerHTML = homework.map(hw => {
        const dueDate = new Date(hw.due_date);
        const dueDateStr = dueDate.toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });

        const isOverdue = dueDate < new Date();
        let statusClass = isOverdue ? 'overdue' : 'active';
        let statusText = isOverdue ? 'Overdue' : 'Active';

        // Student sees their submission status instead
        if (currentUser.role === 'student' && hw.submission) {
            statusClass = 'active';
            statusText = hw.submission.grade
                ? `Grade: ${hw.submission.grade}`
                : 'Submitted, awaiting review';
        }

        const tutorCounts = currentUser.role === 'tutor'
            ? `<p><strong>Submitted:</strong> ${hw.submitted_count} of ${hw.assigned_count}
               (graded: ${hw.graded_count})</p>`
            : '';

        const attachmentsLine = (hw.attachments || []).length
            ? `<p><strong>Files:</strong> ${hw.attachments.map(a =>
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
                    <p><strong>Description:</strong> ${hw.description || 'No description'}</p>
                    <p><strong>Due:</strong> ${dueDateStr}</p>
                    ${tutorCounts}
                    ${attachmentsLine}
                </div>
                <div class="homework-actions">
                    ${currentUser.role === 'tutor' ? `
                        <button class="btn btn-sm btn-primary" onclick="viewHomework(${hw.id})">Student work</button>
                        <button class="btn btn-sm btn-danger" onclick="deleteHomework(${hw.id})">Delete</button>
                    ` : `
                        <button class="btn btn-sm btn-primary" onclick="submitHomework(${hw.id})">
                            ${hw.submission ? (hw.submission.grade ? 'View submission' : 'Edit submission') : 'Submit work'}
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
            showError('Could not download the file');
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
        showError('Download error');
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
        alert('You have no students yet. Share your invite code with your students.');
        return;
    }

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content">
            <h2>Create homework</h2>
            <form id="create-homework-form">
                <div class="form-group">
                    <label>Title</label>
                    <input type="text" name="title" required placeholder="Quadratic equations">
                </div>
                <div class="form-group">
                    <label>Description</label>
                    <textarea name="description" rows="5" required placeholder="Solve problems 1-10 from the textbook"></textarea>
                </div>
                <div class="form-group">
                    <label>Assign to students</label>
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
                    <label>Due date</label>
                    <input type="datetime-local" name="due_date" required>
                </div>
                <div class="form-group">
                    <label>Assignment files (photos, PDF; several allowed)</label>
                    <input type="file" id="create-hw-files" multiple
                           accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.txt,.zip">
                </div>
                <div class="form-actions">
                    <button type="submit" class="btn btn-primary">Create</button>
                    <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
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
        showError('Select at least one student');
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
                ? `Assignment created, files attached: ${uploaded}`
                : 'Homework created');
        } else {
            const error = await response.json();
            showError(error.detail || 'Could not create the assignment');
        }
    } catch (error) {
        console.error('Failed to create homework:', error);
        showError('Connection error');
    }
}

// View submissions (tutor)
async function viewHomework(id) {
    let data;
    try {
        const response = await apiRequest(`/api/homework/${id}/submissions`);
        data = await response.json();
    } catch (error) {
        showError('Could not load submissions');
        return;
    }

    const submittedIds = new Set(data.submissions.map(s => s.student_id));
    const notSubmitted = data.assigned_students.filter(s => !submittedIds.has(s.id));

    const submissionCards = data.submissions.map(s => `
        <div class="homework-card" style="margin-bottom: 1rem;">
            <div class="homework-header">
                <h4>${s.student_name}</h4>
                <span class="homework-badge badge-${s.grade ? 'active' : 'overdue'}">
                    ${s.grade ? `Grade: ${s.grade}` : 'Not graded'}
                </span>
            </div>
            <p style="white-space: pre-wrap; margin: 0.5rem 0;">${escapeHtmlHw(s.content)}</p>
            ${s.attachments.length ? `<p>${s.attachments.map(a =>
                `<a href="#" onclick="downloadFile(${a.id}, '${escapeAttr(a.original_name)}'); return false;">📎 ${a.original_name}</a>`
            ).join(', ')}</p>` : ''}
            <p><small>Submitted: ${new Date(s.submitted_at).toLocaleString('en-GB')}</small></p>
            ${s.feedback ? `<p><strong>Comment:</strong> ${escapeHtmlHw(s.feedback)}</p>` : ''}
            <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem;">
                <input type="text" id="grade-${s.id}" placeholder="Grade (e.g. 5)"
                       value="${s.grade || ''}" style="width: 130px;">
                <input type="text" id="feedback-${s.id}" placeholder="Comment"
                       value="${s.feedback ? escapeAttr(s.feedback) : ''}" style="flex: 1;">
                <button class="btn btn-sm btn-primary" onclick="gradeSubmission(${s.id}, ${id})">Grade</button>
            </div>
        </div>
    `).join('');

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 700px; max-height: 85vh; overflow-y: auto;">
            <h2>Submissions: ${data.homework.title}</h2>
            <div class="form-group">
                <label>Attach a file to the assignment (all students will see it)</label>
                <input type="file" id="hw-file-input">
                <button class="btn btn-sm btn-secondary" onclick="uploadHomeworkFile(${id})" style="margin-top: 0.5rem;">Upload</button>
            </div>
            <hr style="margin: 1rem 0;">
            ${submissionCards || '<p class="empty-state">No submissions yet</p>'}
            ${notSubmitted.length ? `<p><strong>Not submitted:</strong> ${notSubmitted.map(s => s.full_name).join(', ')}</p>` : ''}
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Close</button>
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
        showError('Enter a grade');
        return;
    }

    try {
        const response = await apiRequest(`/api/submissions/${submissionId}/grade`, {
            method: 'POST',
            body: JSON.stringify({ grade, feedback: feedback || null })
        });
        if (response.ok) {
            showSuccess('Grade saved');
            closeModal();
            await viewHomework(homeworkId);
            await loadTutorHomework();
        } else {
            const error = await response.json();
            showError(error.detail || 'Could not save the grade');
        }
    } catch (error) {
        showError('Connection error');
    }
}
window.gradeSubmission = gradeSubmission;

// Upload a file to homework (tutor)
async function uploadHomeworkFile(homeworkId) {
    const input = document.getElementById('hw-file-input');
    if (!input.files.length) {
        showError('Choose a file');
        return;
    }
    const ok = await uploadFileTo(`/api/homework/${homeworkId}/files`, input.files[0]);
    if (ok) {
        showSuccess('File attached');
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
        showError(error.detail || 'Upload error');
        return false;
    } catch (error) {
        showError('Connection error');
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
            ${(hw.attachments || []).length ? `<p><strong>Assignment files:</strong> ${hw.attachments.map(a =>
                `<a href="#" onclick="downloadFile(${a.id}, '${escapeAttr(a.original_name)}'); return false;">📎 ${a.original_name}</a>`
            ).join(', ')}</p>` : ''}
            <hr style="margin: 1rem 0;">
            ${graded ? `
                <p><strong>Grade:</strong> ${sub.grade}</p>
                ${sub.feedback ? `<p><strong>Tutor’s comment:</strong> ${escapeHtmlHw(sub.feedback)}</p>` : ''}
                <p style="white-space: pre-wrap;"><strong>Your answer:</strong><br>${escapeHtmlHw(sub.content)}</p>
            ` : `
                <div class="form-group">
                    <label>Your answer</label>
                    <textarea id="submission-content" rows="6" placeholder="Solution, answers, comments...">${sub ? escapeHtmlHw(sub.content) : ''}</textarea>
                </div>
                <button class="btn btn-primary" onclick="saveSubmission(${id})">${sub ? 'Update answer' : 'Submit work'}</button>
            `}
            <div id="submission-files-section" style="margin-top: 1rem;">
                ${sub ? renderSubmissionFiles(sub, graded) : '<p><small>You can attach files after you submit your answer</small></p>'}
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="closeModal()">Close</button>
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
        ${files ? `<p><strong>My files:</strong> ${files}</p>` : ''}
        ${graded ? '' : `
            <input type="file" id="sub-file-input">
            <button class="btn btn-sm btn-secondary" onclick="uploadSubmissionFile(${sub.id})" style="margin-top: 0.5rem;">Attach file</button>
        `}
    `;
}

// Save student’s answer
async function saveSubmission(homeworkId) {
    const content = document.getElementById('submission-content').value.trim();
    if (!content) {
        showError('Write an answer');
        return;
    }

    try {
        const response = await apiRequest(`/api/homework/${homeworkId}/submit`, {
            method: 'POST',
            body: JSON.stringify({ content })
        });
        if (response.ok) {
            showSuccess('Submitted');
            closeModal();
            await loadStudentHomework();
            submitHomework(homeworkId); // reopen with file upload available
        } else {
            const error = await response.json();
            showError(error.detail || 'Submission error');
        }
    } catch (error) {
        showError('Connection error');
    }
}
window.saveSubmission = saveSubmission;

// Upload a file to own submission (student)
async function uploadSubmissionFile(submissionId) {
    const input = document.getElementById('sub-file-input');
    if (!input.files.length) {
        showError('Choose a file');
        return;
    }
    const ok = await uploadFileTo(`/api/submissions/${submissionId}/files`, input.files[0]);
    if (ok) {
        showSuccess('File attached');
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
        'Delete this homework?',
        'Delete assignment'
    );
    if (!confirmed) return;

    showLoading('Deleting...');

    try {
        const response = await apiRequest(`/api/homework/${id}`, {
            method: 'DELETE'
        });

        hideLoading();

        if (response.ok) {
            await loadTutorHomework();
            showSuccess('Homework deleted');
        } else {
            const error = await response.json();
            showError(error.detail || 'Delete error');
        }
    } catch (error) {
        hideLoading();
        console.error('Failed to delete homework:', error);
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
document.addEventListener('DOMContentLoaded', initHomework);
