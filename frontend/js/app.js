/**
 * Campus Lost & Found - Main Application JavaScript
 * Handles fetching, rendering, filtering, and search functionality for items.
 */

// Configuration
const API_BASE_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/items';

// State - defensive defaults
let items = [];
let isLoading = false;
let lastError = null;

// DOM Elements cache (initialized after DOM load)
let searchInputElement = null;
let typeFilterElement = null;
let categoryFilterElement = null;
let itemsContainerElement = null;

/**
 * Initialize the application - all entry point
 */
function init() {
  // Cache DOM elements safely
  try {
    searchInputElement = document.getElementById('search-input');
    typeFilterElement = document.getElementById('type-filter');
    categoryFilterElement = document.getElementById('category-filter');
    itemsContainerElement = document.getElementById('items-container');

    // Attach event listeners only if elements exist
    if (itemsContainerElement) {
      itemsContainerElement.addEventListener('click', handleItemCardClick);
      itemsContainerElement.addEventListener('keydown', handleItemCardKeydown);
    }
    if (searchInputElement) {
      searchInputElement.addEventListener('input', handleSearch);
    }
    if (typeFilterElement) {
      typeFilterElement.addEventListener('change', handleFilters);
    }
    if (categoryFilterElement) {
      categoryFilterElement.addEventListener('change', handleFilters);
    }
  } catch (e) {
    console.error('Error initializing DOM:', e);
  }

  // Fetch items on load
  fetchItems();
}

/**
 * Safely get a value from an element if it exists
 */
function safeGetValue(element, fallback = '') {
  return element ? String(element.value).trim() : fallback;
}

/**
 * Fetch items from the API
 */
async function fetchItems() {
  // Ensure DOM is ready before trying to render with filters
  const isDomReady = searchInputElement && typeFilterElement && categoryFilterElement;

  isLoading = true;
  lastError = null;
  clearError(); // Clear previous errors

  try {
    const response = await fetch(API_BASE_URL);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    items = Array.isArray(data) ? data : (data.items || []);

    // Re-apply filters and search AFTER fetch completes AND loading is complete
    if (isDomReady) {
      applyFiltersAndRender();
    } else {
      renderItems();
    }
  } catch (error) {
    console.error('Error fetching items:', error);
    lastError = error.message;
    showError(error.message);
    // Spinner already removed by clearError() call earlier
  } finally {
    isLoading = false;
    // Ensure render happens immediately after loading completes
    if (!lastError) {
      applyFiltersAndRender();
    }
  }
}

/**
 * Handle search input changes
 */
function handleSearch() {
  if (!searchInputElement) return;

  const searchTerm = safeGetValue(searchInputElement, '');

  applyFiltersAndRender();
}

/**
 * Handle filter changes
 */
function handleFilters() {
  // Guard against undefined elements after re-rendering
  if (!searchInputElement || !typeFilterElement || !categoryFilterElement) return;

  applyFiltersAndRender();
}

/**
 * Apply all filters and render results
 */
function applyFiltersAndRender() {
  const searchTerm = safeGetValue(searchInputElement, '');
  const typeFilterValue = safeGetValue(typeFilterElement, 'all');
  const categoryFilterValue = safeGetValue(categoryFilterElement, 'all');

  let filteredItems = items.filter(item => {
    // Filter by type (lost/found) - safely handle undefined
    const itemType = item.type?.toLowerCase() || '';
    if (typeFilterValue !== 'all' && itemType !== typeFilterValue) {
      return false;
    }

    // Filter by category - safely handle undefined
    const itemCategory = item.category?.toLowerCase() || '';
    if (categoryFilterValue !== 'all' && itemCategory !== categoryFilterValue) {
      return false;
    }

    // Filter by search term in title, description, or location
    const searchTermLower = searchTerm.toLowerCase();
    if (searchTermLower) {
      const titleMatch = (item.title || '').toLowerCase().includes(searchTermLower);
      const descMatch = (item.description || '').toLowerCase().includes(searchTermLower);
      const locMatch = (item.location || '').toLowerCase().includes(searchTermLower);

      // Only include if search term matches at least one field
      return titleMatch || descMatch || locMatch;
    }

    return true;
  });

  renderItems(filteredItems);
}

