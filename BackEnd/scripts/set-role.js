// Makes an existing account staff, or a customer again:
//   npm run set-role -- someone@example.com staff
require('dotenv').config({ quiet: true })
const mongoose = require('mongoose')
const { mongoUri } = require('../lib/config')
const User = require('../models/User')

const [email, role = 'staff'] = process.argv.slice(2)

const run = async () => {
  if (!email || !['customer', 'staff'].includes(role)) {
    throw new Error('usage: npm run set-role -- <email> [staff|customer]')
  }
  await mongoose.connect(mongoUri)
  const user = await User.findOneAndUpdate({ email: email.toLowerCase() }, { role }, { returnDocument: 'after' })
    .collation({ locale: 'en', strength: 2 })
  if (!user) throw new Error(`No account uses ${email}. Sign up on the site first.`)
  console.log(`${user.email} is now ${user.role}`)
}

run()
  .catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  .finally(() => mongoose.disconnect())
