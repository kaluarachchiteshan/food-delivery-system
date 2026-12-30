// Checks for the account forms. Only plain strings pass, so a JSON object
// cannot become a query operator.
const { text } = require('./orderInput')

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_EMAIL_LENGTH = 254
const MIN_PASSWORD_LENGTH = 8
// bcrypt ignores everything after 72 bytes, so longer passwords would be misleading.
const MAX_PASSWORD_BYTES = 72

const readName = (value) => {
  const name = text(value)
  return !name || name.length > 80 ? { error: 'Please enter your name.' } : { value: name }
}

const readEmail = (value) => {
  const email = text(value).toLowerCase()
  return email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)
    ? { error: 'Please enter a valid email address.' }
    : { value: email }
}

const readNewPassword = (value) => {
  const password = typeof value === 'string' ? value : ''
  if (password.length < MIN_PASSWORD_LENGTH) return { error: `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.` }
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) return { error: `Please use a password of at most ${MAX_PASSWORD_BYTES} characters.` }
  return { value: password }
}

module.exports = { readName, readEmail, readNewPassword, MAX_EMAIL_LENGTH }
