// ============================================================
// CONTACT MANAGEMENT SYSTEM - Frontend Logic
// ============================================================

const API = '';

// ---- Utility Functions ----
function $(sel) { return document.querySelector(sel); }
function $$(sel) { return document.querySelectorAll(sel); }

const avatarColors = [
  'linear-gradient(135deg, #1c6b62, #64a69c)',
  'linear-gradient(135deg, #36577f, #83a4ca)',
  'linear-gradient(135deg, #c97b45, #dfaf84)',
  'linear-gradient(135deg, #4d7462, #8db39f)',
  'linear-gradient(135deg, #87573f, #c99573)',
  'linear-gradient(135deg, #687866, #9eb09d)',
];

function getAvatar(name, size = 34) {
  const safeName = (name || 'Contact').trim();
  const initials = safeName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const color = avatarColors[safeName.charCodeAt(0) % avatarColors.length];
  return `<div class="contact-avatar" style="width:${size}px;height:${size}px;background:${color}">${initials}</div>`;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getInteractionIcon(type) {
  const t = (type || '').toLowerCase();
  if (t === 'call') return { icon: 'call', cls: 'call' };
  if (t === 'email') return { icon: 'email', cls: 'email' };
  return { icon: 'groups', cls: 'meeting' };
}

// ---- Toast Notifications ----
function showToast(message, type = 'success') {
  const icons = { success: 'check_circle', error: 'error', info: 'info' };
  const container = $('#toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="material-icons-round">${icons[type]}</span>${message}`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ---- Modal ----
function openModal(title, bodyHTML) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = bodyHTML;
  $('#modalOverlay').classList.add('active');
}

function closeModal() {
  $('#modalOverlay').classList.remove('active');
}

$('#modalClose').addEventListener('click', closeModal);
$('#modalOverlay').addEventListener('click', (e) => {
  if (e.target === $('#modalOverlay')) closeModal();
});

// ---- Navigation ----
$$('.nav-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    const page = item.dataset.page;
    $$('.nav-item').forEach(n => n.classList.remove('active'));
    item.classList.add('active');
    $$('.page').forEach(p => p.classList.remove('active'));
    $(`#page-${page}`).classList.add('active');

    if (page === 'dashboard') loadDashboard();
    else if (page === 'contacts') loadContacts();
    else if (page === 'groups') loadGroups();
    else if (page === 'interactions') loadInteractions();
    else if (page === 'audit') loadAuditLog();
    else if (page === 'normalization') loadNormalization();

    $('#sidebar').classList.remove('open');
  });
});

$('#menuToggle').addEventListener('click', () => {
  $('#sidebar').classList.toggle('open');
});

// ---- Search ----
let searchTimeout;
$('#searchInput').addEventListener('input', (e) => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    const q = e.target.value.trim();
    if (q.length > 0) {
      searchContacts(q);
    } else if ($('#page-contacts').classList.contains('active')) {
      loadContacts();
    }
  }, 300);
});

