const ADMIN_API_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/admin';
const ITEMS_API_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/items';
const CLAIMS_API_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/claims';
const ADMIN_PAGE_SIZE = 10;

const pageNumbers = { items: 1, claims: 1, users: 1 };
const paginationData = { items: null, claims: null, users: null };

function showAdminMessage(section, message, type) {
  const element = document.getElementById(`${section}-message`);
  if (!element) return;

  element.className = message ? `admin-section-message alert-${type}` : 'admin-section-message';
  element.textContent = message;
}

async function requestJson(url, options) {
  const requestOptions = options || {};
  const headers = Object.assign({}, requestOptions.headers || {}, {
    Authorization: `Bearer ${getToken()}`
  });
  const response = await fetch(url, Object.assign({}, requestOptions, { headers }));

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new Error('The server returned an invalid response.');
  }

  if (!response.ok) {
    throw new Error(data.error || data.message || `Request failed with status ${response.status}.`);
  }

  return data;
}

function formatAdminDate(value) {
  if (!value) return 'Not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
}

function setTableMessage(bodyId, columnCount, message, className) {
  const body = document.getElementById(bodyId);
  if (!body) return;

  body.replaceChildren();
  const row = document.createElement('tr');
  const cell = document.createElement('td');
  cell.colSpan = columnCount;
  cell.textContent = message;
  if (className) cell.className = className;
  row.appendChild(cell);
  body.appendChild(row);
}

function createCell(value) {
  const cell = document.createElement('td');
  cell.textContent = value == null || value === '' ? '—' : String(value);
  return cell;
}

function createStatusBadge(status, baseClass, statusClassPrefix) {
  const badge = document.createElement('span');
  badge.className = `${baseClass} ${statusClassPrefix}-${status}`;
  const labels = {
    item_claimed: 'Item claimed',
    item_resolved: 'Item resolved'
  };
  badge.textContent = labels[status] || (status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown');
  return badge;
}

function createActionButton(label, action, id, className) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `btn ${className}`;
  button.textContent = label;
  button.dataset.action = action;
  button.dataset.id = id;
  return button;
}

function setPagination(list, pagination) {
  paginationData[list] = pagination;
  pageNumbers[list] = pagination.currentPage;

  const totalPages = Math.max(pagination.totalPages, 1);
  const pageInfo = document.getElementById(`${list}-page-info`);
  if (pageInfo) {
    pageInfo.textContent = `Page ${pagination.currentPage} of ${totalPages} · ${pagination.totalItems} total`;
  }

  document.querySelectorAll(`[data-page-list="${list}"]`).forEach(button => {
    const direction = Number(button.dataset.pageDirection);
    button.disabled = direction < 0
      ? pagination.currentPage <= 1
      : pagination.totalPages === 0 || pagination.currentPage >= pagination.totalPages;
  });
}

async function loadAvailablePage(list, pagination, loader) {
  const lastPage = Math.max(pagination.totalPages, 1);
  if (pageNumbers[list] > lastPage) {
    pageNumbers[list] = lastPage;
    await loader();
    return true;
  }
  return false;
}

function createListQuery(list, formId) {
  const query = new URLSearchParams({
    page: String(pageNumbers[list]),
    limit: String(ADMIN_PAGE_SIZE)
  });
  const form = document.getElementById(formId);
  if (!form) return query;

  new FormData(form).forEach((value, key) => {
    const trimmedValue = String(value).trim();
    if (trimmedValue) query.set(key, trimmedValue);
  });
  return query;
}

async function loadStats() {
  const container = document.getElementById('stats-grid');
  if (!container) return;

  container.setAttribute('aria-busy', 'true');
  showAdminMessage('stats', '', 'error');
  const statElements = {
    totalUsers: 'stat-total-users',
    totalItems: 'stat-total-items',
    lostItems: 'stat-lost-items',
    foundItems: 'stat-found-items',
    openItems: 'stat-open-items',
    claimedItems: 'stat-claimed-items',
    resolvedItems: 'stat-resolved-items',
    pendingClaims: 'stat-pending-claims'
  };

  try {
    const data = await requestJson(`${ADMIN_API_URL}/stats`);
    const stats = data.stats;

    Object.keys(statElements).forEach(key => {
      const element = document.getElementById(statElements[key]);
      if (element) element.textContent = String(stats[key]);
    });
  } catch (error) {
    console.error('Error loading admin statistics:', error);
    Object.values(statElements).forEach(id => {
      const element = document.getElementById(id);
      if (element) element.textContent = '—';
    });
    showAdminMessage('stats', error.message || 'Unable to load statistics.', 'error');
  } finally {
    container.setAttribute('aria-busy', 'false');
  }
}

