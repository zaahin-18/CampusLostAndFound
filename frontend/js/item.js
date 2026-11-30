const ITEM_DETAILS_API_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/items';
const CLAIMS_API_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/claims';

let currentItemId = null;

function showItemMessage(message, type) {
  const container = document.getElementById('item-message');
  if (!container) return;

  container.className = type === 'error' ? 'alert-error' : 'alert-success';
  container.textContent = message;
}

function addItemDetail(container, label, value, className) {
  const field = document.createElement('div');
  field.className = 'form-group';

  const labelElement = document.createElement('strong');
  labelElement.textContent = label;

  const valueElement = document.createElement('p');
  valueElement.className = className || 'card-text';
  valueElement.textContent = value || 'Not provided';

  field.append(labelElement, valueElement);
  container.appendChild(field);
}

function formatItemDate(dateValue) {
  if (!dateValue) return 'Not provided';
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime()) ? String(dateValue) : date.toLocaleDateString();
}

function addItemImage(container, imageUrl) {
  if (!imageUrl) return;

  const label = document.createElement('strong');
  label.textContent = 'Image';
  container.appendChild(label);

  let parsedUrl;
  try {
    parsedUrl = new URL(imageUrl, window.location.href);
  } catch (error) {
    addItemDetail(container, 'Image URL', imageUrl);
    return;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    addItemDetail(container, 'Image URL', imageUrl);
    return;
  }

  const image = document.createElement('img');
  image.className = 'item-detail-image';
  image.src = parsedUrl.href;
  image.alt = 'Photo of ' + (document.querySelector('#item-details h1')?.textContent || 'the reported item');
  image.addEventListener('error', () => {
    image.replaceWith(document.createTextNode('Image could not be loaded.'));
  }, { once: true });
  container.appendChild(image);
}

function renderItemDetails(item, authenticated) {
  const details = document.getElementById('item-details');
  if (!details) return;

  details.replaceChildren();
  details.setAttribute('aria-busy', 'false');

  const title = document.createElement('h1');
  title.className = 'card-title';
  title.textContent = item.title || 'Item details';
  details.appendChild(title);

  addItemDetail(details, 'Item ID', item._id);
  addItemImage(details, item.image);
  addItemDetail(details, 'Description', item.description, 'card-text item-detail-description');
  addItemDetail(details, 'Type', item.type);
  addItemDetail(details, 'Category', item.category);
  addItemDetail(details, 'Location', item.location);
  addItemDetail(details, 'Date lost or found', formatItemDate(item.date));
  addItemDetail(details, 'Reported by', item.reportedBy);
  addItemDetail(details, 'Status', item.status);

  const claimSection = document.getElementById('claim-section');
  const canSubmitClaim = authenticated &&
    item.status === 'open' &&
    item.isReporter === false;

  if (claimSection) {
    claimSection.hidden = !canSubmitClaim;
  }

  const claimGuidance = document.getElementById('claim-guidance');
  if (claimGuidance) {
    claimGuidance.textContent = item.type === 'found'
      ? 'Describe the item and provide details that help verify it belongs to you.'
      : item.type === 'lost'
        ? 'Explain how you found the item.'
        : 'Explain why you believe you own this item and provide identifying details.';
  }

  if (!authenticated && item.status === 'open') {
    showItemMessage('Log in to submit a claim for this item.', 'success');
  } else if (item.isReporter === true) {
    showItemMessage('You reported this item, so you cannot submit a claim for it.', 'success');
  } else {
    const messageContainer = document.getElementById('item-message');
    if (messageContainer) {
      messageContainer.className = '';
      messageContainer.textContent = '';
    }
  }
}

async function loadItemDetails() {
  const itemId = new URLSearchParams(window.location.search).get('id');
  const details = document.getElementById('item-details');
  const token = getToken();

  if (!itemId) {
    if (details) {
      details.setAttribute('aria-busy', 'false');
      details.textContent = 'No item ID was provided.';
    }
    showItemMessage('Unable to load item details: missing item ID.', 'error');
    return;
  }

  currentItemId = itemId;

  try {
    const headers = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(
      `${ITEM_DETAILS_API_URL}/${encodeURIComponent(itemId)}`,
      { headers }
    );
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || 'Unable to load item details.');
    }

    renderItemDetails(data, Boolean(token));
  } catch (error) {
    console.error('Error loading item details:', error);
    if (details) {
      details.setAttribute('aria-busy', 'false');
      details.textContent = 'Item details are unavailable.';
    }
    showItemMessage(error.message || 'Network error while loading item details.', 'error');
  }
}

function setClaimSubmitting(isSubmitting) {
  const button = document.getElementById('claim-submit');
  if (button) {
    button.disabled = isSubmitting;
    button.textContent = isSubmitting ? 'Submitting...' : 'Submit Claim';
  }
}

async function handleClaimSubmit(event) {
  event.preventDefault();

  const token = getToken();
  if (!token) {
    showItemMessage('Please log in before submitting a claim.', 'error');
    return;
  }

  const message = document.getElementById('claim-message').value.trim();
  if (!message) {
    showItemMessage('Claim message is required.', 'error');
    return;
  }

  setClaimSubmitting(true);

  try {
    const response = await fetch(
      `${CLAIMS_API_URL}/${encodeURIComponent(currentItemId)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ message })
      }
    );
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || 'Unable to submit your claim.');
    }

    showItemMessage('Your claim was submitted successfully.', 'success');
    document.getElementById('claim-form').reset();
    document.getElementById('claim-section').hidden = true;
  } catch (error) {
    console.error('Claim submission error:', error);
    showItemMessage(error.message || 'Network error while submitting your claim.', 'error');
  } finally {
    setClaimSubmitting(false);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const claimForm = document.getElementById('claim-form');
  if (claimForm) {
    claimForm.addEventListener('submit', handleClaimSubmit);
  }

  loadItemDetails();
});