/**
 * Render item cards
 */
function renderItems(dataToRender = null) {
  const itemsToShow = dataToRender !== null ? dataToRender : items;

  // Use the dedicated items container if it exists, otherwise find by class
  const container = itemsContainerElement || document.querySelector('.item-grid');
  if (!container) {
    console.error('No items container found');
    return;
  }

  renderToContainer(container, itemsToShow);
}

/**
 * Render items to a container
 */
function renderToContainer(container, items) {
  // Clear any existing loading spinner or error message first
  const loader = container.querySelector('.loading-container');
  if (loader) {
    loader.remove();
  }

  if (isLoading) {
    container.innerHTML = '<div class="loading-container"><div class="spinner"></div></div>';
    return;
  }

  // Check for error state - clear any stale content
  if (lastError) {
    showError(lastError);
    lastError = null; // Clear after displaying
    container.innerHTML = '';
    return;
  }

  if (items.length === 0) {
    const isFiltered = searchInputElement?.value || typeFilterElement?.value !== 'all' ||
      categoryFilterElement?.value !== 'all';
    const message = isFiltered
      ? '<div class="empty-state"><h3>No items found</h3><p class="card-text">Try adjusting your search or filters to find what you\'re looking for.</p></div>'
      : '<div class="empty-state"><h3>No items available</h3><p class="card-text">There are no lost or found items in the system yet.</p></div>';
    container.innerHTML = message;
    return;
  }

  // Build cards directly into container (no nested item-grid wrapper)
  const cardHTMLs = items.map(item => createCardHTML(item));
  container.innerHTML = cardHTMLs.join('');
}

function getItemDetailsUrl(itemId) {
  return `/item.html?id=${encodeURIComponent(itemId)}`;
}

function handleItemCardClick(event) {
  const card = event.target.closest('.item-card[data-id]');
  if (!card || !itemsContainerElement.contains(card)) return;

  const itemId = card.dataset.id;
  if (itemId && itemId !== '?') {
    window.location.href = getItemDetailsUrl(itemId);
  }
}

function handleItemCardKeydown(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return;

  const card = event.target.closest('.item-card[data-id]');
  if (!card || !itemsContainerElement.contains(card)) return;

  event.preventDefault();
  const itemId = card.dataset.id;
  if (itemId && itemId !== '?') {
    window.location.href = getItemDetailsUrl(itemId);
  }
}

/**
 * Create HTML for a single item card
 */
