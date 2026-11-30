const ITEMS_API_URL = 'https://campus-lost-and-found-api-s6iu.onrender.com/api/items';

function showReportMessage(message, type) {
  const messageContainer = document.getElementById('report-message');
  if (!messageContainer) return;

  messageContainer.className = type === 'error' ? 'alert-error' : 'alert-success';
  messageContainer.textContent = message;
}

function setReportSubmitting(isSubmitting) {
  const submitButton = document.getElementById('report-submit');
  if (submitButton) {
    submitButton.disabled = isSubmitting;
    submitButton.textContent = isSubmitting ? 'Submitting...' : 'Submit Report';
  }
}

async function handleReportSubmit(event) {
  event.preventDefault();

  const token = getToken();
  if (!token) {
    showReportMessage('Please log in before submitting an item report.', 'error');
    return;
  }

  const form = event.currentTarget;
  const formData = new FormData(form);
  const item = {
    title: formData.get('title').trim(),
    description: formData.get('description').trim(),
    category: formData.get('category'),
    type: formData.get('type'),
    location: formData.get('location').trim(),
    date: formData.get('date')
  };
  const image = formData.get('image').trim();
  if (image) {
    item.image = image;
  }

  setReportSubmitting(true);
  showReportMessage('', 'success');

  try {
    const response = await fetch(ITEMS_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(item)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Unable to submit the item report.');
    }

    form.reset();
    showReportMessage('Item report submitted successfully.', 'success');
  } catch (error) {
    console.error('Item report submission error:', error);
    showReportMessage(error.message || 'Network error. Please try again.', 'error');
  } finally {
    setReportSubmitting(false);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const reportForm = document.getElementById('report-item-form');
  if (reportForm) {
    reportForm.addEventListener('submit', handleReportSubmit);
  }
});
