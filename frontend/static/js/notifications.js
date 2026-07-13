// Custom notification system

// Show alert modal
function showAlert(message, title = 'Уведомление') {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'modal notification-modal';
        modal.innerHTML = `
            <div class="modal-overlay" onclick="closeNotification()"></div>
            <div class="modal-content notification-content">
                <div class="notification-header">
                    <h3>${title}</h3>
                </div>
                <div class="notification-body">
                    <p>${message}</p>
                </div>
                <div class="notification-footer">
                    <button class="btn btn-primary" onclick="closeNotification(true)">OK</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        window.closeNotification = (result) => {
            modal.remove();
            delete window.closeNotification;
            resolve(result);
        };
    });
}

// Show confirm modal
function showConfirm(message, title = 'Подтверждение') {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'modal notification-modal';
        modal.innerHTML = `
            <div class="modal-overlay" onclick="closeNotification(false)"></div>
            <div class="modal-content notification-content">
                <div class="notification-header">
                    <h3>${title}</h3>
                </div>
                <div class="notification-body">
                    <p>${message}</p>
                </div>
                <div class="notification-footer">
                    <button class="btn btn-secondary" onclick="closeNotification(false)">Отмена</button>
                    <button class="btn btn-primary" onclick="closeNotification(true)">Подтвердить</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        window.closeNotification = (result) => {
            modal.remove();
            delete window.closeNotification;
            resolve(result);
        };
    });
}

// Show success toast
function showSuccess(message) {
    showToast(message, 'success');
}

// Show error toast
function showError(message) {
    showToast(message, 'error');
}

// Show info toast
function showInfo(message) {
    showToast(message, 'info');
}

// Generic toast function
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const icon = {
        success: '✓',
        error: '✗',
        info: 'ℹ',
        warning: '⚠'
    }[type] || 'ℹ';

    toast.innerHTML = `
        <span class="toast-icon">${icon}</span>
        <span class="toast-message">${message}</span>
    `;

    document.body.appendChild(toast);

    // Animate in
    setTimeout(() => toast.classList.add('toast-show'), 10);

    // Auto remove after 3 seconds
    setTimeout(() => {
        toast.classList.remove('toast-show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Input prompt modal
function showPrompt(message, defaultValue = '', title = 'Ввод') {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'modal notification-modal';
        modal.innerHTML = `
            <div class="modal-overlay" onclick="closePromptNotification(null)"></div>
            <div class="modal-content notification-content">
                <div class="notification-header">
                    <h3>${title}</h3>
                </div>
                <div class="notification-body">
                    <p>${message}</p>
                    <input type="text" id="prompt-input" value="${defaultValue}" class="form-control" style="margin-top: 1rem;">
                </div>
                <div class="notification-footer">
                    <button class="btn btn-secondary" onclick="closePromptNotification(null)">Отмена</button>
                    <button class="btn btn-primary" onclick="closePromptNotification(document.getElementById('prompt-input').value)">OK</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Focus input
        setTimeout(() => {
            const input = document.getElementById('prompt-input');
            input.focus();
            input.select();

            // Enter key submits
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    window.closePromptNotification(input.value);
                }
            });
        }, 100);

        window.closePromptNotification = (result) => {
            modal.remove();
            delete window.closePromptNotification;
            resolve(result);
        };
    });
}

// Loading modal
let loadingModal = null;

function showLoading(message = 'Загрузка...') {
    if (loadingModal) return; // Already showing

    loadingModal = document.createElement('div');
    loadingModal.className = 'modal notification-modal loading-modal';
    loadingModal.innerHTML = `
        <div class="modal-overlay"></div>
        <div class="modal-content notification-content loading-content">
            <div class="loading-spinner"></div>
            <p>${message}</p>
        </div>
    `;

    document.body.appendChild(loadingModal);
}

function hideLoading() {
    if (loadingModal) {
        loadingModal.remove();
        loadingModal = null;
    }
}
