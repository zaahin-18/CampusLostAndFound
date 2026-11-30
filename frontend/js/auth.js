/**
 * Campus Lost & Found - Authentication Module
 * Handles login, registration, and JWT token management
 */

// Configuration
const AUTH_API_BASE_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/auth';

/**
 * Get the stored JWT token from localStorage
 */
function getToken() {
  return localStorage.getItem('authToken');
}

/**
 * Get the stored user information
 */
function getUser() {
  const userData = localStorage.getItem('userData');
  return userData ? JSON.parse(userData) : null;
}

/**
 * Save authentication data to localStorage
 */
function saveAuthData(token, user) {
  try {
    localStorage.setItem('authToken', token);
    localStorage.setItem('userData', JSON.stringify(user));
    updateNavbar();
  } catch (error) {
    console.error('Error saving auth data:', error);
    // Storage might be full or disabled - continue silently
  }
}

/**
 * Clear all authentication data from localStorage
 */
function logout() {
  try {
    localStorage.removeItem('authToken');
    localStorage.removeItem('userData');
    updateNavbar();
  } catch (error) {
    console.error('Error clearing auth data:', error);
  }
}

/**
 * Check if user is authenticated
 */
function isAuthenticated() {
  return !!getToken();
}

/**
 * Update navbar to show login/logout state
 */
function updateNavbar() {
  const navbarNav = document.getElementById('navbar-nav');
  const loginLink = document.getElementById('login-link');
  const registerLink = document.getElementById('register-link');
  const logoutLink = document.getElementById('logout-link');
  let claimsLink = document.getElementById('claims-link');
  const myReportsLink = document.getElementById('my-reports-link');
  let adminLink = document.getElementById('admin-link');
  
  if (!navbarNav || !loginLink || !registerLink) return; // Guard against missing elements

  if (!adminLink) {
    adminLink = document.createElement('li');
    adminLink.id = 'admin-link';
    adminLink.innerHTML = '<a href="/admin.html">Admin Dashboard</a>';
    navbarNav.insertBefore(adminLink, loginLink);
  }

  if (!claimsLink) {
    claimsLink = document.createElement('li');
    claimsLink.id = 'claims-link';
    claimsLink.innerHTML = '<a href="/claims.html">My Claims</a>';
    navbarNav.insertBefore(claimsLink, loginLink);
  }
  
  if (isAuthenticated()) {
    // Logged in: hide login/register, show logout
    loginLink.innerHTML = ''; // Clear login button
    registerLink.style.display = 'none';
    if (claimsLink) claimsLink.hidden = false;
    if (myReportsLink) myReportsLink.hidden = false;
    adminLink.hidden = getUser()?.role !== 'admin';
    
    if (logoutLink && logoutLink.parentElement) {
      logoutLink.innerHTML = `<a href="/logout" class="btn-login">Logout</a>`;
    }
  } else {
    // Logged out: show login/register, hide logout
    loginLink.innerHTML = '<a href="/login.html" class="btn-login">Login</a>';
    registerLink.style.display = 'inline-block';
    if (claimsLink) claimsLink.hidden = true;
    if (myReportsLink) myReportsLink.hidden = true;
    adminLink.hidden = true;
    
    if (logoutLink && logoutLink.parentElement) {
      logoutLink.innerHTML = ''; // Clear any existing content
    }
  }
}

/**
 * Handle Logout link click
 */
function initLogoutListener() {
  const logoutLink = document.getElementById('logout-link');
  if (logoutLink) {
    const linkElement = logoutLink.querySelector('a') || logoutLink;
    linkElement.addEventListener('click', handleLogout);
  }
}

/**
 * Handle Logout handler - called from navbar logout link
 */
async function handleLogout(event) {
  if (event) {
    event.preventDefault();
  }
  
  // Clear authentication data
  logout();
  
  // Redirect to homepage using relative path
  window.location.href = '/';
}

/**
 * Initialize authentication event listeners
 */
