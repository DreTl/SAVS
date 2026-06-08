let notifyImpl = null;

export function bindNotifier(fn) {
  notifyImpl = fn;
}

function toSmallLetters(value) {
  if (value == null || value === '') return value;
  return String(value).toLowerCase();
}

function pushNotification(options) {
  if (!notifyImpl) {
    console.warn('Notification system not ready:', options.title);
    return null;
  }
  return notifyImpl({
    ...options,
    title: toSmallLetters(options.title),
    message: toSmallLetters(options.message),
  });
}

export function showLoginSuccess() {
  return pushNotification({
    type: 'success',
    title: 'successfully login',
    message: 'welcome to the savs lecturer portal.',
  });
}

export function showRegisterSuccess(name) {
  return pushNotification({
    type: 'success',
    title: 'successfully created',
    message: name
      ? `account created for ${name}. you are now signed in.`
      : 'your lecturer account has been created. you are now signed in.',
  });
}

export function showSubmitSuccess(name) {
  return pushNotification({
    type: 'success',
    title: 'successfully submitted',
    message: name
      ? `attendance recorded for ${name}.`
      : 'your attendance has been recorded.',
  });
}

export function showError(message) {
  return pushNotification({
    type: 'error',
    title: 'something went wrong',
    message: message || 'please try again.',
    duration: 6000,
  });
}
