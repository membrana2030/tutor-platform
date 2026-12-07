// Chat page logic

let currentUser = null;
let contacts = [];
let selectedContact = null;
let messages = [];
let messagesInterval = null;
let unreadCounts = {};
let chatSocket = null;
let reconnectTimer = null;

// Initialize page
async function initChat() {
    protectPage();
    currentUser = getCurrentUser();

    await loadContacts();
    setupEventListeners();
    connectWebSocket();

    // Fallback polling (only when WebSocket is down)
    messagesInterval = setInterval(async () => {
        if (isSocketOpen()) return;
        if (selectedContact) {
            await loadMessages(selectedContact.id);
        }
        await loadUnreadCounts();
        renderContacts(); // Re-render to update badges
    }, 10000);
}

// WebSocket connection for real-time messages
function isSocketOpen() {
    return chatSocket && chatSocket.readyState === WebSocket.OPEN;
}

function connectWebSocket() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    chatSocket = new WebSocket(`${proto}://${location.host}/ws/chat?token=${getToken()}`);

    chatSocket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'message') {
            handleIncomingMessage(msg);
        }
    };

    chatSocket.onclose = () => {
        chatSocket = null;
        // Reconnect with delay
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectWebSocket, 3000);
    };
}

function handleIncomingMessage(msg) {
    const inOpenDialog = selectedContact && (
        msg.sender_id === selectedContact.id ||
        (msg.sender_id === currentUser.id && msg.recipient_id === selectedContact.id)
    );

    if (inOpenDialog) {
        messages.unshift(msg); // messages are stored newest-first
        renderMessages();
        if (msg.sender_id !== currentUser.id) {
            // Dialog is open, mark as read server-side
            apiRequest(`/api/messages/${selectedContact.id}`);
        }
    } else if (msg.recipient_id === currentUser.id) {
        loadUnreadCounts().then(renderContacts);
    }
}

// Load contacts (students for tutors, tutors for students)
async function loadContacts() {
    try {
        const endpoint = currentUser.role === 'tutor' ? '/api/my-students' : '/api/my-tutors';
        const response = await apiRequest(endpoint);
        const data = await response.json();

        contacts = currentUser.role === 'tutor' ? data.students : data.tutors;

        // Load unread counts
        await loadUnreadCounts();

        renderContacts();

        // Select first contact by default
        if (contacts.length > 0) {
            selectContact(contacts[0]);
        } else {
            document.querySelector('.chat-main').innerHTML =
                '<p class="empty-state">No chat contacts yet</p>';
        }
    } catch (error) {
        console.error('Failed to load contacts:', error);
        showError('Could not load contacts');
    }
}

// Load unread message counts
async function loadUnreadCounts() {
    try {
        const response = await apiRequest('/api/messages/unread/count');
        const data = await response.json();
        unreadCounts = data.by_sender || {};
    } catch (error) {
        console.error('Failed to load unread counts:', error);
    }
}

// Render contacts list
function renderContacts() {
    const container = document.querySelector('.contacts-list');

    if (contacts.length === 0) {
        container.innerHTML = '<p class="empty-state">No contacts</p>';
        return;
    }

    container.innerHTML = contacts.map(contact => {
        const initials = getInitials(contact.full_name);
        const unreadCount = unreadCounts[contact.id] || 0;

        return `
            <div class="contact-item" data-id="${contact.id}" onclick="selectContactById(${contact.id})">
                <div class="contact-avatar">${initials}</div>
                <div class="contact-info">
                    <h4>${contact.full_name}</h4>
                    <p class="last-message">@${contact.username}</p>
                </div>
                ${unreadCount > 0 ? `<span class="unread-badge">${unreadCount}</span>` : ''}
            </div>
        `;
    }).join('');
}

