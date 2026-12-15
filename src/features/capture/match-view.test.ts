import { describe, expect, it } from 'vitest'
import { assignViews, viewFromFileName } from './match-view'

describe('viewFromFileName', () => {
  it('matches view ids, longest first', () => {
    expect(viewFromFileName('anterior.jpg', 'standing')).toBe('anterior')
    expect(viewFromFileName('posterior_feet.jpg', 'standing')).toBe('posterior_feet')
    expect(viewFromFileName('Lateral-Right studio.JPG', 'standing')).toBe('lateral_right')
    expect(viewFromFileName('sit_left.jpg', 'sitting')).toBe('sit_left')
  })

  it('understands everyday words for the protocol', () => {
    expect(viewFromFileName('front.png', 'standing')).toBe('anterior')
    expect(viewFromFileName('back view.webp', 'standing')).toBe('posterior')
    expect(viewFromFileName('heels.jpg', 'standing')).toBe('posterior_feet')
    expect(viewFromFileName('right.jpg', 'sitting')).toBe('sit_right')
    expect(viewFromFileName('IMG_2041.jpg', 'standing')).toBeUndefined()
    expect(viewFromFileName('front.jpg', 'sitting')).toBeUndefined()
  })
})

describe('assignViews', () => {
  it('uses guesses when free and fills the rest in capture order', () => {
    expect(assignViews(['IMG_1.jpg', 'back.jpg', 'IMG_2.jpg'], 'standing')).toEqual([
      'anterior',
      'posterior',
      'lateral_right',
    ])
    expect(assignViews(['a.jpg', 'b.jpg'], 'standing', new Set(['anterior']))).toEqual([
      'posterior',
      'lateral_right',
    ])
    expect(assignViews(['x.jpg', 'y.jpg', 'z.jpg'], 'sitting')).toEqual([
      'sit_right',
      'sit_left',
      undefined,
    ])
    expect(assignViews(['front.jpg', 'front-2.jpg'], 'standing')).toEqual(['anterior', 'posterior'])
  })
})

it('matches mixed posture names and fills required views before heels', () => {
  expect(
    assignViews(
      [
        'sitting left.jpg',
        'squat-front.jpg',
        'right seated.jpg',
        'visit-standing right.jpg',
        'left squat.jpg',
      ],
      'combined',
    ),
  ).toEqual(['sit_left', 'squat_front', 'sit_right', 'lateral_right', 'squat_left'])
  expect(assignViews(Array<string>(10).fill('photo.jpg'), 'combined')).toEqual([
    'anterior',
    'posterior',
    'lateral_right',
    'lateral_left',
    'squat_front',
    'squat_right',
    'squat_left',
    'sit_right',
    'sit_left',
    'posterior_feet',
  ])
})