async function loadItems() {
  const body = document.getElementById('items-table-body');
  if (!body) return;

  setTableMessage('items-table-body', 7, 'Loading items...');
  showAdminMessage('items', '', 'error');

  try {
    const query = createListQuery('items', 'items-filter-form');
    const data = await requestJson(`${ADMIN_API_URL}/items?${query.toString()}`);
    const items = data.items;
    if (!Array.isArray(items) || !data.pagination) {
      throw new Error('The server returned an invalid items response.');
    }

    if (await loadAvailablePage('items', data.pagination, loadItems)) return;
    setPagination('items', data.pagination);
    body.replaceChildren();
    if (items.length === 0) {
      setTableMessage('items-table-body', 7, 'No items match these filters.');
      return;
    }

    items.forEach(item => {
      const row = document.createElement('tr');
      row.appendChild(createCell(item.title));
      row.appendChild(createCell(item.type ? item.type.toUpperCase() : ''));
      row.appendChild(createCell(item.category));
      row.appendChild(createCell(item.reportedBy && item.reportedBy.name));
      row.appendChild(createCell(formatAdminDate(item.date)));

      const statusCell = document.createElement('td');
      statusCell.appendChild(createStatusBadge(item.status, 'item-badge', 'badge'));
      row.appendChild(statusCell);

      const actionsCell = document.createElement('td');
      actionsCell.className = 'admin-actions-cell';
      if (item.status === 'open') {
        actionsCell.appendChild(createActionButton('Resolve', 'resolve-item', item._id, 'btn-success'));
      }
      actionsCell.appendChild(createActionButton('Delete', 'delete-item', item._id, 'btn-danger'));
      row.appendChild(actionsCell);
      body.appendChild(row);
    });
  } catch (error) {
    console.error('Error loading admin items:', error);
    setTableMessage('items-table-body', 7, error.message || 'Unable to load items.', 'alert-error');
  }
}

async function loadClaims() {
  const body = document.getElementById('claims-table-body');
  if (!body) return;

  setTableMessage('claims-table-body', 6, 'Loading claims...');
  showAdminMessage('claims', '', 'error');

  try {
    const query = createListQuery('claims', 'claims-filter-form');
    const data = await requestJson(`${ADMIN_API_URL}/claims?${query.toString()}`);
    const claims = data.claims;
    if (!Array.isArray(claims) || !data.pagination) {
      throw new Error('The server returned an invalid claims response.');
    }

    if (await loadAvailablePage('claims', data.pagination, loadClaims)) return;
    setPagination('claims', data.pagination);
    body.replaceChildren();
    if (claims.length === 0) {
      setTableMessage('claims-table-body', 6, 'No claims match this status.');
      return;
    }

    claims.forEach(claim => {
      const row = document.createElement('tr');
      row.appendChild(createCell(claim.item && claim.item.title));
      row.appendChild(createCell(claim.claimedBy && claim.claimedBy.name));
      row.appendChild(createCell(claim.message));

      const statusCell = document.createElement('td');
      statusCell.appendChild(createStatusBadge(claim.status, 'claim-status', 'claim-status'));
      row.appendChild(statusCell);
      row.appendChild(createCell(formatAdminDate(claim.createdAt)));

      const actionsCell = document.createElement('td');
      actionsCell.className = 'admin-actions-cell';
      if (claim.status === 'pending') {
        actionsCell.appendChild(createActionButton('Approve', 'approve-claim', claim._id, 'btn-success'));
        actionsCell.appendChild(createActionButton('Reject', 'reject-claim', claim._id, 'btn-danger'));
      } else {
        actionsCell.textContent = '—';
      }
      row.appendChild(actionsCell);
      body.appendChild(row);
    });
  } catch (error) {
    console.error('Error loading admin claims:', error);
    setTableMessage('claims-table-body', 6, error.message || 'Unable to load claims.', 'alert-error');
  }
}

async function loadUsers() {
  const body = document.getElementById('users-table-body');
  if (!body) return;

  setTableMessage('users-table-body', 4, 'Loading users...');
  showAdminMessage('users', '', 'error');

  try {
    const query = createListQuery('users', 'users-filter-form');
    const data = await requestJson(`${ADMIN_API_URL}/users?${query.toString()}`);
    const users = data.users;
    if (!Array.isArray(users) || !data.pagination) {
      throw new Error('The server returned an invalid users response.');
    }

    if (await loadAvailablePage('users', data.pagination, loadUsers)) return;
    setPagination('users', data.pagination);
    body.replaceChildren();
    if (users.length === 0) {
      setTableMessage('users-table-body', 4, 'No users match this search.');
      return;
    }

    users.forEach(user => {
      const row = document.createElement('tr');
      row.appendChild(createCell(user.name));
      row.appendChild(createCell(user.email));
      row.appendChild(createCell(user.role));
      row.appendChild(createCell(formatAdminDate(user.createdAt)));
      body.appendChild(row);
    });
  } catch (error) {
    console.error('Error loading admin users:', error);
    setTableMessage('users-table-body', 4, error.message || 'Unable to load users.', 'alert-error');
  }
}