async function searchContacts(query) {
  try {
    const res = await fetch(`${API}/api/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    $$('.nav-item').forEach(n => n.classList.remove('active'));
    $('#nav-contacts').classList.add('active');
    $$('.page').forEach(p => p.classList.remove('active'));
    $('#page-contacts').classList.add('active');
    renderContacts(data);
  } catch (err) {
    showToast('Search failed', 'error');
  }
}

// ---- Dashboard ----
async function loadDashboard() {
  try {
    const res = await fetch(`${API}/api/dashboard`);
    const data = await res.json();

    $('#statContacts').textContent = data.totalContacts;
    $('#statGroups').textContent = data.totalGroups;
    $('#statInteractions').textContent = data.totalInteractions;

    const container = $('#recentInteractions');
    if (data.recentInteractions.length === 0) {
      container.innerHTML = '<div class="empty-state"><span class="material-icons-round">forum</span><p>No interactions yet</p></div>';
    } else {
      container.innerHTML = data.recentInteractions.map(i => {
        const ic = getInteractionIcon(i.interaction_type);
        return `<div class="activity-item">
          <div class="activity-icon ${ic.cls}"><span class="material-icons-round">${ic.icon}</span></div>
          <div class="activity-info">
            <strong>${i.contact_name}</strong>
            <p>${i.notes || 'No notes'}</p>
          </div>
          <span class="activity-date">${formatDate(i.interaction_date)}</span>
        </div>`;
      }).join('');
    }

    const chart = $('#groupChart');
    if (data.groupStats.length === 0) {
      chart.innerHTML = '<div class="empty-state"><span class="material-icons-round">group_work</span><p>No groups yet</p></div>';
    } else {
      const maxCount = Math.max(...data.groupStats.map(g => g.contact_count), 1);
      chart.innerHTML = data.groupStats.map(g => {
        const pct = (g.contact_count / maxCount) * 100;
        return `<div class="group-bar">
          <div class="group-bar-header"><span>${g.group_name}</span><span>${g.contact_count} contacts</span></div>
          <div class="group-bar-track"><div class="group-bar-fill" style="width:${pct}%"></div></div>
        </div>`;
      }).join('');
    }

    $('#dbStatus').innerHTML = '<span class="status-dot connected"></span><span>MySQL connected</span>';
    $('#heroStatusLabel').textContent = 'Connected';
  } catch (err) {
    $('#dbStatus').innerHTML = '<span class="status-dot error"></span><span>Database offline</span>';
    $('#heroStatusLabel').textContent = 'Needs attention';
    showToast('Failed to load dashboard', 'error');
  }
}

// ---- Contacts ----
async function loadContacts() {
  try {
    const res = await fetch(`${API}/api/contacts`);
    const data = await res.json();
    renderContacts(data);
  } catch (err) {
    showToast('Failed to load contacts', 'error');
  }
}

function renderContacts(contacts) {
  const tbody = $('#contactsBody');
  if (contacts.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><span class="material-icons-round">person_off</span><p>No contacts found</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = contacts.map(c => {
    const fullName = `${c.first_name} ${c.last_name}`;
    const groups = c.groups
      ? c.groups.split(', ').map(g => `<span class="badge">${g}</span>`).join('')
      : '<span style="color:var(--text-muted)">-</span>';

    return `<tr>
      <td><div class="contact-name">${getAvatar(fullName)}<div class="contact-name-text"><strong>${fullName}</strong></div></div></td>
      <td>${c.email || '-'}</td>
      <td>${c.phone || '-'}</td>
      <td>${c.address || '-'}</td>
      <td>${groups}</td>
      <td><div class="action-btns">
        <button class="action-btn" onclick="editContact(${c.contact_id})" title="Edit"><span class="material-icons-round">edit</span></button>
        <button class="action-btn delete" onclick="deleteContact(${c.contact_id}, '${fullName}')" title="Delete"><span class="material-icons-round">delete</span></button>
      </div></td>
    </tr>`;
  }).join('');
}

$('#addContactBtn').addEventListener('click', () => showContactForm());

async function showContactForm(contact = null) {
  let groupOptions = '<option value="">No Group</option>';
  try {
    const res = await fetch(`${API}/api/groups`);
    const groups = await res.json();
    groupOptions += groups.map(g => `<option value="${g.group_id}" ${contact && contact.group_id === g.group_id ? 'selected' : ''}>${g.group_name}</option>`).join('');
  } catch (e) {
    // Ignore group loading failures in the modal.
  }

  const isEdit = contact !== null;
  const title = isEdit ? 'Edit Contact' : 'Add New Contact';

  openModal(title, `
    <form id="contactForm">
      <div class="form-group">
        <label>First Name</label>
        <input type="text" class="form-control" name="first_name" value="${contact ? contact.first_name : ''}" required>
      </div>
      <div class="form-group">
        <label>Last Name</label>
        <input type="text" class="form-control" name="last_name" value="${contact ? contact.last_name : ''}" required>
      </div>
      <div class="form-group">
        <label>Email</label>
        <input type="email" class="form-control" name="email" value="${contact ? contact.email : ''}" required>
      </div>
      <div class="form-group">
        <label>Phone</label>
        <input type="text" class="form-control" name="phone" value="${contact ? contact.phone : ''}">
      </div>
      <div class="form-group">
        <label>Address</label>
        <input type="text" class="form-control" name="address" value="${contact ? contact.address : ''}">
      </div>
      ${!isEdit ? `<div class="form-group"><label>Assign to Group</label><select class="form-control" name="group_id">${groupOptions}</select></div>` : ''}
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary"><span class="material-icons-round">${isEdit ? 'save' : 'person_add'}</span>${isEdit ? 'Update' : 'Add Contact'}</button>
      </div>
    </form>
  `);

  $('#contactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    try {
      if (isEdit) {
        await fetch(`${API}/api/contacts/${contact.contact_id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        showToast('Contact updated!');
      } else {
        await fetch(`${API}/api/contacts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        showToast('Contact added!');
      }
      closeModal();
      loadContacts();
      loadDashboard();
    } catch (err) {
      showToast('Failed to save contact', 'error');
    }
  });
}

async function editContact(id) {
  try {
    const res = await fetch(`${API}/api/contacts/${id}`);
    const contact = await res.json();
    showContactForm(contact);
  } catch (err) {
    showToast('Failed to load contact', 'error');
  }
}

async function deleteContact(id, name) {
  openModal('Delete Contact', `
    <div style="text-align:center;padding:10px 0;">
      <span class="material-icons-round" style="font-size:48px;color:var(--danger);margin-bottom:12px;">warning</span>
      <p style="margin-bottom:6px;">Are you sure you want to delete</p>
      <p style="font-weight:700;font-size:16px;margin-bottom:20px;">${name}?</p>
      <p style="color:var(--text-muted);font-size:13px;margin-bottom:24px;">This will also remove all their interactions and group mappings.</p>
      <div class="form-actions" style="justify-content:center;">
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-danger" id="confirmDelete"><span class="material-icons-round">delete</span>Delete</button>
      </div>
    </div>
  `);

  $('#confirmDelete').addEventListener('click', async () => {
    try {
      await fetch(`${API}/api/contacts/${id}`, { method: 'DELETE' });
      showToast('Contact deleted');
      closeModal();
      loadContacts();
      loadDashboard();
    } catch (err) {
      showToast('Failed to delete', 'error');
    }
  });
}

// ---- Groups ----
async function loadGroups() {
  try {
    const res = await fetch(`${API}/api/groups`);
    const groups = await res.json();
    renderGroups(groups);
  } catch (err) {
    showToast('Failed to load groups', 'error');
  }
}

function renderGroups(groups) {
  const grid = $('#groupsGrid');
  if (groups.length === 0) {
    grid.innerHTML = '<div class="empty-state"><span class="material-icons-round">group_work</span><p>No groups yet</p></div>';
    return;
  }

  grid.innerHTML = groups.map(g => `
    <div class="group-card">
      <div class="group-card-header">
        <h4>${g.group_name}</h4>
        <button class="action-btn delete" onclick="deleteGroup(${g.group_id}, '${g.group_name}')" title="Delete">
          <span class="material-icons-round">delete</span>
        </button>
      </div>
      <p>${g.description || 'No description'}</p>
      <div class="group-card-footer">
        <div class="member-count"><span class="material-icons-round">people</span>${g.member_count} member${g.member_count !== 1 ? 's' : ''}</div>
      </div>
    </div>
  `).join('');
}

$('#addGroupBtn').addEventListener('click', () => {
  openModal('Add New Group', `
    <form id="groupForm">
      <div class="form-group">
        <label>Group Name</label>
        <input type="text" class="form-control" name="group_name" required>
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea class="form-control" name="description" rows="3"></textarea>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary"><span class="material-icons-round">add_circle</span>Create Group</button>
      </div>
    </form>
  `);

  $('#groupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    try {
      await fetch(`${API}/api/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      showToast('Group created!');
      closeModal();
      loadGroups();
      loadDashboard();
    } catch (err) {
      showToast('Failed to create group', 'error');
    }
  });
});