function initAuthListeners() {
  // Keep the navbar in sync, redirecting only away from auth pages.
  if (isAuthenticated()) {
    updateNavbar();
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (['/login', '/register', '/login.html', '/register.html'].includes(currentPath)) {
      window.location.href = '/';
      return;
    }
  }

  // Register form handler
  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', handleRegister);
  }

  // Login form handler
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', handleLogin);
  }
}

/**
 * Handle registration form submission
 */
async function handleRegister(event) {
  event.preventDefault();
  
  // Get form data
  const name = document.getElementById('register-name').value.trim();
  const email = document.getElementById('register-email').value.trim();
  const password = document.getElementById('register-password').value;
  
  // Show loading state
  setLoading(true);
  
  try {
    // Remove any existing error messages
    clearErrors();
    
    const response = await fetch(`${AUTH_API_BASE_URL}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name, email, password })
    });
    
    const data = await response.json();
    
    if (response.ok && data.success) {
      // Save token and user data
      saveAuthData(data.token, data.user);
      
      // Show success message
      showSuccess('Registration successful! You will be redirected to the homepage.');
      
      // Redirect after delay
      setTimeout(() => {
        window.location.href = '/';
      }, 2000);
    } else {
      // Display error message from backend
      showError(data.message || 'Registration failed');
    }
  } catch (error) {
    console.error('Registration error:', error);
    showError('Network error. Please check your connection and try again.');
  } finally {
    setLoading(false);
  }
}

/**
 * Handle login form submission
 */
async function handleLogin(event) {
  event.preventDefault();
  
  // Get form data
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  
  // Show loading state
  setLoading(true);
  
  try {
    // Remove any existing error messages
    clearErrors();
    
    const response = await fetch(`${AUTH_API_BASE_URL}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });
    
    const data = await response.json();
    
    if (response.ok && data.success) {
      // Save token and user data
      saveAuthData(data.token, data.user);
      
      // Show success message
      showSuccess('Login successful! You will be redirected to the homepage.');
      
      // Redirect after delay
      setTimeout(() => {
        window.location.href = '/';
      }, 2000);
    } else {
      // Display error message from backend
      showError(data.message || 'Invalid credentials');
    }
  } catch (error) {
    console.error('Login error:', error);
    showError('Network error. Please check your connection and try again.');
  } finally {
    setLoading(false);
  }
}

/**
 * Logout handler - called from navbar logout link
 */
async function handleLogout(event) {
  if (event) {
    event.preventDefault();
  }
  
  // Clear authentication data
  logout();
  
  // Redirect to homepage
  window.location.href = '/';
}

/**
 * Show loading state on forms
 */
function setLoading(isLoading) {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  
  if (loginForm) {
    loginForm.disabled = isLoading;
  }
  if (registerForm) {
    registerForm.disabled = isLoading;
  }
}

/**
 * Show success message
 */
function showSuccess(message) {
  removeMessage('.alert-error');
  
  const container = document.querySelector('.main-container');
  if (!container) return;
  
  const successDiv = document.createElement('div');
  successDiv.className = 'alert-success';
  successDiv.style.margin = '1rem auto';
  successDiv.style.maxWidth = '450px';
  successDiv.innerHTML = message;
  
  container.insertBefore(successDiv, container.firstChild);
}

/**
 * Show error message
 */
function showError(message) {
  removeMessage('.alert-error');
  
  const container = document.querySelector('.main-container');
  if (!container) return;
  
  const errorDiv = document.createElement('div');
  errorDiv.className = 'alert-error';
  errorDiv.style.margin = '1rem auto';
  errorDiv.style.maxWidth = '450px';
  errorDiv.innerHTML = message;
  
  container.insertBefore(errorDiv, container.firstChild);
}

/**
 * Remove existing message elements
 */
function removeMessage(selector) {
  const element = document.querySelector(selector);
  if (element) {
    element.remove();
  }
}

/**
 * Clear all error messages
 */
function clearErrors() {
  removeMessage('.alert-error');
  removeMessage('.alert-success');
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  initAuthListeners();
  initLogoutListener();
});