// Get initials from name
function getInitials(name) {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

// Select contact
function selectContact(contact) {
    selectedContact = contact;

    // Update active state
    document.querySelectorAll('.contact-item').forEach(item => {
        item.classList.remove('active');
        if (parseInt(item.dataset.id) === contact.id) {
            item.classList.add('active');
        }
    });

    // Update chat header
    const initials = getInitials(contact.full_name);
    document.querySelector('.chat-header').innerHTML = `
        <div class="chat-user-info">
            <div class="contact-avatar">${initials}</div>
            <h3>${contact.full_name}</h3>
        </div>
    `;

    // Load messages
    loadMessages(contact.id);
}

// Select contact by ID (called from onclick)
window.selectContactById = function(contactId) {
    const contact = contacts.find(c => c.id === contactId);
    if (contact) {
        selectContact(contact);
    }
};

// Load messages for selected contact
async function loadMessages(contactId) {
    try {
        const response = await apiRequest(`/api/messages/${contactId}`);
        const data = await response.json();

        messages = data.messages || [];
        renderMessages();
    } catch (error) {
        console.error('Failed to load messages:', error);
    }
}

// Render messages
function renderMessages() {
    const container = document.getElementById('chatMessages');

    if (messages.length === 0) {
        container.innerHTML = '<p class="empty-state">Start the conversation</p>';
        return;
    }

    // Messages are sorted by created_at DESC in API, so reverse them
    const sortedMessages = [...messages].reverse();

    container.innerHTML = sortedMessages.map(msg => {
        const isSent = msg.sender_id === currentUser.id;
        const time = new Date(msg.created_at).toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit'
        });

        return `
            <div class="message ${isSent ? 'sent' : 'received'}">
                <div class="message-content">
                    <p>${linkify(escapeHtml(msg.content))}</p>
                    <span class="message-time">${time}</span>
                </div>
            </div>
        `;
    }).join('');

    // Scroll to bottom
    container.scrollTop = container.scrollHeight;
}

// Make URLs in (already escaped) text clickable
function linkify(escapedText) {
    return escapedText.replace(/(https?:\/\/[^\s<]+)/g,
        '<a href="$1" target="_blank" rel="noopener">$1</a>');
}

// Setup event listeners
function setupEventListeners() {
    const sendBtn = document.querySelector('.send-btn');
    const messageInput = document.getElementById('messageInput');

    sendBtn.addEventListener('click', sendMessage);
    messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });

    const boardBtn = document.querySelector('.board-btn');
    if (boardBtn) boardBtn.addEventListener('click', () => openBoard(false));
    const newBoardBtn = document.querySelector('.new-board-btn');
    if (newBoardBtn) newBoardBtn.addEventListener('click', () => openBoard(true));
}

// Open the pair's persistent shared board (created server-side on first use).
// forceNew = true replaces it with a fresh board.
async function openBoard(forceNew) {
    if (!selectedContact) {
        showError('Select a contact');
        return;
    }

    if (forceNew) {
        const confirmed = await showConfirm(
            'Create a new whiteboard? The old one stays at its link, but the Whiteboard button will open the new one.',
            'New whiteboard'
        );
        if (!confirmed) return;
    }

    try {
        const response = await apiRequest(
            `/api/board/${selectedContact.id}${forceNew ? '?new=true' : ''}`,
            { method: 'POST' }
        );
        if (!response.ok) {
            const error = await response.json();
            showError(error.detail || 'Could not open the whiteboard');
            return;
        }
        const data = await response.json();

        // Announce in chat when the board is (re)created so the contact gets the link
        if (data.created) {
            const input = document.getElementById('messageInput');
            input.value = `${forceNew ? 'Our new' : 'Our'} shared whiteboard: ${data.link}`;
            sendMessage();
        }
        window.open(data.link, '_blank');
    } catch (error) {
        showError('Connection error');
    }
}

// Send message
async function sendMessage() {
    if (!selectedContact) {
        showError('Select a contact');
        return;
    }

    const input = document.getElementById('messageInput');
    const text = input.value.trim();

    if (!text) return;

    // Real-time path: server echoes the message back via WebSocket
    if (isSocketOpen()) {
        chatSocket.send(JSON.stringify({
            recipient_id: selectedContact.id,
            content: text
        }));
        input.value = '';
        return;
    }

    // Fallback: REST when WebSocket is down
    try {
        const response = await apiRequest('/api/messages', {
            method: 'POST',
            body: JSON.stringify({
                recipient_id: selectedContact.id,
                content: text
            })
        });

        if (response.ok) {
            input.value = '';
            await loadMessages(selectedContact.id);
        } else {
            const error = await response.json();
            showError(error.detail || 'Could not send the message');
        }
    } catch (error) {
        console.error('Failed to send message:', error);
        showError('Connection error');
    }
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Note: showError, showSuccess, showInfo are now in notifications.js

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (messagesInterval) {
        clearInterval(messagesInterval);
    }
    clearTimeout(reconnectTimer);
    if (chatSocket) {
        chatSocket.onclose = null; // don't reconnect on intentional close
        chatSocket.close();
    }
});

// Initialize on load
document.addEventListener('DOMContentLoaded', initChat);
