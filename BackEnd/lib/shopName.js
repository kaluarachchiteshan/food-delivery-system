// "Amma's Kitchen" -> "amma-s-kitchen". Must match toSlug in FrontEnd/src/lib/menu.js.
const nameKeyOf = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')

module.exports = { nameKeyOf }