async function deleteGroup(id, name) {
  openModal('Delete Group', `
    <div style="text-align:center;padding:10px 0;">
      <span class="material-icons-round" style="font-size:48px;color:var(--danger);margin-bottom:12px;">warning</span>
      <p style="margin-bottom:6px;">Delete group</p>
      <p style="font-weight:700;font-size:16px;margin-bottom:20px;">${name}?</p>
      <div class="form-actions" style="justify-content:center;">
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-danger" id="confirmDeleteGroup"><span class="material-icons-round">delete</span>Delete</button>
      </div>
    </div>
  `);

  $('#confirmDeleteGroup').addEventListener('click', async () => {
    try {
      await fetch(`${API}/api/groups/${id}`, { method: 'DELETE' });
      showToast('Group deleted');
      closeModal();
      loadGroups();
      loadDashboard();
    } catch (err) {
      showToast('Failed to delete group', 'error');
    }
  });
}

// ---- Interactions ----
async function loadInteractions() {
  try {
    const res = await fetch(`${API}/api/interactions`);
    const data = await res.json();
    renderInteractions(data);
  } catch (err) {
    showToast('Failed to load interactions', 'error');
  }
}

function renderInteractions(interactions) {
  const tbody = $('#interactionsBody');
  if (interactions.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4"><div class="empty-state"><span class="material-icons-round">forum</span><p>No interactions logged</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = interactions.map(i => {
    const ic = getInteractionIcon(i.interaction_type);
    return `<tr>
      <td><div class="contact-name">${getAvatar(i.contact_name)}<div class="contact-name-text"><strong>${i.contact_name}</strong></div></div></td>
      <td><span class="badge ${ic.cls}">${i.interaction_type}</span></td>
      <td>${formatDate(i.interaction_date)}</td>
      <td>${i.notes || '-'}</td>
    </tr>`;
  }).join('');
}

