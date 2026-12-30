// Settings shared by the routes, read once from the environment.
const isProduction = process.env.NODE_ENV === 'production'

if (isProduction && !process.env.JWT_SECRET) {
  console.error('JWT_SECRET must be set in production')
  process.exit(1)
}

module.exports = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/food-delivery',
  // The fallback is for local development only; production exits above without a secret.
  jwtSecret: process.env.JWT_SECRET || 'local-development-secret',
  jwtExpiresIn: '1d',
  // Days in the staff report start at midnight here.
  timeZone: 'Asia/Colombo',
  // Node sets NODE_TEST_CONTEXT while tests run; request lines would hide their results.
  logRequests: !process.env.NODE_TEST_CONTEXT,
}