async function handleItemAction(button) {
  const { action, id } = button.dataset;
  const row = button.closest('tr');
  const title = row ? row.cells[0].textContent : 'this item';

  if (action === 'delete-item' && !window.confirm(`Delete "${title}"? This cannot be undone.`)) {
    return;
  }

  button.disabled = true;
  const endpoint = action === 'resolve-item'
    ? `${ITEMS_API_URL}/${encodeURIComponent(id)}/resolve`
    : `${ITEMS_API_URL}/${encodeURIComponent(id)}`;

  try {
    await requestJson(endpoint, {
      method: action === 'resolve-item' ? 'PATCH' : 'DELETE'
    });
    await Promise.all([loadItems(), loadStats()]);
    showAdminMessage('items', action === 'delete-item' ? 'Item deleted.' : 'Item resolved.', 'success');
  } catch (error) {
    console.error('Error managing item:', error);
    showAdminMessage('items', error.message || 'Unable to update this item.', 'error');
    button.disabled = false;
  }
}

async function handleClaimAction(button, action) {
  const { id } = button.dataset;
  button.disabled = true;

  try {
    await requestJson(`${CLAIMS_API_URL}/${encodeURIComponent(id)}/${action}`, {
      method: 'PATCH'
    });
    await Promise.all([loadClaims(), loadStats()]);
    showAdminMessage('claims', `Claim ${action === 'approve' ? 'approved' : 'rejected'}.`, 'success');
  } catch (error) {
    console.error('Error managing claim:', error);
    showAdminMessage('claims', error.message || 'Unable to update this claim.', 'error');
    button.disabled = false;
  }
}

function handleAdminPageClick(event) {
  const pageButton = event.target.closest('button[data-page-list][data-page-direction]');
  if (pageButton) {
    const list = pageButton.dataset.pageList;
    const currentPagination = paginationData[list];
    if (!currentPagination) return;

    const nextPage = pageNumbers[list] + Number(pageButton.dataset.pageDirection);
    if (nextPage < 1 || nextPage > currentPagination.totalPages) return;
    pageNumbers[list] = nextPage;
    if (list === 'items') loadItems();
    if (list === 'claims') loadClaims();
    if (list === 'users') loadUsers();
    return;
  }

  const actionButton = event.target.closest('button[data-action][data-id]');
  if (!actionButton) return;

  if (actionButton.dataset.action === 'resolve-item' || actionButton.dataset.action === 'delete-item') {
    handleItemAction(actionButton);
  } else if (actionButton.dataset.action === 'approve-claim' || actionButton.dataset.action === 'reject-claim') {
    const action = actionButton.dataset.action === 'approve-claim' ? 'approve' : 'reject';
    handleClaimAction(actionButton, action);
  }
}

function handleFilterSubmit(event, list, loader) {
  event.preventDefault();
  pageNumbers[list] = 1;
  loader();
}

function initializeDashboard() {
  if (!isAuthenticated()) {
    window.location.replace('/login.html');
    return;
  }

  const user = getUser();
  if (!user || user.role !== 'admin') {
    window.location.replace('/');
    return;
  }

  document.getElementById('admin-page').addEventListener('click', handleAdminPageClick);
  document.getElementById('items-filter-form').addEventListener('submit', event => {
    handleFilterSubmit(event, 'items', loadItems);
  });
  document.getElementById('claims-filter-form').addEventListener('submit', event => {
    handleFilterSubmit(event, 'claims', loadClaims);
  });
  document.getElementById('users-filter-form').addEventListener('submit', event => {
    handleFilterSubmit(event, 'users', loadUsers);
  });

  document.getElementById('items-filter-form').addEventListener('reset', () => {
    window.setTimeout(() => {
      pageNumbers.items = 1;
      loadItems();
    }, 0);
  });
  document.getElementById('claims-filter-form').addEventListener('reset', () => {
    window.setTimeout(() => {
      pageNumbers.claims = 1;
      loadClaims();
    }, 0);
  });
  document.getElementById('users-filter-form').addEventListener('reset', () => {
    window.setTimeout(() => {
      pageNumbers.users = 1;
      loadUsers();
    }, 0);
  });

  Promise.all([loadStats(), loadItems(), loadClaims(), loadUsers()]);
}

document.addEventListener('DOMContentLoaded', initializeDashboard);
