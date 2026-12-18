const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeObjectInPlace(target) {
  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      target[i] = sanitizeValue(target[i]);
    }
    return target;
  }
  if (target && typeof target === 'object') {
    for (const key of Object.keys(target)) {
      if (key.startsWith('$') || key.includes('.') || DANGEROUS_KEYS.has(key)) {
        delete target[key];
      } else {
        target[key] = sanitizeValue(target[key]);
      }
    }
  }
  return target;
}

function sanitizeValue(value) {
  if (value && typeof value === 'object') {
    return sanitizeObjectInPlace(value);
  }
  return value;
}

export function sanitizeInput(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query);
  }
  next();
}
