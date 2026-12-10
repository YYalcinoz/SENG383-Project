import { expect, test } from 'vitest'
import { byName } from './names.js'

const sortNames = (names) => names.map((name, i) => ({ id: i + 1, name })).sort(byName).map((p) => p.name)

test('sorts names in Turkish alphabetical order', () => {
  const names = ['Zeynep', 'Şule', 'Selin', 'Ömer', 'Oğuz', 'İpek', 'Irmak', 'Ilgaz', 'Çağla', 'Can', 'Ümit', 'Umut']
  expect(sortNames(names)).toEqual([
    'Can',
    'Çağla',
    'Ilgaz',
    'Irmak',
    'İpek',
    'Oğuz',
    'Ömer',
    'Selin',
    'Şule',
    'Umut',
    'Ümit',
    'Zeynep',
  ])
})

test('a lower-case name is not moved after the upper-case ones', () => {
  expect(sortNames(['Zeynep', 'ece', 'Ali'])).toEqual(['Ali', 'ece', 'Zeynep'])
})

test('the same name keeps the order of the ids', () => {
  const people = [
    { id: 9, name: 'Ali Kaya' },
    { id: 3, name: 'Ali Kaya' },
  ]
  expect([...people].sort(byName).map((p) => p.id)).toEqual([3, 9])
})