$('#addInteractionBtn').addEventListener('click', async () => {
  let contactOptions = '';
  try {
    const res = await fetch(`${API}/api/contacts`);
    const contacts = await res.json();
    contactOptions = contacts.map(c => `<option value="${c.contact_id}">${c.first_name} ${c.last_name}</option>`).join('');
  } catch (e) {
    // Ignore contact loading failures in the modal.
  }

  openModal('Log Interaction', `
    <form id="interactionForm">
      <div class="form-group">
        <label>Contact</label>
        <select class="form-control" name="contact_id" required>${contactOptions}</select>
      </div>
      <div class="form-group">
        <label>Type</label>
        <select class="form-control" name="interaction_type" required>
          <option value="Call">Call</option>
          <option value="Email">Email</option>
          <option value="Meeting">Meeting</option>
        </select>
      </div>
      <div class="form-group">
        <label>Date</label>
        <input type="date" class="form-control" name="interaction_date" value="${new Date().toISOString().split('T')[0]}" required>
      </div>
      <div class="form-group">
        <label>Notes</label>
        <textarea class="form-control" name="notes" rows="3"></textarea>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary"><span class="material-icons-round">add_comment</span>Log Interaction</button>
      </div>
    </form>
  `);

  $('#interactionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    try {
      await fetch(`${API}/api/interactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      showToast('Interaction logged!');
      closeModal();
      loadInteractions();
      loadDashboard();
    } catch (err) {
      showToast('Failed to log interaction', 'error');
    }
  });
});

// ---- Audit Log ----
async function loadAuditLog() {
  try {
    const res = await fetch(`${API}/api/audit-log`);
    const data = await res.json();
    const tbody = $('#auditBody');
    if (data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5"><div class="empty-state"><span class="material-icons-round">history</span><p>No audit entries</p></div></td></tr>';
      return;
    }

    tbody.innerHTML = data.map(a => `<tr>
      <td>${a.log_id}</td>
      <td><span class="badge">${a.action_type}</span></td>
      <td>${a.table_name}</td>
      <td>${a.record_id}</td>
      <td>${formatDate(a.action_timestamp)}</td>
    </tr>`).join('');
  } catch (err) {
    showToast('Failed to load audit log', 'error');
  }
}

// ---- Normalization ----
function loadNormalization() {
  renderNFContent('unnormalized');
  document.querySelectorAll('.nf-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('.nf-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      renderNFContent(tab.dataset.nf);
    };
  });
}

function schemaCard(title, icon, cols, rows, note) {
  let html = `<div class="nf-schema-card"><div class="nf-schema-card-header"><span class="material-icons-round">${icon}</span><h4>${title}</h4></div>`;
  html += `<table class="nf-schema-table"><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>`;
  rows.forEach(r => { html += `<tr>${r.map(d => `<td>${d}</td>`).join('')}</tr>`; });
  html += '</tbody></table>';
  if (note) html += `<div style="padding:12px 18px;font-size:0.82rem;color:var(--text-muted);border-top:1px solid var(--border)">${note}</div>`;
  html += '</div>';
  return html;
}

function introCard(icon, cls, title, desc, badges) {
  let b = '';
  if (badges) badges.forEach(bg => { b += `<div class="nf-rule-badge ${bg.type}">${bg.text}</div> `; });
  return `<div class="nf-intro-card"><div class="nf-intro-icon ${cls}"><span class="material-icons-round">${icon}</span></div><div class="nf-intro-body"><h3>${title}</h3><p>${desc}</p>${b}</div></div>`;
}

function fdList(title, items) {
  let html = `<div class="nf-fd-list"><h4><span class="material-icons-round" style="font-size:18px;color:var(--accent)">schema</span>${title}</h4>`;
  items.forEach(fd => { html += `<div class="nf-fd-item">${fd.left} <span class="nf-fd-arrow">→</span> ${fd.right}</div>`; });
  return html + '</div>';
}

function arrowSection(label) {
  return `<div class="nf-arrow-section"><span class="material-icons-round">south</span><span class="nf-arrow-label">${label}</span><span class="material-icons-round">south</span></div>`;
}

function renderNFContent(nf) {
  const el = $('#nfContent');
  if (nf === 'unnormalized') {
    el.innerHTML =
      introCard('warning', 'nf-warn', 'Unnormalized Form (UNF)', 'The raw data before any normalization. All information is stored in a single flat table with repeating groups and redundant data.', [
        { type: 'violation', text: '⚠ Contains repeating groups' },
        { type: 'violation', text: '⚠ Massive data redundancy' }
      ]) +
      '<div class="nf-schema-grid">' +
      schemaCard('ContactsFlat (Single Table)', 'table_chart',
        ['ContactID', 'Name', 'Email', 'Phone', 'Address', 'Groups', 'InterType', 'InterDate', 'Notes'],
        [
          ['<span class="pk">1</span>', 'John Doe', 'john.doe@gmail.com', '123-456-7890', '123 Main St', '<span class="highlight-col">Family, Friends</span>', 'Call', '2023-10-26', 'Discussed reunion'],
          ['<span class="pk">2</span>', 'Jane Smith', 'jane.smith@yahoo.com', '987-654-3210', '456 Oak Ave', 'Friends', 'Email', '2023-10-25', 'Dinner invite'],
          ['<span class="pk">3</span>', 'Bob Johnson', 'bob.j@hotmail.com', '555-123-4567', '789 Pine Rd', 'Work', 'Meeting', '2023-10-24', 'Project planning'],
          ['<span class="pk">1</span>', 'John Doe', 'john.doe@gmail.com', '123-456-7890', '123 Main St', '<span class="highlight-col">Family, Friends</span>', 'Call', '2023-10-26', 'Discussed reunion'],
        ],
        '⚠ "Groups" contains multiple values (repeating group). Contact data is duplicated per interaction.'
      ) +
      '</div>' +
      fdList('Identified Problems', [
        { left: '"Groups" column', right: 'Contains comma-separated values (multi-valued)' },
        { left: 'ContactID 1 appears twice', right: 'Redundant contact data for each interaction' },
        { left: 'No separate entities', right: 'Everything is crammed into one table' }
      ]);
  } else if (nf === '1nf') {
    el.innerHTML =
      introCard('looks_one', 'nf-ok', 'First Normal Form (1NF)', 'Eliminate repeating groups. Each column must contain only atomic (single) values, and each row must be unique.', [
        { type: 'satisfied', text: '✓ Atomic values only' },
        { type: 'satisfied', text: '✓ Unique rows with primary keys' },
        { type: 'violation', text: '⚠ Partial dependencies exist' }
      ]) +
      arrowSection('Split repeating groups into separate rows & tables') +
      '<div class="nf-schema-grid">' +
      schemaCard('Contacts', 'person',
        ['Column', 'Type', 'Key'],
        [
          ['<span class="pk">contact_id</span>', 'INT', '<span class="nf-key-badge pk-badge">PK</span>'],
          ['first_name', 'VARCHAR(50)', ''],
          ['last_name', 'VARCHAR(50)', ''],
          ['email', 'VARCHAR(100)', ''],
          ['phone', 'VARCHAR(20)', ''],
          ['address', 'VARCHAR(255)', ''],
        ]) +
      schemaCard('ContactGroups', 'group_work',
        ['Column', 'Type', 'Key'],
        [
          ['<span class="pk">group_id</span>', 'INT', '<span class="nf-key-badge pk-badge">PK</span>'],
          ['group_name', 'VARCHAR(50)', ''],
          ['description', 'TEXT', ''],
        ]) +
      schemaCard('ContactGroupMapping', 'link',
        ['Column', 'Type', 'Key'],
        [
          ['<span class="pk">mapping_id</span>', 'INT', '<span class="nf-key-badge pk-badge">PK</span>'],
          ['<span class="fk">contact_id</span>', 'INT', '<span class="nf-key-badge fk-badge">FK</span>'],
          ['<span class="fk">group_id</span>', 'INT', '<span class="nf-key-badge fk-badge">FK</span>'],
        ]) +
      schemaCard('Interactions', 'forum',
        ['Column', 'Type', 'Key'],
        [
          ['<span class="pk">interaction_id</span>', 'INT', '<span class="nf-key-badge pk-badge">PK</span>'],
          ['<span class="fk">contact_id</span>', 'INT', '<span class="nf-key-badge fk-badge">FK</span>'],
          ['interaction_type', 'VARCHAR(50)', ''],
          ['interaction_date', 'DATE', ''],
          ['notes', 'TEXT', ''],
        ]) +
      '</div>' +
      fdList('Functional Dependencies', [
        { left: 'contact_id', right: 'first_name, last_name, email, phone, address' },
        { left: 'group_id', right: 'group_name, description' },
        { left: 'mapping_id', right: 'contact_id, group_id' },
        { left: 'interaction_id', right: 'contact_id, interaction_type, interaction_date, notes' },
      ]);
  } else if (nf === '2nf') {
    el.innerHTML =
      introCard('looks_two', 'nf-ok', 'Second Normal Form (2NF)', 'Eliminate partial dependencies. Every non-key attribute must depend on the entire primary key, not just part of it.', [
        { type: 'satisfied', text: '✓ No partial dependencies' },
        { type: 'satisfied', text: '✓ All tables have single-column PKs' },
        { type: 'violation', text: '⚠ Transitive dependencies may exist' }
      ]) +
      arrowSection('Already in 2NF — all PKs are single-column') +
      '<div class="nf-schema-grid">' +
      schemaCard('Contacts ✓', 'person',
        ['Column', 'Depends On', 'Status'],
        [
          ['<span class="pk">contact_id</span>', '—', '<span class="nf-key-badge pk-badge">PK</span>'],
          ['first_name', 'contact_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['last_name', 'contact_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['email', 'contact_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['phone', 'contact_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['address', 'contact_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
        ]) +
      schemaCard('ContactGroups ✓', 'group_work',
        ['Column', 'Depends On', 'Status'],
        [
          ['<span class="pk">group_id</span>', '—', '<span class="nf-key-badge pk-badge">PK</span>'],
          ['group_name', 'group_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['description', 'group_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
        ]) +
      schemaCard('ContactGroupMapping ✓', 'link',
        ['Column', 'Depends On', 'Status'],
        [
          ['<span class="pk">mapping_id</span>', '—', '<span class="nf-key-badge pk-badge">PK</span>'],
          ['contact_id', 'mapping_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['group_id', 'mapping_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
        ]) +
      schemaCard('Interactions ✓', 'forum',
        ['Column', 'Depends On', 'Status'],
        [
          ['<span class="pk">interaction_id</span>', '—', '<span class="nf-key-badge pk-badge">PK</span>'],
          ['contact_id', 'interaction_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['interaction_type', 'interaction_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['interaction_date', 'interaction_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
          ['notes', 'interaction_id (full)', '<span class="nf-rule-badge satisfied">✓ OK</span>'],
        ]) +
      '</div>' +
      fdList('Why 2NF is Already Satisfied', [
        { left: 'All tables use single-column PKs', right: 'Partial dependency is impossible' },
        { left: 'contact_id → all contact attributes', right: 'Full functional dependency' },
        { left: 'group_id → group_name, description', right: 'Full functional dependency' },
      ]);
  } else if (nf === '3nf') {
    el.innerHTML =
      introCard('looks_3', 'nf-great', 'Third Normal Form (3NF)', 'Eliminate transitive dependencies. Non-key attributes must not depend on other non-key attributes — they must depend directly on the primary key.', [
        { type: 'satisfied', text: '✓ No transitive dependencies' },
        { type: 'satisfied', text: '✓ All non-key attrs depend directly on PK' }
      ]) +
      arrowSection('Checking for transitive dependencies...') +
      '<div class="nf-schema-grid">' +
      schemaCard('Contacts — 3NF Check', 'person',
        ['Dependency', 'Type', 'Verdict'],
        [
          ['contact_id → first_name', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
          ['contact_id → last_name', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
          ['contact_id → email', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
          ['contact_id → phone', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
          ['contact_id → address', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
        ],
        'No non-key attribute determines another non-key attribute.') +
      schemaCard('ContactGroups — 3NF Check', 'group_work',
        ['Dependency', 'Type', 'Verdict'],
        [
          ['group_id → group_name', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
          ['group_id → description', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
        ],
        'group_name does not determine description or vice versa.') +
      schemaCard('Interactions — 3NF Check', 'forum',
        ['Dependency', 'Type', 'Verdict'],
        [
          ['interaction_id → contact_id', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
          ['interaction_id → interaction_type', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
          ['interaction_id → interaction_date', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
          ['interaction_id → notes', 'Direct', '<span class="nf-rule-badge satisfied">✓ No transitive</span>'],
        ],
        'interaction_type does not determine notes — each depends only on interaction_id.') +
      '</div>' +
      fdList('3NF Verification Summary', [
        { left: 'Contacts table', right: 'No A → B → C chain among non-key attrs ✓' },
        { left: 'ContactGroups table', right: 'group_name and description are independent ✓' },
        { left: 'ContactGroupMapping', right: 'Only contains keys — trivially in 3NF ✓' },
        { left: 'Interactions table', right: 'All attrs depend directly on interaction_id ✓' },
      ]);
  } else if (nf === 'bcnf') {
    el.innerHTML =
      introCard('verified', 'nf-great', 'Boyce-Codd Normal Form (BCNF)', 'For every functional dependency X → Y, X must be a superkey. BCNF is a stricter version of 3NF that eliminates all remaining anomalies.', [
        { type: 'satisfied', text: '✓ Every determinant is a superkey' },
        { type: 'satisfied', text: '✓ Schema is in BCNF' }
      ]) +
      arrowSection('Verifying every determinant is a superkey...') +
      '<div class="nf-schema-grid">' +
      schemaCard('Contacts — BCNF', 'person',
        ['FD', 'Determinant', 'Superkey?'],
        [
          ['contact_id → all attrs', 'contact_id', '<span class="nf-rule-badge satisfied">✓ Yes (PK)</span>'],
        ],
        'Only determinant is the PK — satisfies BCNF.') +
      schemaCard('ContactGroups — BCNF', 'group_work',
        ['FD', 'Determinant', 'Superkey?'],
        [
          ['group_id → group_name, desc', 'group_id', '<span class="nf-rule-badge satisfied">✓ Yes (PK)</span>'],
        ],
        'Only determinant is the PK — satisfies BCNF.') +
      schemaCard('ContactGroupMapping — BCNF', 'link',
        ['FD', 'Determinant', 'Superkey?'],
        [
          ['mapping_id → contact_id, group_id', 'mapping_id', '<span class="nf-rule-badge satisfied">✓ Yes (PK)</span>'],
        ],
        'Candidate key {contact_id, group_id} also forms a superkey. No violation.') +
      schemaCard('Interactions — BCNF', 'forum',
        ['FD', 'Determinant', 'Superkey?'],
        [
          ['interaction_id → all attrs', 'interaction_id', '<span class="nf-rule-badge satisfied">✓ Yes (PK)</span>'],
        ],
        'Only determinant is the PK — satisfies BCNF.') +
      '</div>' +
      fdList('BCNF Final Summary', [
        { left: 'All 4 tables', right: 'Every determinant is a candidate key ✓' },
        { left: 'No anomalies', right: 'Insert, Update, Delete anomalies eliminated ✓' },
        { left: 'Schema quality', right: 'Production-ready normalized design ✓' },
      ]);
  }
}

// ---- Initialize ----
document.addEventListener('DOMContentLoaded', () => {
  loadDashboard();
});
