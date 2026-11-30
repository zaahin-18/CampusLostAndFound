const CLAIMS_API_BASE_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/claims';
const CLAIM_STATUS_LABELS = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  item_claimed: 'Item claimed',
  item_resolved: 'Item resolved'
};
const MY_CLAIM_OUTCOME_LABELS = {
  item_claimed: 'This item has been claimed. Your claim is no longer active.',
  item_resolved: 'This item has been resolved. Your claim is no longer active.'
};

function showClaimsMessage(message, type) {
  const container = document.getElementById('claims-message');
  if (!container) return;

  container.className = type === 'error' ? 'alert-error' : 'alert-success';
  container.textContent = message;
}

function addClaimDetail(container, label, value) {
  const detail = document.createElement('p');
  detail.className = 'card-text claims-detail';

  const labelElement = document.createElement('strong');
  labelElement.textContent = `${label}: `;
  detail.append(labelElement, document.createTextNode(value || 'Not provided'));
  container.appendChild(detail);
}

function formatClaimDate(value) {
  if (!value) return 'Not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
}

function renderClaim(claim, received) {
  const card = document.createElement('article');
  card.className = 'claim-card';

  const title = document.createElement('h3');
  title.className = 'card-title';
  title.textContent = claim.item?.title || 'Item unavailable';
  card.appendChild(title);

  if (claim.item) {
    addClaimDetail(card, 'Type', claim.item.type);
    addClaimDetail(card, 'Category', claim.item.category);
    addClaimDetail(card, 'Location', claim.item.location);
    addClaimDetail(card, 'Date', formatClaimDate(claim.item.date));
  }

  if (received) {
    addClaimDetail(card, 'Claimed by', claim.claimedBy?.name || 'Unknown user');
  } else if (claim.item?.description) {
    addClaimDetail(card, 'Description', claim.item.description);
  }

  addClaimDetail(card, 'Claim message', claim.message);

  const status = document.createElement('span');
  status.className = `claim-status claim-status-${claim.status}`;
  status.textContent = received
    ? CLAIM_STATUS_LABELS[claim.status] || 'Unknown'
    : MY_CLAIM_OUTCOME_LABELS[claim.status] || CLAIM_STATUS_LABELS[claim.status] || 'Unknown';
  card.appendChild(status);

  if (received && claim.status === 'pending') {
    const actions = document.createElement('div');
    actions.className = 'claim-actions';
    actions.append(
      createClaimAction('Approve', 'approve', claim._id),
      createClaimAction('Reject', 'reject', claim._id)
    );
    card.appendChild(actions);
  }

  return card;
}

function createClaimAction(label, action, claimId) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `btn ${action === 'approve' ? 'btn-success' : 'btn-danger'}`;
  button.textContent = label;
  button.dataset.action = action;
  button.dataset.claimId = claimId;
  return button;
}

async function loadClaimList(containerId, endpoint, received) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.setAttribute('aria-busy', 'true');
  container.replaceChildren();

  try {
    const response = await fetch(`${CLAIMS_API_BASE_URL}/${endpoint}`, {
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    const claims = await response.json();

    if (!response.ok) {
      throw new Error(claims.error || claims.message || 'Unable to load claims.');
    }

    if (!Array.isArray(claims) || claims.length === 0) {
      const emptyState = document.createElement('p');
      emptyState.className = 'card-text';
      emptyState.textContent = received
        ? 'No claims have been received for your reported items.'
        : 'You have not submitted any claims yet.';
      container.appendChild(emptyState);
      return;
    }

    claims.forEach(claim => container.appendChild(renderClaim(claim, received)));
  } catch (error) {
    console.error(`Error loading ${endpoint} claims:`, error);
    const errorMessage = document.createElement('p');
    errorMessage.className = 'alert-error';
    errorMessage.textContent = error.message || 'Unable to load claims.';
    container.appendChild(errorMessage);
  } finally {
    container.setAttribute('aria-busy', 'false');
  }
}

async function handleClaimAction(event) {
  const button = event.target.closest('button[data-action][data-claim-id]');
  if (!button) return;

  const { action, claimId } = button.dataset;
  button.disabled = true;

  try {
    const response = await fetch(
      `${CLAIMS_API_BASE_URL}/${encodeURIComponent(claimId)}/${action}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${getToken()}` }
      }
    );
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || `Unable to ${action} this claim.`);
    }

    showClaimsMessage(`Claim ${action === 'approve' ? 'approved' : 'rejected'}.`, 'success');
    await loadClaimList('received-claims', 'received', true);
  } catch (error) {
    console.error(`Error attempting to ${action} claim:`, error);
    showClaimsMessage(error.message || `Unable to ${action} this claim.`, 'error');
    button.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const token = getToken();
  if (!token) {
    showClaimsMessage('Log in to view your claims.', 'error');
    document.getElementById('my-claims').textContent = 'Authentication is required.';
    document.getElementById('received-claims').textContent = 'Authentication is required.';
    document.getElementById('my-claims').setAttribute('aria-busy', 'false');
    document.getElementById('received-claims').setAttribute('aria-busy', 'false');
    return;
  }

  document.getElementById('received-claims').addEventListener('click', handleClaimAction);
  loadClaimList('my-claims', 'user', false);
  loadClaimList('received-claims', 'received', true);
});
