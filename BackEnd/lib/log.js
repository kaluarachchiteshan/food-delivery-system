// One JSON object per line, so `docker compose logs` can be searched and parsed.
const { logRequests } = require('./config')

const write = (level, message, details) => {
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...details })
  if (level === 'error') console.error(line)
  else console.log(line)
}

module.exports = {
  info: (message, details) => write('info', message, details),
  warn: (message, details) => write('warn', message, details),
  error: (message, details) => write('error', message, details),
  request: (details) => { if (logRequests) write('info', 'request', details) },
}
