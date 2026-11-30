const MY_REPORTS_API_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/items';

let editingReportId = null;
let lastFocusedElement = null;

function showReportsMessage(message, type) {
  const container = document.getElementById('reports-message');
  if (!container) return;

  container.className = type === 'error' ? 'alert-error' : 'alert-success';
  container.textContent = message;
}

function addReportDetail(container, label, value) {
  const detail = document.createElement('p');
  detail.className = 'card-text my-report-detail';

  const labelElement = document.createElement('strong');
  labelElement.textContent = `${label}: `;
  detail.append(labelElement, document.createTextNode(value || 'Not provided'));
  container.appendChild(detail);
}

function formatReportDate(value) {
  if (!value) return 'Not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
}

function createReportAction(label, action, itemId, className) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `btn ${className}`;
  button.textContent = label;
  button.dataset.action = action;
  button.dataset.itemId = itemId;
  return button;
}

function renderReport(item) {
  const card = document.createElement('article');
  card.className = 'card my-report-card';

  const title = document.createElement('h2');
  title.className = 'card-title';
  title.textContent = item.title || 'Untitled report';
  card.appendChild(title);

  addReportDetail(card, 'Type', item.type ? item.type.toUpperCase() : '');
  addReportDetail(card, 'Category', item.category);
  addReportDetail(card, 'Location', item.location);
  addReportDetail(card, 'Date', formatReportDate(item.date));

  const status = document.createElement('span');
  const itemStatus = (item.status || 'open').toLowerCase();
  status.className = `item-badge badge-${itemStatus}`;
  status.textContent = itemStatus.charAt(0).toUpperCase() + itemStatus.slice(1);
  card.appendChild(status);

  const actions = document.createElement('div');
  actions.className = 'my-report-actions';
  actions.appendChild(createReportAction('Edit', 'edit', item._id, 'btn-primary'));

  if (itemStatus !== 'claimed' && itemStatus !== 'resolved') {
    actions.appendChild(createReportAction('Mark Resolved', 'resolve', item._id, 'btn-success'));
  }

  actions.appendChild(createReportAction('Delete', 'delete', item._id, 'btn-danger'));
  card.appendChild(actions);

  return card;
}

async function loadReports() {
  const container = document.getElementById('reports-list');
  if (!container) return;

  container.setAttribute('aria-busy', 'true');
  container.replaceChildren();
  const loadingMessage = document.createElement('p');
  loadingMessage.className = 'card-text';
  loadingMessage.textContent = 'Loading your reports...';
  container.appendChild(loadingMessage);

  try {
    const response = await fetch(`${MY_REPORTS_API_URL}/my`, {
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || 'Unable to load your reports.');
    }

    const reports = Array.isArray(data) ? data : data.items;
    if (!Array.isArray(reports)) {
      throw new Error('The server returned an invalid reports response.');
    }

    container.replaceChildren();
    reportsById.clear();
    if (reports.length === 0) {
      const emptyState = document.createElement('p');
      emptyState.className = 'card-text';
      emptyState.textContent = 'You have not reported any items yet.';
      container.appendChild(emptyState);
      return;
    }

    reports.forEach(item => {
      reportsById.set(String(item._id), item);
      container.appendChild(renderReport(item));
    });
  } catch (error) {
    console.error('Error loading user reports:', error);
    container.replaceChildren();
    const errorMessage = document.createElement('p');
    errorMessage.className = 'alert-error';
    errorMessage.textContent = error.message || 'Unable to load your reports.';
    container.appendChild(errorMessage);
  } finally {
    container.setAttribute('aria-busy', 'false');
  }
}

function formatDateForInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function openEditForm(item) {
  const modal = document.getElementById('edit-modal');
  const form = document.getElementById('edit-report-form');
  if (!modal || !form) return;

  editingReportId = item._id;
  lastFocusedElement = document.activeElement;
  form.elements.title.value = item.title || '';
  form.elements.description.value = item.description || '';
  form.elements.type.value = item.type || 'lost';
  form.elements.category.value = item.category || 'other';
  form.elements.location.value = item.location || '';
  form.elements.date.value = formatDateForInput(item.date);
  form.elements.image.value = item.image || '';
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  form.elements.title.focus();
}

function closeEditForm() {
  const modal = document.getElementById('edit-modal');
  if (!modal) return;

  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  editingReportId = null;
  if (lastFocusedElement) lastFocusedElement.focus();
}

function setEditSubmitting(isSubmitting) {
  const button = document.getElementById('save-edit');
  if (!button) return;

  button.disabled = isSubmitting;
  button.textContent = isSubmitting ? 'Saving...' : 'Save Changes';
}

async function handleEditSubmit(event) {
  event.preventDefault();
  if (!editingReportId) return;

  const form = event.currentTarget;
  const formData = new FormData(form);
  const updatedItem = {
    title: formData.get('title').trim(),
    description: formData.get('description').trim(),
    type: formData.get('type'),
    category: formData.get('category'),
    location: formData.get('location').trim(),
    date: formData.get('date'),
    image: formData.get('image').trim()
  };

  setEditSubmitting(true);

  try {
    const response = await fetch(
      `${MY_REPORTS_API_URL}/${encodeURIComponent(editingReportId)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(updatedItem)
      }
    );
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || 'Unable to update this report.');
    }

    closeEditForm();
    showReportsMessage('Report updated successfully.', 'success');
    await loadReports();
  } catch (error) {
    console.error('Error updating report:', error);
    showReportsMessage(error.message || 'Unable to update this report.', 'error');
  } finally {
    setEditSubmitting(false);
  }
}

async function handleReportAction(event) {
  const button = event.target.closest('button[data-action][data-item-id]');
  if (!button) return;

  const { action, itemId } = button.dataset;
  const item = reportsById.get(itemId);
  if (!item) return;

  if (action === 'edit') {
    openEditForm(item);
    return;
  }

  if (action === 'delete' && !window.confirm(`Delete "${item.title}"? This cannot be undone.`)) {
    return;
  }

  button.disabled = true;

  try {
    const request = action === 'resolve'
      ? {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${getToken()}` }
        }
      : {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${getToken()}` }
        };
    const endpoint = action === 'resolve'
      ? `${MY_REPORTS_API_URL}/${encodeURIComponent(itemId)}/resolve`
      : `${MY_REPORTS_API_URL}/${encodeURIComponent(itemId)}`;
    const response = await fetch(endpoint, request);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || `Unable to ${action} this report.`);
    }

    showReportsMessage(
      action === 'delete' ? 'Report deleted successfully.' : 'Report marked as resolved.',
      'success'
    );
    await loadReports();
  } catch (error) {
    console.error(`Error attempting to ${action} report:`, error);
    showReportsMessage(error.message || `Unable to ${action} this report.`, 'error');
    button.disabled = false;
  }
}

const reportsById = new Map();

document.addEventListener('DOMContentLoaded', () => {
  if (!isAuthenticated()) {
    window.location.replace('/login.html');
    return;
  }

  const reportsLink = document.getElementById('my-reports-link');
  if (reportsLink) reportsLink.hidden = false;

  const reportsList = document.getElementById('reports-list');
  reportsList.addEventListener('click', handleReportAction);

  const editForm = document.getElementById('edit-report-form');
  editForm.addEventListener('submit', handleEditSubmit);
  document.getElementById('close-edit').addEventListener('click', closeEditForm);
  document.getElementById('cancel-edit').addEventListener('click', closeEditForm);

  const modal = document.getElementById('edit-modal');
  modal.addEventListener('click', event => {
    if (event.target === modal) closeEditForm();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && modal.classList.contains('active')) {
      closeEditForm();
    }
  });

  loadReports();
});
