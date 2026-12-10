// Names are sorted in Turkish alphabetical order (Ç after C, I before İ, Ö after O, Ş after S,
// Ü after U), and a lower-case name is not moved after Z. Same names keep the order of their ids,
// so the list does not change between two loads.
const collator = new Intl.Collator('tr')

export const byName = (a, b) => collator.compare(a.name, b.name) || a.id - b.id