function createCardHTML(item) {
  const type = item.type?.toLowerCase() || 'found';
  const badgeClass = type === 'lost' ? 'badge-lost' : 'badge-found';
  const itemStatus = item.status?.toLowerCase();
  const statusIcon = itemStatus === 'open'
    ? '<span class="status-icon status-icon-open" aria-hidden="true"></span>'
    : itemStatus === 'claimed'
      ? '<span class="status-icon status-icon-claimed" aria-hidden="true">✓</span>'
      : '';
  const claimStatusBadge =
    (itemStatus === 'open' || itemStatus === 'claimed' || itemStatus === 'resolved')
      ? `<span class="item-badge status-badge badge-${itemStatus}">${statusIcon}${getClaimStatusText(itemStatus)}</span>`
      : '';

  // Use _id from MongoDB, fallback to id or question mark
  const cardID = escapeHtml(item._id || item.id || '?');
  const imageSrc = typeof item.image === 'string' && item.image.trim()
    ? escapeHtml(item.image.replace(/ /g, '%20'))
    : '';
  const categoryIcon = getIconForCategory(item.category);

  return `
    <div class="item-card" data-id="${cardID}" role="link" tabindex="0" aria-label="View details for ${escapeHtml(item.title || 'Unknown Item')}">
      <div class="item-card-image" style="background-color: ${type === 'lost' ? '#ffcdd2' : '#c8e6c9'};">
        ${imageSrc ? `<img src="${imageSrc}" alt="${escapeHtml(item.title || 'Item image')}" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.hidden = true; this.nextElementSibling.hidden = false;">` : ''}
        <span${imageSrc ? ' hidden' : ''}>${categoryIcon}</span>
      </div>
      <div class="item-card-body">
        <h3 class="item-card-title">${escapeHtml(item.title || 'Unknown Item')}</h3>
        <p class="card-text">${escapeHtml((item.description || '').substring(0, 100) || 'No description available.')}</p>
        <div class="item-meta">
          <span class="item-badge ${badgeClass}">${type.toUpperCase()}</span>
          ${claimStatusBadge}
          <span class="item-badge badge-${getCategoryColor(item.category)}">${escapeHtml(item.category || 'Other')}</span>
        </div>
      </div>
    </div>
  `;
}

/**
 * Escape HTML special characters to prevent XSS - SINGLE SOURCE OF TRUTH
 */
function escapeHtml(text) {
  if (text == null || typeof text !== 'string') {
    return '';
  }
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Get claim status badge text
 */
function getClaimStatusText(status) {
  if (!status) return '';
  switch (status?.toLowerCase()) {
    case 'open':
      return 'Open for Claim';
    case 'claimed':
      return 'Claimed';
    case 'resolved':
      return 'Resolved';
    default:
      return '';
  }
}

/**
 * Get icon for item category
 */
function getIconForCategory(category) {
  const icons = {
    'electronics': '💻',
    'clothing': '👕',
    'books': '📚',
    'sports': '⚽',
    'furniture': '🪑',
    'keys': '🔑',
    'jewelry': '💍',
    'pets': '🐾',
    'documents': '📄',
    'other': '🎁'
  };
  const cat = category?.toLowerCase() || '';
  return icons[cat] || '📦';
}

/**
 * Get color name for category badge CSS class
 */
function getCategoryColor(category) {
  const categories = [
    'electronics', 'clothing', 'books', 'sports',
    'furniture', 'keys', 'jewelry', 'pets', 'documents', 'other'
  ];
  const colors = ['blue', 'green', 'orange', 'purple', 'red', 'yellow', 'pink', 'brown', 'cyan', 'gray'];

  const cat = category?.toLowerCase() || 'other';
  const index = categories.indexOf(cat);

  // Return color if found, otherwise use fallback logic
  if (index >= 0) {
    return colors[index];
  }

  // For unknown categories, compute a hash-based color
  return `hue-${cat.length}`;
}

/**
 * Show error message
 */
function showError(message) {
  if (!searchInputElement) return;

  try {
    const container = searchInputElement.parentElement?.parentElement || document.body;

    // Remove existing error and spinner first
    clearError();

    const loader = container.querySelector('.loading-container');
    if (loader) {
      loader.remove();
    }

    // Check for items grid - clear stale content if exists
    const itemsGrid = container.querySelector('.item-grid');
    if (itemsGrid && itemsGrid.children.length === 0) {
      itemsGrid.innerHTML = '';
    }

    const errorDiv = document.createElement('div');
    errorDiv.className = 'alert-error';
    errorDiv.innerHTML = '<strong>Error loading items:</strong> ' + escapeHtml(message);

    // Insert after filters section
    container.insertBefore(errorDiv, searchInputElement.nextElementSibling?.nextElementSibling || null);
  } catch (e) {
    console.error('Error showing message:', e);
  }
}

/**
 * Clear error message
 */
function clearError() {
  const error = document.querySelector('.alert-error');
  if (error) {
    error.remove();
  }

  // Also remove any loading spinner that might be stale
  const loader = document.querySelector('.loading-container');
  if (loader && !isLoading) {
    loader.remove();
  }
}

// Initialize application when DOM is ready
document.addEventListener('DOMContentLoaded', init);
